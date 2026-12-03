import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { fixture, rawContext } from './support';
import { sessionHash, type DatabaseClient } from '../../packages/db/src/index';
import { migrateCustomerRealUse } from '../../packages/db/src/customer-real-use-migrate';
import { migrateCustomerRequestMessages } from '../../packages/db/src/customer-request-message-migrate';
import { pinCustomerAuthority } from '../../packages/auth/src/customer-authority-pin';
import { configureCustomerRealUse } from '../../packages/auth/src/customer-real-use-configuration';
import { configureRequestMessages } from '../../packages/auth/src/customer-request-message-configuration';
import { configureRequestWithdrawal } from '../../packages/auth/src/customer-request-withdrawal-configuration';
import { configureSyntheticIntake } from '../../packages/missions/src/bootstrap';
import { CustomerRequestService } from '../../packages/auth/src/customer-requests';
import { MissionService } from '../../packages/missions/src/index';

// ADR-098, real database, real roles: messages, free questions and files on a request. Closed by default, owner only, one
// command id per decision, one identical denial, append-only, events hold ids and a type and never the words, the team's
// replies are read in place, the team reads the customer side, and a withdrawal reason is read only under the cut-over.
const issuer = 'https://ep-messages.neonauth.c-5.eu-central-1.aws.neon.tech/corridra/auth';
const reason = 'Owner approved request messages for the local fixture tests';
const secretWords = 'Private words ZEBRA-4417 that no event may carry';
const secretName = 'private-ZEBRA-name.pdf';
const secretWhy = 'Private withdrawal reason PELICAN-5521 for the team to read';
let f: Awaited<ReturnType<typeof fixture>>;
let missions: MissionService;

type Person = {
  subject: string;
  email: string;
  requestId: string;
  missionId: string;
  tenantId: string;
};
const brief = (email: string) => ({
  objective: 'Sell in a new market',
  market: 'Spain',
  attendance: 'No',
  startDate: '',
  endDate: '',
  timezone: 'Europe/Madrid',
  offer: 'Hotel towels for hospitality distributors',
  website: 'https://business.test/catalogue',
  outcomes: ['Relevant meetings'],
  notes: '',
  name: 'Request owner',
  company: 'Hospitality supplier',
  email,
  acknowledged: true,
});
async function person(): Promise<Person> {
  const subject = randomUUID();
  const email = `owner-${randomUUID()}@acme-textiles.com`;
  const service = new CustomerRequestService(
    f.runtime,
    f.auth,
    {
      enabled: true,
      synthetic: false,
      production: false,
      issuer,
      dataMode: 'real',
      openAdmission: true,
    },
    async () => ({ subject, email, emailVerified: true, expiresAt: new Date(Date.now() + 60000) }),
  );
  const staged = await missions.stagePendingRequest(randomUUID(), brief(email));
  const claimed = await service.claimPending(
    missions.pendingRequestCapability(staged.cookie),
    (ctx, input) => missions.prepareCustomerIntake(ctx, input),
  );
  const requestId = claimed.id as string;
  const owned = (
    await f.owner.query(
      'SELECT mission_id,mission_tenant_id FROM customer_private.owned_request WHERE id=$1',
      [requestId],
    )
  ).rows[0];
  return {
    subject,
    email,
    requestId,
    missionId: owned.mission_id,
    tenantId: owned.mission_tenant_id,
  };
}
async function asCustomer<T>(
  who: { subject: string; email: string },
  work: (db: DatabaseClient) => Promise<T>,
) {
  const hash = sessionHash(randomBytes(32).toString('hex'));
  await f.auth.query(
    `INSERT INTO customer_private.session_proof(hash,issuer,subject,expires_at,data_mode,verified_email_hash)
    VALUES($1,$2,$3,clock_timestamp()+interval '25 seconds','real',$4)`,
    [hash, issuer, who.subject, sessionHash(who.email.trim().toLowerCase())],
  );
  const db = await f.runtime.connect();
  try {
    await db.query('BEGIN');
    await db.query(
      `SELECT set_config('corridra.customer_proof_hash',$1,true),set_config('corridra.session_hash','',true),
      set_config('corridra.tenant_id','',true),set_config('corridra.customer_workspace_id','',true),set_config('corridra.purpose','synthetic_validation',true)`,
      [hash],
    );
    const result = await work(db);
    await db.query('COMMIT');
    return result;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
    await f.auth.query('DELETE FROM customer_private.session_proof WHERE hash=$1', [hash]);
  }
}
const call = (who: Person, sql: string, args: unknown[]) =>
  asCustomer(who, async (db) => (await db.query(sql, args)).rows[0].r);
