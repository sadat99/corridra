import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createIdentity } from '../../packages/auth/src/index';
import { sessionHash } from '../../packages/db/src/index';
import { migrateAuthenticatorSwitch } from '../../packages/db/src/authenticator-switch-migrate';
import { fixture, waitForNoBackends } from './support';

// Authenticator code for a base32 secret (RFC 6238, the defaults the sign-in uses).
function totp(secret: string) {
  const bits = [...secret]
    .map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0'))
    .join('');
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const mac = createHmac('sha1', key).update(counter).digest();
  const offset = mac[mac.length - 1]! & 15;
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, '0');
}

// ADR-100: installing the switch changes nothing; off, a password-only session passes the existing checks; on again,
// those sessions end and a real code is needed as before.
describe('the staff authenticator switch', () => {
  let f: Awaited<ReturnType<typeof fixture>>;
  beforeAll(async () => {
    f = await fixture();
    await migrateAuthenticatorSwitch(f.owner);
    await migrateAuthenticatorSwitch(f.owner);
  });
  afterAll(async () => {
    await Promise.all([f.owner.end(), f.runtime.end(), f.auth.end()]);
    await waitForNoBackends('corridra_integration');
  });

  async function unverifiedSession() {
    const token = randomBytes(32).toString('hex');
    await f.auth.query(
      'INSERT INTO identity.session(id,"userId",token,"expiresAt") VALUES($1,$2,$3,now()+interval \'1 hour\')',
      [randomUUID(), f.users.owner!.identityId, token],
    );
    return token;
  }
  async function checks(token: string) {
    const db = await f.runtime.connect();
    try {
      await db.query('BEGIN');
      await db.query("SELECT set_config('corridra.session_hash',$1,true)", [sessionHash(token)]);
      return (
        await db.query<{ actor: string | null; fresh: boolean }>(
          'SELECT app.actor_id() AS actor,app.fresh_mfa() AS fresh',
        )
      ).rows[0]!;
    } finally {
      await db.query('ROLLBACK');
      db.release();
    }
  }
  const set = (wanted: boolean) =>
    f.owner.query('SELECT identity.set_authenticator_required($1,$2)', [
      wanted,
      'Integration test of the switch',
    ]);

  it('stays required after installing, so a password alone is not enough', async () => {
    expect((await f.auth.query('SELECT identity.authenticator_required() r')).rows[0].r).toBe(true);
    expect(await checks(await unverifiedSession())).toEqual({ actor: null, fresh: false });
  });

  it('off covers open and new sessions; on again ends them', async () => {
    const before = await unverifiedSession();
    await set(false);
    const after = await unverifiedSession();
    for (const token of [before, after])
      expect(await checks(token)).toEqual({ actor: f.users.owner!.id, fresh: true });
    await set(true);
    for (const token of [before, after])
      expect(await checks(token)).toEqual({ actor: null, fresh: false });
    // A session that was open while it was off ends too, even one first verified with a code: sign in again.
    expect((await checks(f.users.owner!.token)).actor).toBeNull();
    // And once on again, a new password-only session is refused as before.
    expect((await checks(await unverifiedSession())).actor).toBeNull();
  });

  it('a sign-in that overlaps turning it on keeps no waiver', async () => {
    await set(false);
    const db = await f.auth.connect();
    const token = randomBytes(32).toString('hex');
    let turningOn: Promise<unknown> | undefined;
    try {
      await db.query('BEGIN');
      await db.query(
        'INSERT INTO identity.session(id,"userId",token,"expiresAt") VALUES($1,$2,$3,now()+interval \'1 hour\')',
        [randomUUID(), f.users.owner!.identityId, token],
      );
      turningOn = set(true);
      await new Promise((done) => setTimeout(done, 300));
      await db.query('COMMIT');
    } finally {
      db.release();
    }
    await turningOn;
    expect(await checks(token)).toEqual({ actor: null, fresh: false });
  });

  it('off, a password alone cannot touch an enrolled authenticator but can enrol a first one', async () => {
    const origin = 'http://localhost:3000';
    const identity = createIdentity({
      pool: f.auth,
      secret: randomBytes(48).toString('hex'),
      baseURL: origin,
    });
    const password = 'Synthetic-only-password-1';
    const context = await identity.auth.$context;
    const email = `${randomUUID()}@example.invalid`;
    const user = { id: randomUUID() };
    await f.owner.query(
      'INSERT INTO identity."user"(id,name,email,"emailVerified") VALUES($1,$2,$3,true)',
      [user.id, 'Synthetic new member', email],
    );
    await context.internalAdapter.linkAccount({
      userId: user.id,
      providerId: 'credential',
      accountId: user.id,
      password: await context.password.hash(password),
    });
    let cookie = '';
    const post = async (path: string, body: unknown) => {
      const response = await identity.handler(
        new Request(`${origin}/api/auth${path}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin, cookie },
          body: JSON.stringify(body),
        }),
      );
      const set = response.headers.getSetCookie().map((value) => value.split(';')[0]!);
      if (set.length) cookie = set.filter((value) => !value.endsWith('=')).join('; ');
      return response;
    };
    await set(false);
    expect((await post('/sign-in/email', { email, password })).status).toBe(200);
    const enabled = await post('/two-factor/enable', { password });
    expect(enabled.status).toBe(200);
    const { totpURI } = (await enabled.json()) as { totpURI: string };
    const secret = new URL(totpURI).searchParams.get('secret')!;
    expect((await post('/two-factor/verify-totp', { code: totp(secret) })).status).toBe(200);
    // Entering a code while off does not put a time limit back on the session.
    const methods = await f.owner.query(
      'SELECT DISTINCT a.method FROM identity.assurance a JOIN identity.session s ON s.id=a.session_id WHERE s."userId"=$1',
      [user.id],
    );
    expect(methods.rows).toEqual([{ method: 'waived' }]);
    for (const path of ['get-totp-uri', 'disable', 'generate-backup-codes', 'enable'])
      expect((await post(`/two-factor/${path}`, { password })).status, path).toBe(403);
    // A switch that cannot be read refuses too.
    const grant = 'EXECUTE ON FUNCTION identity.authenticator_required()';
    await f.owner.query(`REVOKE ${grant} FROM corridra_auth`);
    expect((await post('/two-factor/get-totp-uri', { password })).status).toBe(403);
    await f.owner.query(`GRANT ${grant} TO corridra_auth`);
    // Signed out, the answer is the same whether the switch is on or off.
    const signedIn = cookie;
    cookie = '';
    expect((await post('/two-factor/disable', { password })).status).toBe(401);
    cookie = signedIn;
    await set(true);
  });

  it('cannot be changed by the application roles', async () => {
    for (const pool of [f.runtime, f.auth]) {
      await expect(
        pool.query("SELECT identity.set_authenticator_required(false,'Trying from the app')"),
      ).rejects.toThrow(/permission denied/);
      await expect(
        pool.query('UPDATE identity.authenticator_switch SET required=false'),
      ).rejects.toThrow(/permission denied/);
    }
  });
});
