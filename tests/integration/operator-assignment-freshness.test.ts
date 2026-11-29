import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { rawContext } from './support';
import { assignmentFixture, type AssignmentFixture } from './operator-assignment-support';
import { sessionHash, type RequestContext } from '../../packages/db/src/index';
import { migrateCustomerRequestWithdrawal } from '../../packages/db/src/customer-request-withdrawal-migrate';
import { migrateCustomerAccountLifecycle } from '../../packages/db/src/customer-account-lifecycle-migrate';
import { migrateCustomerProblemReports } from '../../packages/db/src/customer-problem-report-migrate';
import { pinCustomerAuthority } from '../../packages/auth/src/customer-authority-pin';
import { configureCustomerRealUse } from '../../packages/auth/src/customer-real-use-configuration';
import { configureRequestWithdrawal } from '../../packages/auth/src/customer-request-withdrawal-configuration';
import { CustomerRequestService } from '../../packages/auth/src/customer-requests';
import { MissionService } from '../../packages/missions/src/index';
import { RequestWithdrawalSignalService } from '../../packages/missions/src/request-withdrawal-signal';

// ADR-094 D1 and D4 on a real database, with a real workspace and a sample one: count-only Today reads need no fresh
// authenticator check and carry no words or identities, the bodies they count keep their check, app.fresh_mfa() is the
// installed text, the intake placeholder flag follows the owner's definition, and real and sample never mix.
const issuer = 'https://ep-assignment-fresh.neonauth.c-5.eu-central-1.aws.neon.tech/corridra/auth';
let s: AssignmentFixture;
let realMissions: MissionService;
let real: string;
const inReal = (ctx: RequestContext): RequestContext => ({
  ...ctx,
  tenantId: real,
  purpose: 'commercial_qualification',
});