const send = (who: Person, request: string, command: string, body: string, files: string[] = []) =>
  call(who, 'SELECT customer.send_request_message($1,$2,$3,$4::uuid[]) AS r', [
    request,
    command,
    body,
    files,
  ]);
const ask = (who: Person, request: string, command: string, body: string) =>
  call(who, 'SELECT customer.ask_request_question($1,$2,$3) AS r', [request, command, body]);
const thread = (who: Person, request = who.requestId) =>
  call(who, 'SELECT customer.list_request_messages($1) AS r', [request]);
const state = (who: Person) => call(who, 'SELECT customer.request_message_state() AS r', []);
const file = (
  who: Person,
  command = randomUUID(),
  id = randomUUID(),
  name = 'plan.pdf',
  over: Record<string, unknown> = {},
) =>
  call(who, 'SELECT customer.record_request_file($1,$2,$3,$4,$5,$6,$7,$8) AS r', [
    over.request ?? who.requestId,
    command,
    id,
    name,
    over.mime ?? 'application/pdf',
    over.bytes ?? 1000,
    over.sha ?? 'a'.repeat(64),
    's3:bucket',
  ]);
const open = (enabled: boolean) => configureRequestMessages(f.owner, { enabled, reason });
const denial = async (run: () => Promise<unknown>) => {
  try {
    await run();
  } catch (error) {
    return { code: (error as { code?: string }).code, message: (error as Error).message };
  }
  return null;
};

beforeAll(async () => {
  f = await fixture();
  await migrateCustomerRealUse(f.owner);
  await migrateCustomerRequestMessages(f.owner);
  await pinCustomerAuthority(f.owner, { issuer, executorId: f.serviceId });
  await configureSyntheticIntake(f.owner, f.tenantA, f.users.owner.id);
  await configureCustomerRealUse(f.owner, {
    enabled: true,
    reason: 'Owner approved real work for the request message fixture tests',
  });
  missions = new MissionService(f.runtime, 'messages-intake-local-secret', 'real');
}, 240000);
afterAll(async () => {
  await f?.close();
});

describe('closed by default', () => {
  test('installs closed: state says so, writes answer closed and store nothing, the thread is empty', async () => {
    const p = await person();
    expect(await state(p)).toEqual({ open: false, reasonShared: false });
    expect(await send(p, p.requestId, randomUUID(), 'Hello')).toEqual({
      changed: false,
      reason: 'closed',
    });
    expect(await ask(p, p.requestId, randomUUID(), 'Is it free?')).toEqual({
      changed: false,
      reason: 'closed',
    });
    expect(await file(p)).toEqual({ changed: false, reason: 'closed' });
    expect(await thread(p)).toEqual({ open: false, items: [] });
    expect(
      (await f.owner.query('SELECT count(*)::int n FROM customer_private.request_message')).rows[0]
        .n,
    ).toBe(0);
  });
});

