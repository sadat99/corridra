import { randomUUID } from 'node:crypto';
import { future, realStaffFixture } from './real-staff-fixture';
import { MissionService } from '../../packages/missions/src/index';
import { migrateMissionStageMarks } from '../../packages/db/src/mission-stage-mark-migrate';
import { MissionStageMarkService } from '../../packages/missions/src/mission-stage-marks';
import { CustomerWorkspaceService } from '../../packages/auth/src/customer-workspaces';
import { CustomerRequestService } from '../../packages/auth/src/customer-requests';
import { CustomerRequestDetailService } from '../../packages/auth/src/customer-request-details';
import type { DatabasePool, RequestContext } from '../../packages/db/src/index';
import { CustomerSessionBoundary } from '../../packages/auth/src/customer-session';

/** The customer read on its own, in a verified customer session, as the detail route would call it. */
class StageMarkProbe extends CustomerSessionBoundary {
  read(requestId: string) {
    return this.transaction(
      async (db) =>
        (await db.query('SELECT customer.request_stage_marks($1) AS marks', [requestId])).rows[0]
          .marks as { notNeeded: string[] },
    );
  }
}

// ADR-097 test set-up: the base schema, the customer real-use modules and (unless asked not to) the stage marks module on
// one throwaway database, staff of the real intake workspace under its processing purpose, and real customers who make a
// request inside a workspace another person owns.
export const stageIssuer =
  'https://ep-stage-marks-fixture.neonauth.c-5.eu-central-1.aws.neon.tech/corridra/auth';
const options = {
  enabled: true,
  synthetic: false,
  production: false,
  issuer: stageIssuer,
  openAdmission: true,
  dataMode: 'real' as const,
};
// Privacy checks look for whole words only, after generated ids, timestamps and long hex tokens are removed, so a word
// that happens to sit inside a uuid or a hash never counts as a leak and a real leak always does.
const generated = [
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
  /\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}(:?\d{2})?)?/g,
  /[0-9a-f]{32,}/gi,
];
/** Whether a value (text, object or error) shows a word or phrase as a whole, once generated ids are taken out. */
export function containsLeak(value: unknown, word: string): boolean {
  let text =
    typeof value === 'string'
      ? value
      : value instanceof Error
        ? JSON.stringify({ ...value, message: value.message })
        : JSON.stringify(value);
  for (const pattern of generated) text = text.replace(pattern, ' ');
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'i').test(text);
}
/** Whether any key or value of a JSON value is exactly this id, time or token (compared whole, case aside). */
export function containsValue(value: unknown, needle: string): boolean {
  const wanted = needle.toLowerCase();
  const walk = (item: unknown): boolean =>
    Array.isArray(item)
      ? item.some(walk)
      : item !== null && typeof item === 'object'
        ? Object.entries(item).some(([key, inner]) => key.toLowerCase() === wanted || walk(inner))
        : String(item).toLowerCase() === wanted;
  return walk(JSON.parse(JSON.stringify(value)));
}
export type StageMarkFixture = Awaited<ReturnType<typeof stageMarkFixture>>;

const brief = (email: string) => ({
  objective: 'Source suppliers' as const,
  market: 'China',
  attendance: 'Not decided' as const,
  startDate: '',
  endDate: '',
  timezone: 'Asia/Dhaka',
  offer: 'Packaging machinery requirements ' + randomUUID(),
  website: 'https://business.test/catalogue',
  outcomes: ['Supplier visits' as const],
  notes: 'Original exclusions and support obligations',
  name: 'Request owner',
  company: 'Packaging company',
  email,
  acknowledged: true as const,
});

