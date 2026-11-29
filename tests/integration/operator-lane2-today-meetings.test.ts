import { beforeAll, afterAll, describe, expect, test } from 'vitest';
import { randomUUID } from 'node:crypto';
import { accessFixture, command, future } from './access-fixture';
import { getTeamToday } from '../../packages/auth/src/team-today';
import {
  buildTeamToday,
  readTeamMeetings,
  type MeetingPage,
} from '../../packages/auth/src/team-today-items';

// Option D Lane 2, PR 1: Today's meetings and follow-ups come from a bounded walk of the real meetings read, never
// from its first ascending page (which holds the oldest rows). Proved on the database with more than 50 past meetings.
let f: Awaited<ReturnType<typeof accessFixture>>;
let seedMeetingId: string;
let seedMissionId: string;
beforeAll(async () => {
  f = await accessFixture();
  const i = await f.introduction();
  const m = await f.meetings.command(
    f.ctx,
    command('propose', {
      messageId: i.id,
      title: 'Synthetic Today seed',
      brief: 'Seed meeting for the Today tests.',
      participants: ['Synthetic Supplier Person', 'Synthetic Buyer Person'],
      ownerId: f.users.operator.id,
      nextAction: 'Send the agreed synthetic follow-up',
      dueAt: future(60),
      reason: 'Seed the synthetic Today tests',
    }),
  );
  seedMeetingId = m.id;
  seedMissionId = i.missionId;
});
afterAll(async () => {
  await f?.close();
});

/** Volume seeding only (the guards need a live access context, which a raw owner connection lacks). */
async function seedMeetings(rows: { status: string; daysFromNow: number; owner?: string }[]) {
  const ids = rows.map(() => randomUUID());
  const seed = await f.owner.connect();
  try {
    await seed.query("SET session_replication_role = 'replica'");
    for (const [index, row] of rows.entries())
      await seed.query(
        `INSERT INTO app.meeting(id,tenant_id,message_id,mission_id,title,status,owner_id,next_action,due_at,reason,created_by,
            starts_at,ends_at,timezone,local_start,local_end,location)
         SELECT $1,m.tenant_id,m.message_id,$2,$3,$4,COALESCE($6::uuid,m.owner_id),m.next_action,
            date_trunc('minute',now())+($5||' days')::interval,m.reason,m.created_by,
            date_trunc('minute',now())+($5||' days')::interval,date_trunc('minute',now())+($5||' days')::interval+interval '1 hour','UTC',
            to_char((date_trunc('minute',now())+($5||' days')::interval) AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI'),
            to_char((date_trunc('minute',now())+($5||' days')::interval+interval '1 hour') AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI'),'Synthetic room'
         FROM app.meeting m WHERE m.id=$7`,
        [
          ids[index],
          seedMissionId,
          `Synthetic Today meeting ${index}`,
          row.status,
          String(row.daysFromNow),
          row.owner ?? null,
          seedMeetingId,
        ],
      );
    await seed.query(
      `INSERT INTO app.meeting_brief(tenant_id,meeting_id,body,created_by)
       SELECT m.tenant_id,m.id,'Brief for the Today test',m.created_by FROM app.meeting m WHERE m.id=ANY($1::uuid[])`,
      [ids],
    );
  } finally {
    await seed.query('RESET session_replication_role');
    seed.release();
  }
  return ids;
}

const workspace = (options: { after?: string | null; followupsAfter?: string | null }) =>
  f.meetings.workspace(f.ctx, options) as unknown as Promise<MeetingPage>;

describe('more than 50 past meetings, then the meetings of the next days', () => {
  let upcoming: string[] = [];
  beforeAll(async () => {
    // 60 held meetings long past, three scheduled in the next days (one owned by the owner), one far away.
    await seedMeetings(
      Array.from({ length: 60 }, (_, i) => ({ status: 'HELD', daysFromNow: -300 + i })),
    );
    upcoming = await seedMeetings([
      { status: 'SCHEDULED', daysFromNow: 1 },
      { status: 'SCHEDULED', daysFromNow: 2, owner: f.users.owner.id },
      { status: 'SCHEDULED', daysFromNow: 3 },
      { status: 'SCHEDULED', daysFromNow: 30 },
    ]);
  });

  test('the first ascending page alone holds none of them (what a first-page read would miss)', async () => {
    const first = await workspace({});
    expect(first.meetings).toHaveLength(50);
    expect(first.meetings.filter((m) => upcoming.includes(m.id))).toEqual([]);
  });

  test('the bounded walk finds the three, flags nothing as capped, and agrees with the exact server count', async () => {
    const now = Date.now();
    const found = await readTeamMeetings(workspace, now);
    expect(found.capped).toEqual({ meetings: false, followups: false });
    const ids = found.meetings.map((m) => m.id);
    expect(ids).toEqual(expect.arrayContaining(upcoming.slice(0, 3)));
    const counts = await getTeamToday(f.runtime, f.ctx);
    expect(counts.meetingsNextSevenDays).toBe(3);
    const answer = buildTeamToday({
      view: 'team',
      role: 'operator',
      tenant: f.tenantA,
      now: new Date(now),
      missions: null,
      counts: { ok: true, value: counts },
      meetings: { ok: true, value: found },
      operations: null,
    });
    // The tile is the server's exact count; the list found the same three.
    expect(answer.counts.meetingsNextSevenDays).toEqual({ n: 3 });
    expect(answer.groups.upcoming.filter((i) => i.kind === 'meeting')).toHaveLength(3);
  });

  test('Mine keeps the one the person owns', async () => {
    const found = await readTeamMeetings(workspace, Date.now());
    const answer = buildTeamToday({
      view: 'my',
      role: 'owner',
      scope: 'mine',
      actorId: f.users.owner.id,
      tenant: f.tenantA,
      now: new Date(),
      missions: null,
      counts: null,
      meetings: { ok: true, value: found },
      operations: null,
    });
    expect(answer.groups.upcoming.map((i) => i.recordId)).toEqual([upcoming[1]]);
  });

  test('with a smaller walk the list is flagged as capped and is not offered as complete', async () => {
    const found = await readTeamMeetings(workspace, Date.now(), 1);
    expect(found.capped.meetings).toBe(true);
    const answer = buildTeamToday({
      view: 'team',
      role: 'operator',
      tenant: f.tenantA,
      now: new Date(),
      missions: null,
      counts: null,
      meetings: { ok: true, value: found },
      operations: null,
    });
    expect(answer.capped.meetings).toBe(true);
    expect(answer.groups.upcoming.filter((i) => i.kind === 'meeting')).toHaveLength(0);
  });
});
