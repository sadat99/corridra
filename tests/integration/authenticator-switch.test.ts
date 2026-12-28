import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sessionHash } from '../../packages/db/src/index';
import { migrateAuthenticatorSwitch } from '../../packages/db/src/authenticator-switch-migrate';
import { fixture, waitForNoBackends } from './support';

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

  async function passwordOnlySession() {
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
    expect(await checks(await passwordOnlySession())).toEqual({ actor: null, fresh: false });
  });

  it('off covers open and new sessions; on again ends them', async () => {
    const before = await passwordOnlySession();
    await set(false);
    const after = await passwordOnlySession();
    for (const token of [before, after])
      expect(await checks(token)).toEqual({ actor: f.users.owner!.id, fresh: true });
    await set(true);
    for (const token of [before, after])
      expect(await checks(token)).toEqual({ actor: null, fresh: false });
    // A session that was open while it was off ends too, even one first verified with a code: sign in again.
    expect((await checks(f.users.owner!.token)).actor).toBeNull();
    // And once on again, a new password-only session is refused as before.
    expect((await checks(await passwordOnlySession())).actor).toBeNull();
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