describe('messages, questions and files', () => {
  let a: Person, b: Person;
  beforeAll(async () => {
    await open(true);
    a = await person();
    b = await person();
  });

  test('opening says the withdrawal reason is shared; a message with files is stored and a replay writes nothing', async () => {
    expect(await state(a)).toEqual({ open: true, reasonShared: true });
    const command = randomUUID();
    const one = (await file(a, undefined, undefined, secretName)).file.id as string;
    const two = (await file(a, undefined, undefined, 'sheet.csv', { mime: 'text/csv' })).file
      .id as string;
    const first = await send(a, a.requestId, command, `  ${secretWords}  `, [one, two]);
    expect(first).toMatchObject({ changed: true, replayed: false });
    expect(first.message).toMatchObject({ kind: 'message', author: 'You', body: secretWords });
    expect(
      first.message.files.map((x: { id: string; scanStatus: string }) => [x.id, x.scanStatus]),
    ).toEqual([
      [one, 'BYPASSED'],
      [two, 'BYPASSED'],
    ]);
    const events = (await f.owner.query('SELECT count(*)::int n FROM app.domain_event')).rows[0].n;
    expect(await send(a, a.requestId, command, `  ${secretWords}  `, [one, two])).toMatchObject({
      changed: false,
      replayed: true,
    });
    expect((await f.owner.query('SELECT count(*)::int n FROM app.domain_event')).rows[0].n).toBe(
      events,
    );
    expect(
      (
        await f.owner.query(
          'SELECT count(*)::int n FROM customer_private.request_message WHERE command_id=$1',
          [command],
        )
      ).rows[0].n,
    ).toBe(1);
  });

  test('a free question carries words only, and the command id cannot be reused for another kind, request or person', async () => {
    const command = randomUUID();
    expect(await ask(a, a.requestId, command, 'Is it free?')).toMatchObject({ changed: true });
    expect(await ask(a, a.requestId, command, 'Is it free?')).toMatchObject({ replayed: true });
    expect((await denial(() => send(a, a.requestId, command, 'Is it free?')))?.code).toBe('42501');
    expect((await denial(() => ask(b, b.requestId, command, 'Is it free?')))?.code).toBe('42501');
  });

  test('a foreign, unknown, malformed or revoked request is refused with one code and the same words', async () => {
    const refusals = [
      await denial(() => send(b, a.requestId, randomUUID(), 'Hello')),
      await denial(() => send(b, randomUUID(), randomUUID(), 'Hello')),
      await denial(() => thread(b, a.requestId)),
      await denial(() => file(b, randomUUID(), randomUUID(), 'plan.pdf', { request: a.requestId })),
      await denial(() =>
        call(b, 'SELECT customer.request_message_file($1,$2) AS r', [a.requestId, randomUUID()]),
      ),
    ];
    for (const r of refusals)
      expect(r).toEqual({ code: '42501', message: 'Request is not available' });
    const revoked = await person();
    await f.owner.query(
      'INSERT INTO customer_private.request_revocation(request_id,reason) VALUES($1,$2)',
      [revoked.requestId, 'Revoked for the message test fixture'],
    );
    expect(await denial(() => send(revoked, revoked.requestId, randomUUID(), 'Hello'))).toEqual({
      code: '42501',
      message: 'Request is not available',
    });
  });

  test('refuses what the limits forbid and stores nothing: a sixth file, a foreign or attached file, 4 MiB plus one, .exe, 4001 characters', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 6; i++) ids.push((await file(a)).file.id);
    expect((await denial(() => send(a, a.requestId, randomUUID(), 'Six files', ids)))?.code).toBe(
      '23514',
    );
    const theirs = (await file(b)).file.id as string;
    expect(
      (await denial(() => send(a, a.requestId, randomUUID(), 'Their file', [theirs])))?.code,
    ).toBe('23514');
    expect(
      (await denial(() => file(a, randomUUID(), randomUUID(), 'big.pdf', { bytes: 4194305 })))
        ?.code,
    ).toBe('23514');
    expect(
      (
        await denial(() =>
          file(a, randomUUID(), randomUUID(), 'tool.exe', { mime: 'application/x-msdownload' }),
        )
      )?.code,
    ).toBe('23514');
    expect((await denial(() => ask(a, a.requestId, randomUUID(), 'a'.repeat(4001))))?.code).toBe(
      '23514',
    );
    expect((await denial(() => ask(a, a.requestId, randomUUID(), '   ')))?.code).toBe('23514');
    const attached = (await file(a)).file.id as string;
    await send(a, a.requestId, randomUUID(), 'Attach once', [attached]);
    expect(
      (await denial(() => send(a, a.requestId, randomUUID(), 'Attach twice', [attached])))?.code,
    ).toBe('23514');
  });

  test('events and the audit trail carry ids and a type, never the words or the file name', async () => {
    const rows = (
      await f.owner.query(
        "SELECT type,payload::text AS payload FROM app.domain_event WHERE type IN ('customer.request.message_posted','customer.request.question_asked','customer.request.file_added')",
      )
    ).rows;
    const types = new Set(rows.map((r) => r.type));
    for (const t of [
      'customer.request.message_posted',
      'customer.request.question_asked',
      'customer.request.file_added',
    ])
      expect(types.has(t)).toBe(true);
    for (const r of rows) {
      expect(r.payload).not.toContain('ZEBRA');
      expect(Object.keys(JSON.parse(r.payload)).sort()).toEqual(['item_id', 'request_id']);
    }
    const audit = (await f.owner.query("SELECT string_agg(action,',') AS a FROM app.audit_event"))
      .rows[0].a as string;
    expect(audit).not.toContain('ZEBRA');
  });

  test('every record is append-only and no runtime or auth role can touch the tables', async () => {
    for (const table of [
      'request_message',
      'request_message_file',
      'request_message_attachment',
      'request_message_control',
    ])
      for (const sql of [
        `UPDATE customer_private.${table} SET created_at=now()`,
        `DELETE FROM customer_private.${table}`,
      ].filter((s) => !(table === 'request_message_attachment' && s.includes('created_at'))))
        await expect(f.owner.query(sql)).rejects.toThrow(/Immutable record/);
    for (const role of [f.runtime, f.auth])
      await expect(
        role.query('SELECT 1 FROM customer_private.request_message'),
      ).rejects.toMatchObject({ code: '42501' });
  });

  test('the thread merges the team replies read in place, oldest first, labelled You and Corridra team', async () => {
    const p = await person();
    await send(p, p.requestId, randomUUID(), 'Customer first');
    // The team's reply is written the way the team writes it: as the operator of the workspace, so the actor guard of
    // app.mission_reply (created_by must be the acting person) holds.
    const purpose = (
      await f.owner.query('SELECT app.tenant_processing_purpose($1) AS p', [p.tenantId])
    ).rows[0].p as string;
    await rawContext(
      f.runtime,
      { ...f.users.operator.ctx, tenantId: p.tenantId, purpose },
      'INSERT INTO app.mission_reply(id,tenant_id,mission_id,body,created_by) VALUES($1,$2,$3,$4,$5)',
      [randomUUID(), p.tenantId, p.missionId, 'Team answer', f.users.operator.id],
    );
    await ask(p, p.requestId, randomUUID(), 'Customer second');
    const items = (await thread(p)).items as { author: string; kind: string; body: string }[];
    expect(items.map((x) => [x.author, x.kind, x.body])).toEqual([
      ['You', 'message', 'Customer first'],
      ['Corridra team', 'reply', 'Team answer'],
      ['You', 'question', 'Customer second'],
    ]);
    expect(
      (
        await f.owner.query('SELECT count(*)::int n FROM app.mission_reply WHERE mission_id=$1', [
          p.missionId,
        ])
      ).rows[0].n,
    ).toBe(1);
  });

  test('pausing hides the thread and refuses writes without removing anything; opening again restores it', async () => {
    const p = await person();
    await send(p, p.requestId, randomUUID(), 'Before the pause');
    await open(false);
    expect(await thread(p)).toEqual({ open: false, items: [] });
    expect(await send(p, p.requestId, randomUUID(), 'During')).toEqual({
      changed: false,
      reason: 'closed',
    });
    await open(true);
    expect((await thread(p)).items).toHaveLength(1);
  });
});