async function realRequest() {
  const subject = randomUUID();
  const email = `owner-${randomUUID()}@acme-textiles.com`;
  const service = new CustomerRequestService(
    s.f.runtime,
    s.f.auth,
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
  const staged = await realMissions.stagePendingRequest(randomUUID(), {
    objective: 'Sell in a new market',
    market: 'Spain',
    attendance: 'No',
    startDate: '',
    endDate: '',
    timezone: 'Europe/Madrid',
    offer: 'Hotel towels for hospitality distributors ' + randomUUID(),
    website: 'https://business.test/catalogue',
    outcomes: ['Relevant meetings'],
    notes: '',
    name: 'Request owner',
    company: 'Hospitality supplier',
    email,
    acknowledged: true,
  });
  const claimed = await service.claimPending(
    realMissions.pendingRequestCapability(staged.cookie),
    (ctx, input) => realMissions.prepareCustomerIntake(ctx, input),
  );
  const owned = (
    await s.f.owner.query('SELECT mission_id FROM customer_private.owned_request WHERE id=$1', [
      claimed.id,
    ])
  ).rows[0];
  return { subject, email, requestId: claimed.id as string, missionId: owned.mission_id as string };
}

/** The customer withdraws their own request, through their own function, as the application does. */
async function withdraw(who: { subject: string; email: string; requestId: string }) {
  const hash = sessionHash(randomBytes(32).toString('hex'));
  await s.f.auth.query(
    `INSERT INTO customer_private.session_proof(hash,issuer,subject,expires_at,data_mode,verified_email_hash)
    VALUES($1,$2,$3,clock_timestamp()+interval '25 seconds','real',$4)`,
    [hash, issuer, who.subject, sessionHash(who.email.trim().toLowerCase())],
  );
  const db = await s.f.runtime.connect();
  try {
    await db.query('BEGIN');
    await db.query(
      `SELECT set_config('corridra.customer_proof_hash',$1,true),set_config('corridra.session_hash','',true),
      set_config('corridra.tenant_id','',true),set_config('corridra.customer_workspace_id','',true),set_config('corridra.purpose','synthetic_validation',true)`,
      [hash],
    );
    await db.query('SELECT customer.withdraw_request($1,$2,$3)', [
      who.requestId,
      randomUUID(),
      'I sent this to the wrong team',
    ]);
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
    await s.f.auth.query('DELETE FROM customer_private.session_proof WHERE hash=$1', [hash]);
  }
}

beforeAll(async () => {
  s = await assignmentFixture();
  await migrateCustomerRequestWithdrawal(s.f.owner);
  await migrateCustomerAccountLifecycle(s.f.owner);
  await migrateCustomerProblemReports(s.f.owner);
  await pinCustomerAuthority(s.f.owner, { issuer, executorId: s.f.serviceId });
  await configureCustomerRealUse(s.f.owner, {
    enabled: true,
    reason: 'Owner approved real work for the team assignment fixture tests',
  });
  await configureRequestWithdrawal(s.f.owner, {
    enabled: true,
    reason: 'Owner approved request withdrawal for the team assignment fixture tests',
  });
  real = (
    await s.f.owner.query('SELECT intake_tenant_id FROM customer_private.real_use_configuration')
  ).rows[0].intake_tenant_id;
  realMissions = new MissionService(s.f.runtime, 'assignment-fresh-local-secret', 'real');
}, 240000);
afterAll(async () => {
  await s?.f.close();
});

describe('count-only Today reads (ADR-094 D4)', () => {
  test('app.fresh_mfa() is exactly the installed five-minute definition', async () => {
    const source = await readFile('packages/db/migrations/0001_identity_tenancy.sql', 'utf8');
    const installed = /CREATE FUNCTION app\.fresh_mfa\(\)[^$]*\$\$([\s\S]*?)\$\$/.exec(source)![1];
    const now = (
      await s.f.owner.query(
        "SELECT prosrc,prosecdef,provolatile FROM pg_proc WHERE oid='app.fresh_mfa()'::regprocedure",
      )
    ).rows[0];
    expect(now).toEqual({ prosrc: installed, prosecdef: true, provolatile: 's' });
    expect(installed).toContain("interval '5 minutes'");
  });

  test('without a fresh check an owner reads the counts, while the withdrawal detail and the erasure queue still refuse', async () => {
    const request = await realRequest();
    await withdraw(request);
    const owner = inReal(s.f.users.owner.ctx);
    await s.checkedAgo(s.f.users.owner.sessionId, 30);
    const counts = await s.service.todayCounts(owner);
    expect(counts).toMatchObject({
      erasureOpen: { n: 0 },
      problemReportsOpen: { n: 0 },
      placeholderMissions: { n: 1 },
      targetBreaches: { n: 0 },
      withdrawalSignals: { ids: [request.missionId] },
    });
    // The counts carry numbers and mission ids only: no words, names or other identities.
    expect(JSON.stringify(counts)).not.toMatch(/wrong team|Hospitality|@/);
    await expect(
      new RequestWithdrawalSignalService(s.f.runtime).read(owner, request.missionId),
    ).rejects.toMatchObject({ code: 'STEP_UP_REQUIRED' });
    await expect(
      rawContext(s.f.runtime, owner, 'SELECT app.mission_request_withdrawal($1)', [
        request.missionId,
      ]),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      rawContext(s.f.runtime, owner, 'SELECT customer.erasure_queue(NULL,25,NULL)'),
    ).rejects.toMatchObject({ code: '42501' });
    await s.checkedAgo(s.f.users.owner.sessionId, 0);
    expect(
      (await new RequestWithdrawalSignalService(s.f.runtime).read(owner, request.missionId))
        .withdrawn,
    ).toBe(true);
  });

  test('a reviewer gets no erasure, problem, placeholder or withdrawal numbers, only the reason', async () => {
    const counts = await s.service.todayCounts(inReal(s.f.users.reviewer.ctx));
    expect(counts).toMatchObject({
      erasureOpen: { n: null, reason: 'role' },
      problemReportsOpen: { n: null, reason: 'role' },
      placeholderMissions: { n: null, reason: 'role' },
      withdrawalSignals: { ids: null, reason: 'role' },
    });
  });

  test('an operator learns of a withdrawal only on a mission they own', async () => {
    const request = await realRequest();
    await withdraw(request);
    const operator = inReal(s.f.users.operator.ctx);
    expect((await s.service.todayCounts(operator))!.withdrawalSignals.ids).not.toContain(
      request.missionId,
    );
    await s.service.bulkAssign(inReal(s.f.users.owner.ctx), {
      commandId: randomUUID(),
      ownerId: s.f.users.operator.id,
      reason: 'Hand the withdrawn request to the operator',
      items: [{ missionId: request.missionId, expectedVersion: 1 }],
    });
    expect((await s.service.todayCounts(operator))!.withdrawalSignals.ids).toContain(
      request.missionId,
    );
  });

  test('the one-mission withdrawal flag is null for an operator on a mission they do not own, true for its owner and an admin', async () => {
    const request = await realRequest();
    await withdraw(request);
    const operator = inReal(s.f.users.operator.ctx);
    const realAdmin = await s.member(real, 'admin', 'real admin');
    // A real workspace member works under the commercial purpose, as the fixture's own members do.
    await s.asService(
      "UPDATE app.membership SET allowed_purposes=array_append(allowed_purposes,'commercial_qualification') WHERE tenant_id=$1 AND user_id=$2",
      [real, realAdmin.id],
    );
    const admin = inReal(realAdmin.ctx);
    // Not "not withdrawn": the operator cannot know, so the screen asks for the code check instead.
    expect(await s.service.withdrawalRequested(operator, request.missionId)).toBeNull();
    expect(await s.service.withdrawalRequested(admin, request.missionId)).toBe(true);
    expect(
      await s.service.withdrawalRequested(inReal(s.f.users.owner.ctx), request.missionId),
    ).toBe(true);
    // A mission whose request was not withdrawn is false for those who can say.
    const other = await realRequest();
    expect(await s.service.withdrawalRequested(admin, other.missionId)).toBe(false);
    await s.service.bulkAssign(inReal(s.f.users.owner.ctx), {
      commandId: randomUUID(),
      ownerId: s.f.users.operator.id,
      reason: 'Hand the withdrawn request to the operator',
      items: [{ missionId: request.missionId, expectedVersion: 1 }],
    });
    expect(await s.service.withdrawalRequested(operator, request.missionId)).toBe(true);
    expect(await s.service.withdrawalRequested(operator, other.missionId)).toBeNull();
    // A reviewer cannot say either way, and a mission of another workspace is not answered.
    expect(
      await s.service.withdrawalRequested(inReal(s.f.users.reviewer.ctx), request.missionId),
    ).toBeNull();
    expect(await s.service.withdrawalRequested(admin, randomUUID())).toBeNull();
  });
});

describe('the intake placeholder flag (ADR-094 D1)', () => {
  test('a new real intake mission is a placeholder; after an assignment it is not; a revoked owner has no eligible owner', async () => {
    const request = await realRequest();
    const owner = inReal(s.f.users.owner.ctx);
    let [flag] = (await s.service.flags(owner, [request.missionId]))!;
    expect(flag).toMatchObject({ eligibleOwner: true, intakePlaceholder: true, held: false });
    await s.service.bulkAssign(owner, {
      commandId: randomUUID(),
      ownerId: s.admin.id,
      reason: 'Admin takes this real request',
      items: [{ missionId: request.missionId, expectedVersion: 1 }],
    });
    [flag] = (await s.service.flags(owner, [request.missionId]))!;
    expect(flag).toMatchObject({ eligibleOwner: true, intakePlaceholder: false });
    await s.asService(
      'UPDATE app.membership SET revoked_at=now() WHERE tenant_id=$1 AND user_id=$2',
      [real, s.admin.id],
    );
    [flag] = (await s.service.flags(owner, [request.missionId]))!;
    expect(flag).toMatchObject({ eligibleOwner: false, intakePlaceholder: false });
    // The figure comes from the same rule, never a fixed number.
    const counts = await s.service.todayCounts(owner);
    const placeholders = (await s.service.flags(
      owner,
      (await s.f.owner.query('SELECT id FROM app.mission WHERE tenant_id=$1', [real])).rows.map(
        (r) => r.id,
      ),
    ))!.filter((f) => f.intakePlaceholder).length;
    expect(counts!.placeholderMissions).toEqual({ n: placeholders });
  });

  test('a sample workspace never sees the real workspace: no flags, no counts and no assignment rows', async () => {
    const request = await realRequest();
    const sample = s.f.users.owner.ctx;
    expect(await s.service.flags(sample, [request.missionId])).toEqual([]);
    const counts = await s.service.todayCounts(sample);
    expect(counts!.withdrawalSignals.ids).not.toContain(request.missionId);
    const rows = await rawContext(
      s.f.runtime,
      sample,
      'SELECT count(*)::int n FROM app.mission_assignment_batch WHERE tenant_id=$1',
      [real],
    );
    expect(rows.rows[0].n).toBe(0);
    const answer = await s.service.bulkAssign(sample, {
      commandId: randomUUID(),
      ownerId: s.f.users.operator.id,
      reason: 'Reach across into the real workspace',
      items: [{ missionId: request.missionId, expectedVersion: 1 }],
    });
    expect(answer.results).toEqual([
      { missionId: request.missionId, outcome: 'NOT_FOUND', version: null },
    ]);
  });
});