export async function stageMarkFixture(settings: { install?: boolean } = {}) {
  const s = await realStaffFixture(stageIssuer, 'stage-marks-fixture-secret');
  if (settings.install !== false) await migrateMissionStageMarks(s.f.owner);
  const marks = new MissionStageMarkService(s.f.runtime);
  const users = s.f.users;

  /** A staff member of the real intake workspace, under its processing purpose. */
  const staff = (who = users.operator): RequestContext => ({
    ...who.ctx,
    tenantId: s.intakeTenantId,
    purpose: 'commercial_qualification',
  });
  /** A sample mission in the fixture's sample workspace (tenant A), still a draft at version 1. */
  const sampleMissions = new MissionService(s.f.runtime, 'stage-marks-sample-secret');
  async function sampleMission() {
    const made = await sampleMissions.submit(randomUUID(), {
      objective: 'Sell in a new market',
      market: 'Spain',
      attendance: 'No',
      startDate: '',
      endDate: '',
      timezone: 'Europe/Madrid',
      offer: `Sample hotel towels for distributors ${randomUUID()}`,
      website: 'https://example.invalid/catalogue',
      outcomes: ['Relevant meetings'],
      notes: 'Sample test only',
      name: 'Test Person',
      company: 'Example Test Company',
      email: 'mission@example.invalid',
      acknowledged: true,
    });
    return made.id as string;
  }
  /** Every fixture session gets a fresh authenticator check again. */
  const freshChecks = () => s.f.owner.query('UPDATE identity.assurance SET verified_at=now()');
  const staleCheck = (sessionId: string) =>
    s.f.owner.query(
      "UPDATE identity.assurance SET verified_at=now()-interval '10 minutes' WHERE session_id=$1",
      [sessionId],
    );

  const reason = 'Supplier visits were skipped by the customer on purpose';
  const mark = (
    ctx: RequestContext,
    missionId: string,
    value: 'not_needed' | 'needed',
    expectedVersion: number,
    commandId: string = randomUUID(),
    why = reason,
  ) =>
    marks.record(ctx, {
      missionId,
      stage: 'visit',
      mark: value,
      reason: why,
      expectedVersion,
      commandId,
    });

  /**
   * Mission stage commands as the fixture owner through MissionService, each at the version the mission is at, so every
   * status and every command row is the real one. The database's own preconditions for the later stages (an approved
   * introduction, commercial authority) are not what these tests are about, so they are switched off while the commands
   * run, as tests/integration/operator-lane2-today-items does.
   */
  async function move(missionId: string, ...actions: string[]) {
    await s.f.owner.query('ALTER TABLE app.mission DISABLE TRIGGER mission_guard');
    await s.f.owner.query('ALTER TABLE app.mission DISABLE TRIGGER commercial_qualification');
    try {
      await commands(missionId, actions);
    } finally {
      await s.f.owner.query('ALTER TABLE app.mission ENABLE TRIGGER mission_guard');
      await s.f.owner.query('ALTER TABLE app.mission ENABLE TRIGGER commercial_qualification');
    }
  }
  async function commands(missionId: string, actions: string[]) {
    for (const action of actions) {
      const { version } = (
        await s.f.owner.query('SELECT version FROM app.mission WHERE id=$1', [missionId])
      ).rows[0];
      await s.missions.command(s.ctx, {
        id: missionId,
        version,
        commandId: randomUUID(),
        action,
        ownerId: users.owner.id,
        reason: 'Moved on from the supplied company details',
        nextAction: 'Review relevant supplier introductions',
        dueAt: future(),
        marketCode: 'CN',
        targetProfile: 'Machinery manufacturers with export experience',
      });
    }
  }
  const status = async (missionId: string) =>
    (await s.f.owner.query('SELECT status,held_from FROM app.mission WHERE id=$1', [missionId]))
      .rows[0] as { status: string; held_from: string | null };

  const sessionFor = (subject: string) => async () => ({
    subject,
    email: subject + '@business.test',
    emailVerified: true,
    expiresAt: new Date(Date.now() + 3600000),
  });
  const workspaces = (who: string) =>
    new CustomerWorkspaceService(s.f.runtime, s.f.auth, options, sessionFor(who));
  const details = (who: string, pool: DatabasePool = s.f.runtime) =>
    new CustomerRequestDetailService(pool, s.f.auth, options, sessionFor(who));
  const stageRead = (who: string, requestId: string) =>
    new StageMarkProbe(s.f.runtime, s.f.auth, options, sessionFor(who)).read(requestId);

  /**
   * A real request: a fresh workspace owned by one person, a second person who joins it and makes the request, and the
   * mission it became in the real intake workspace (a draft at version 1).
   */
  async function customerRequest() {
    const owner = 'stage-owner-' + randomUUID().slice(0, 8);
    const author = 'stage-author-' + randomUUID().slice(0, 8);
    const workspaceId = (
      await workspaces(owner).provision({ commandId: randomUUID(), name: 'Packaging workspace' })
    ).id as string;
    const join = async () => {
      const invitation = await workspaces(owner).access({
        action: 'invite',
        commandId: randomUUID(),
        workspaceId,
        label: 'Colleague who makes the request',
      });
      return (
        await workspaces(author).access({
          action: 'accept',
          commandId: randomUUID(),
          token: invitation.token!,
        })
      ).memberId as string;
    };
    const memberId = await join();
    const created = await new CustomerRequestService(
      s.f.runtime,
      s.f.auth,
      options,
      sessionFor(author),
    ).submit(
      { commandId: randomUUID(), workspaceId, brief: brief(author + '@business.test') },
      (context, b) => s.missions.prepareCustomerIntake(context, b),
    );
    const requestId = created.id as string;
    const missionId = (
      await s.f.owner.query('SELECT mission_id FROM customer_private.owned_request WHERE id=$1', [
        requestId,
      ])
    ).rows[0].mission_id as string;
    const removeAuthor = (member: string) =>
      workspaces(owner).access({
        action: 'revoke',
        commandId: randomUUID(),
        workspaceId,
        kind: 'membership',
        targetId: member,
      });
    return { owner, author, workspaceId, memberId, requestId, missionId, join, removeAuthor };
  }

  return {
    ...s,
    marks,
    users,
    staff,
    sampleMission,
    freshChecks,
    staleCheck,
    reason,
    mark,
    move,
    status,
    workspaces,
    details,
    stageRead,
    customerRequest,
  };
}