describe('the team side', () => {
  const asStaff = async (ctx: Parameters<typeof rawContext>[1], sql: string, args: unknown[]) => {
    const purpose = (
      await f.owner.query('SELECT app.tenant_processing_purpose($1) AS p', [ctx.tenantId])
    ).rows[0].p as string;
    return (await rawContext(f.runtime, { ...ctx, purpose }, sql, args)).rows[0].r;
  };
  test('an operator of the mission workspace reads the customer side with files "BYPASSED"; a customer session and another workspace are refused', async () => {
    await open(true);
    const p = await person();
    const fid = (await file(p, undefined, undefined, 'plan.pdf')).file.id as string;
    await send(p, p.requestId, randomUUID(), 'For the team', [fid]);
    const staff = { ...f.users.operator.ctx, tenantId: p.tenantId };
    const read = await asStaff(staff, 'SELECT app.mission_customer_messages($1) AS r', [
      p.missionId,
    ]);
    expect(read.items).toHaveLength(1);
    expect(read.items[0]).toMatchObject({
      author: 'Customer',
      kind: 'message',
      body: 'For the team',
    });
    expect(read.items[0].files[0].scanStatus).toBe('BYPASSED');
    expect(JSON.stringify(read)).not.toMatch(/storageRef|sha256|s3:/);
    const reference = await asStaff(staff, 'SELECT app.mission_message_file($1) AS r', [fid]);
    expect(reference).toMatchObject({ id: fid, storageRef: 's3:bucket', scanStatus: 'BYPASSED' });
    const other = { ...f.users.owner.ctx, tenantId: f.tenantB };
    await expect(
      asStaff(other, 'SELECT app.mission_customer_messages($1) AS r', [p.missionId]),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      asStaff(other, 'SELECT app.mission_message_file($1) AS r', [fid]),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      f.runtime.query('SELECT app.mission_customer_messages($1)', [p.missionId]),
    ).rejects.toMatchObject({ code: '42501' });
  });

  test('the withdrawal reason is read only for a withdrawal made while messaging is open, and never in the older signal', async () => {
    await configureRequestWithdrawal(f.owner, {
      enabled: true,
      reason: 'Owner approved request withdrawal for the message tests',
    });
    await open(false);
    const early = await person();
    await call(early, 'SELECT customer.withdraw_request($1,$2,$3) AS r', [
      early.requestId,
      randomUUID(),
      secretWhy,
    ]);
    await open(true);
    const late = await person();
    await call(late, 'SELECT customer.withdraw_request($1,$2,$3) AS r', [
      late.requestId,
      randomUUID(),
      secretWhy,
    ]);
    const detail = (p: Person) =>
      asStaff(
        { ...f.users.operator.ctx, tenantId: p.tenantId },
        'SELECT app.mission_request_withdrawal_detail($1) AS r',
        [p.missionId],
      );
    expect(await detail(early)).toMatchObject({ withdrawn: true, shared: false, reason: null });
    expect(await detail(late)).toMatchObject({ withdrawn: true, shared: true, reason: secretWhy });
    const signal = await asStaff(
      { ...f.users.operator.ctx, tenantId: late.tenantId },
      'SELECT app.mission_request_withdrawal($1) AS r',
      [late.missionId],
    );
    expect(JSON.stringify(signal)).not.toContain('PELICAN');
    const events = (
      await f.owner.query("SELECT string_agg(payload::text,'|') AS p FROM app.domain_event")
    ).rows[0].p as string;
    expect(events).not.toContain('PELICAN');
    await open(false);
    expect(await detail(late)).toMatchObject({ withdrawn: true, shared: false, reason: null });
  });
});
