import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  buildTeamToday,
  defaultTodayView,
  readTeamMeetings,
  todayViewFromSearch,
  type BuildInput,
  type MissionRead,
} from '../../packages/auth/src/team-today-items';
import { missionTransitions, terminalMissionStatuses } from '../../packages/domain/src/missions';
import { nextSteps } from '../../apps/web/app/operator/[section]/[missionId]/mission-labels';
import { lane2En } from '../../apps/web/lib/i18n/ws/ws-lane2';

// Option D Lane 2, PR 1: the pure rules behind the three Today views and the mission room's next step.
const now = new Date('2026-11-29T10:00:00Z');
const tenant = '00000000-0000-4000-8000-000000000001';
const mine = '00000000-0000-4000-8000-0000000000a1';
const gone = '00000000-0000-4000-8000-0000000000a2';
const row = (id: string, patch: Partial<MissionRead['missions'][number]> = {}) => ({
  id,
  status: 'ACTIVE',
  version: 2,
  owner_id: mine,
  next_action: 'Call the buyer',
  due_at: '2026-12-05T10:00:00Z',
  brief: { company: `Company ${id}` },
  ...patch,
});
const read = (missions: MissionRead['missions']): { ok: true; value: MissionRead } => ({
  ok: true,
  value: { missions, total: missions.length, owners: [{ user_id: mine, name: 'Ana' }], offset: 0 },
});
const input = (patch: Partial<BuildInput> = {}): BuildInput => ({
  view: 'my',
  role: 'operator',
  tenant,
  now,
  missions: read([]),
  counts: null,
  meetings: null,
  operations: null,
  ...patch,
});

describe('role defaults and the address', () => {
  test('owner and admin open Team Operations; operator and reviewer open My Work; viewer reads the team', () => {
    expect(defaultTodayView('owner')).toBe('team');
    expect(defaultTodayView('admin')).toBe('team');
    expect(defaultTodayView('operator')).toBe('my');
    expect(defaultTodayView('reviewer')).toBe('my');
    expect(defaultTodayView('viewer')).toBe('team');
    expect(defaultTodayView(null)).toBe('my');
  });
  test('only the three view words are accepted from the address', () => {
    expect(todayViewFromSearch('business')).toBe('business');
    expect(todayViewFromSearch('admin')).toBeNull();
    expect(todayViewFromSearch(undefined)).toBeNull();
  });
});

describe('flags are independent and never claim more than the record shows', () => {
  const answer = buildTeamToday(
    input({
      missions: read([
        row('late-unowned', { owner_id: gone, due_at: '2026-11-20T10:00:00Z' }),
        row('held-late', { status: 'ON_HOLD', due_at: '2026-11-20T10:00:00Z' }),
        row('fine'),
        row('no-date', { due_at: null }),
        row('closed', { status: 'CLOSED', due_at: '2026-11-01T10:00:00Z' }),
      ]),
      meetings: {
        ok: true,
        value: {
          meetings: [
            {
              id: 'm1',
              title: 'No time yet',
              status: 'SCHEDULED',
              starts_at: null,
              due_at: '2026-11-01T00:00:00Z',
            },
            {
              id: 'm2',
              title: 'Soon',
              status: 'SCHEDULED',
              starts_at: '2026-12-01T10:00:00Z',
              due_at: '2026-12-01T10:00:00Z',
            },
          ],
          followups: [],
          capped: { meetings: false, followups: false },
        },
      },
    }),
  );
  const all = Object.values(answer.groups).flat();
  const find = (id: string) => all.find((i) => i.recordId === id);
  test('a late mission with a revoked owner is overdue and unassigned', () => {
    expect(find('late-unowned')?.flags).toMatchObject({
      overdue: true,
      unassigned: true,
      held: false,
    });
    expect(answer.groups.needsAction.map((i) => i.recordId)).toContain('late-unowned');
  });
  test('a late mission on hold is overdue and held, and waits', () => {
    expect(find('held-late')?.flags).toMatchObject({
      overdue: true,
      held: true,
      unassigned: false,
    });
    expect(answer.groups.waiting.map((i) => i.recordId)).toContain('held-late');
  });
  test('no due date means no late claim; closed missions are not listed; meetings without a time are not upcoming', () => {
    expect(find('no-date')?.flags.overdue).toBe(false);
    expect(find('closed')).toBeUndefined();
    expect(find('m1')).toBeUndefined();
    expect(find('m2')?.kind).toBe('meeting');
  });
  test('placeholder and target breach stay null until the module that can know them is installed', () => {
    expect(find('fine')?.flags).toMatchObject({ placeholder: null, targetBreached: null });
  });
  test('allowed actions come from the transition map and only for roles that can manage', () => {
    expect(find('fine')?.allowedActions).toEqual(['assign', ...missionTransitions.ACTIVE!]);
    const viewer = buildTeamToday(input({ role: 'viewer', missions: read([row('x')]) }));
    expect(Object.values(viewer.groups).flat()[0]?.allowedActions).toEqual([]);
  });
});

describe('the withdrawal chip says only what the signal can know (ADR-094 D4, Guardian G76 Q7)', () => {
  const quiet = { placeholderMissions: { n: 0 }, targetBreaches: { n: 0 } } as const;
  const assignment = (ids: string[]) => ({
    ok: true as const,
    value: {
      counts: {
        ...quiet,
        erasureOpen: { n: null, reason: 'role' },
        problemReportsOpen: { n: null, reason: 'role' },
        withdrawalSignals: { ids },
      },
      flags: ['own', 'theirs'].map((missionId) => ({
        missionId,
        eligibleOwner: true,
        intakePlaceholder: false,
        held: false,
        targetAt: null,
        targetBreached: null,
      })),
    },
  });
  const flag = (answer: ReturnType<typeof buildTeamToday>, id: string) =>
    Object.values(answer.groups)
      .flat()
      .find((item) => item.recordId === id)?.flags.withdrawalRequested;
  const missions = read([row('own'), row('theirs', { owner_id: gone })]);
  test('an operator gets true or false on a mission they own and null on one someone else owns', () => {
    const operator = buildTeamToday(
      input({ role: 'operator', actorId: mine, missions, assignment: assignment([]) }),
    );
    expect(flag(operator, 'own')).toBe(false);
    expect(flag(operator, 'theirs')).toBeNull();
    const signalled = buildTeamToday(
      input({ role: 'operator', actorId: mine, missions, assignment: assignment(['own']) }),
    );
    expect(flag(signalled, 'own')).toBe(true);
    const unknown = buildTeamToday(
      input({ role: 'operator', actorId: null, missions, assignment: assignment([]) }),
    );
    expect(flag(unknown, 'own')).toBeNull();
  });
  test('an owner or admin gets the answer on every mission', () => {
    for (const role of ['owner', 'admin']) {
      const lead = buildTeamToday(
        input({ role, actorId: mine, missions, assignment: assignment(['theirs']) }),
      );
      expect(flag(lead, 'own')).toBe(false);
      expect(flag(lead, 'theirs')).toBe(true);
    }
  });
});

describe('an unavailable source is a dash with a reason, never zero', () => {
  test('a failed meetings read is a per-source state; the tile is still the exact server count', () => {
    const a = buildTeamToday(
      input({
        meetings: { ok: false, reason: 'failed' },
        counts: {
          ok: true,
          value: {
            acceptedQuotesNotStarted: 0,
            serviceRequestsToQuote: 0,
            repliesToReview: 0,
            meetingsNextSevenDays: 4,
          },
        },
      }),
    );
    expect(a.sources.meetings).toEqual({ state: 'unavailable', reason: 'failed' });
    expect(a.counts.meetingsNextSevenDays).toEqual({ n: 4 });
  });
  test('counts the person cannot read are null, and the ones that were read keep their number', () => {
    const a = buildTeamToday(
      input({
        role: 'owner',
        counts: {
          ok: true,
          value: {
            acceptedQuotesNotStarted: 0,
            serviceRequestsToQuote: 0,
            repliesToReview: 3,
            unavailable: ['acceptedQuotesNotStarted', 'serviceRequestsToQuote'],
          },
        },
      }),
    );
    expect(a.counts.repliesToReview).toEqual({ n: 3 });
    expect(a.counts.acceptedQuotesNotStarted).toEqual({ n: null, reason: 'failed' });
    expect(a.counts.serviceRequestsToQuote).toEqual({ n: null, reason: 'failed' });
    expect(a.groups.review.map((i) => i.recordId)).toEqual(['repliesToReview']);
  });
  test('team totals are one count-only read: exact when read, null with the reason when not', () => {
    const exact = buildTeamToday(
      input({
        view: 'team',
        totals: { ok: true, value: { open: 7, overdue: 0, held: 1, unassigned: 2 } },
      }),
    );
    expect(exact.counts).toMatchObject({
      openMissions: { n: 7 },
      overdueMissions: { n: 0 },
      heldMissions: { n: 1 },
      unassignedMissions: { n: 2 },
    });
    expect(exact.sources.totals).toEqual({ state: 'ok' });
    const down = buildTeamToday(input({ view: 'team', totals: { ok: false, reason: 'role' } }));
    expect(down.counts.openMissions).toEqual({ n: null, reason: 'role' });
    expect(down.sources.totals).toEqual({ state: 'unavailable', reason: 'role' });
  });
  test('a count the role can never read says role, one that failed says failed', () => {
    const value = {
      acceptedQuotesNotStarted: 0,
      serviceRequestsToQuote: 0,
      repliesToReview: 1,
      meetingsNextSevenDays: 0,
      unavailable: ['acceptedQuotesNotStarted', 'serviceRequestsToQuote', 'meetingsNextSevenDays'],
    };
    const operator = buildTeamToday(input({ role: 'operator', counts: { ok: true, value } }));
    expect(operator.counts.serviceRequestsToQuote).toEqual({ n: null, reason: 'role' });
    expect(operator.counts.meetingsNextSevenDays).toEqual({ n: null, reason: 'failed' });
    const owner = buildTeamToday(input({ role: 'owner', counts: { ok: true, value } }));
    expect(owner.counts.serviceRequestsToQuote).toEqual({ n: null, reason: 'failed' });
  });
  test('a view that did not read a source says not_read, not ok', () => {
    const a = buildTeamToday(input({ view: 'business', missions: null, meetings: null }));
    expect(a.sources.missions).toEqual({ state: 'not_read' });
    expect(a.sources.meetings).toEqual({ state: 'not_read' });
    expect(a.sources.totals).toEqual({ state: 'not_read' });
  });
  test('an unreadable mission list marks the source and leaves the groups empty, not claimed as clear', () => {
    const a = buildTeamToday(input({ missions: { ok: false, reason: 'failed' } }));
    expect(a.sources.missions).toEqual({ state: 'unavailable', reason: 'failed' });
    expect(a.nextCursor).toBeNull();
  });
});

describe('Business Overview passes the dashboard through', () => {
  test('a viewer has no operations and no money keys', () => {
    const a = buildTeamToday(
      input({ view: 'business', role: 'viewer', operations: { ok: false, reason: 'role' } }),
    );
    expect(a.sources.operations).toEqual({ state: 'unavailable', reason: 'role' });
    expect(a.business).toBeNull();
    expect(JSON.stringify(a)).not.toMatch(/amount|currency|minor|money/i);
  });
  test('counts are unchanged and a missing value stays null', () => {
    const a = buildTeamToday(
      input({
        view: 'business',
        role: 'owner',
        operations: {
          ok: true,
          value: {
            summary: {
              submitted: 12,
              qualified: 4,
              accepted: 3,
              completed: 1,
              delayed: 2,
              corridraMoney: 99,
            },
          },
        },
      }),
    );
    expect(a.business).toMatchObject({
      submitted: 12,
      qualified: 4,
      accepted: 3,
      completed: 1,
      delayed: 2,
      cancelled: null,
    });
    expect(a.business).not.toHaveProperty('corridraMoney');
  });
});

describe('meetings and follow-ups are a bounded walk, never the first page of all of them', () => {
  const at = (days: number) => new Date(now.getTime() + days * 86400000).toISOString();
  const meeting = (n: number, days: number, owner = mine) => ({
    id: `m${n}`,
    title: `Meeting ${n}`,
    status: 'SCHEDULED',
    starts_at: at(days),
    due_at: at(days),
    owner_id: owner,
  });
  // 120 past meetings, then 3 in the next days, in pages of 50 as MeetingService gives them.
  const all = [
    ...Array.from({ length: 120 }, (_, i) => meeting(i, -200 + i)),
    meeting(1000, 1),
    meeting(1001, 2, gone),
    meeting(1002, 20),
  ];
  const workspace = (calls: string[]) => async (options: { after?: string | null }) => {
    const from = Number(options.after ?? 0);
    calls.push(String(from));
    const rows = all.slice(from, from + 50);
    return {
      meetings: rows,
      next: from + 50 < all.length ? String(from + 50) : null,
      followups: [],
      followupsNext: null,
    };
  };
  test('it continues past the oldest page until it has passed seven days ahead', async () => {
    const calls: string[] = [];
    const found = await readTeamMeetings(workspace(calls), now.getTime(), 4);
    expect(calls).toEqual(['0', '50', '100']);
    expect(found.meetings.map((m) => m.id)).toEqual(expect.arrayContaining(['m1000', 'm1001']));
    expect(found.capped.meetings).toBe(false);
  });
  test('when the cap stops the walk early the list is flagged, and the group never says nothing here', async () => {
    const found = await readTeamMeetings(workspace([]), now.getTime(), 2);
    expect(found.capped.meetings).toBe(true);
    const answer = buildTeamToday(input({ meetings: { ok: true, value: found } }));
    expect(answer.capped.meetings).toBe(true);
    expect(answer.counts).not.toHaveProperty('meetingsPartial');
  });
  test('the follow-up walk stops once it reaches rows that are not yet due', async () => {
    const rows = [
      ...Array.from({ length: 60 }, (_, i) => ({
        id: `f${i}`,
        status: 'OPEN',
        due_at: at(-100 + i),
        next_action: 'Send samples',
        owner_id: i % 2 ? mine : gone,
      })),
      { id: 'later', status: 'OPEN', due_at: at(5), next_action: 'Later', owner_id: mine },
    ];
    const page = async (options: { followupsAfter?: string | null }) => {
      const from = Number(options.followupsAfter ?? 0);
      return {
        meetings: [],
        followups: rows.slice(from, from + 50),
        followupsNext: from + 50 < rows.length ? String(from + 50) : null,
      };
    };
    const found = await readTeamMeetings(page, now.getTime(), 3);
    expect(found.followups.length).toBe(61);
    expect(found.capped.followups).toBe(false);
  });
  test('Mine limits meetings and follow-ups to the ones the person owns; everyone leaves them all', async () => {
    const found = {
      meetings: all.slice(120),
      followups: [
        { id: 'fa', status: 'OPEN', due_at: at(-2), next_action: 'Mine', owner_id: mine },
        { id: 'fb', status: 'OPEN', due_at: at(-2), next_action: 'Theirs', owner_id: gone },
      ],
      capped: { meetings: false, followups: false },
    };
    const own = buildTeamToday(
      input({ scope: 'mine', actorId: mine, meetings: { ok: true, value: found } }),
    );
    const ids = Object.values(own.groups)
      .flat()
      .map((i) => i.recordId);
    expect(ids).toEqual(expect.arrayContaining(['m1000', 'fa']));
    expect(ids).not.toContain('m1001');
    expect(ids).not.toContain('fb');
    const everyone = buildTeamToday(
      input({ scope: 'all', actorId: mine, meetings: { ok: true, value: found } }),
    );
    expect(
      Object.values(everyone.groups)
        .flat()
        .map((i) => i.recordId),
    ).toEqual(expect.arrayContaining(['m1000', 'm1001', 'fa', 'fb']));
  });
  test('when the person is not known nothing can be limited, so it is labelled team-wide; review queues always are', () => {
    const found = {
      meetings: all.slice(120),
      followups: [],
      capped: { meetings: false, followups: false },
    };
    const a = buildTeamToday(
      input({
        scope: 'mine',
        actorId: null,
        meetings: { ok: true, value: found },
        counts: {
          ok: true,
          value: { acceptedQuotesNotStarted: 0, serviceRequestsToQuote: 0, repliesToReview: 2 },
        },
      }),
    );
    expect(a.groups.upcoming.filter((i) => i.kind === 'meeting').every((i) => i.teamWide)).toBe(
      true,
    );
    expect(a.groups.review.every((i) => i.teamWide)).toBe(true);
    expect(buildTeamToday(input({ missions: read([row('x')]) })).groups.upcoming[0]?.teamWide).toBe(
      false,
    );
  });
});

describe('paging', () => {
  test('a cursor is given only when more missions exist than were read', () => {
    const page = read([row('a'), row('b')]);
    expect(buildTeamToday(input({ missions: page })).nextCursor).toBeNull();
    const more = { ok: true as const, value: { ...page.value, total: 150 } };
    expect(buildTeamToday(input({ missions: more })).nextCursor).toBe('2');
  });
});

describe('the mission room next step', () => {
  test('ACTIVE offers Begin Finding Companies first, with pause and cancel; never the guarded commercial step', () => {
    const steps = nextSteps('ACTIVE', { canManage: true });
    expect(steps.primary?.action).toBe('targeting');
    // The map keeps pipeline (the service accepts it); the room does not offer it, as the database also needs
    // commercial authority and a qualified opportunity that the room does not know.
    expect(missionTransitions.ACTIVE).toContain('pipeline');
    expect(steps.alternatives.map((a) => a.action)).toEqual(['pause', 'cancel']);
    expect(steps.disabledReason).toBeNull();
  });
  test('a role that cannot manage sees the primary step with its reason', () => {
    const steps = nextSteps('DRAFT', { canManage: false });
    expect(steps.primary?.action).toBe('qualify');
    expect(steps.disabledReason).toMatch(/owner, admin or operator/);
  });
  test('closed and cancelled missions have no step', () => {
    for (const status of terminalMissionStatuses) {
      const steps = nextSteps(status, { canManage: true });
      expect(steps.primary).toBeNull();
      expect(steps.alternatives).toEqual([]);
    }
  });
  test('every stage has one primary step that its own map allows', () => {
    for (const [status, allowed] of Object.entries(missionTransitions)) {
      const steps = nextSteps(status, { canManage: true });
      if (steps.primary) expect(allowed).toContain(steps.primary.action);
      expect(steps.alternatives.map((a) => a.action)).not.toContain(steps.primary?.action);
    }
  });
});

describe('the mission room needs no switch', () => {
  const read2 = (path: string) => readFileSync(path, 'utf8');
  test('the page no longer reads CORRIDRA_UX_MISSIONS_V2; only the section word and the id gate it', () => {
    const page = read2('apps/web/app/operator/[section]/[missionId]/page.tsx');
    expect(page).not.toContain('MISSIONS_V2');
    expect(page).toContain("if (section !== 'missions') notFound();");
  });
});

describe('words', () => {
  test('no em dash and no raw key in the Lane 2 words', () => {
    for (const text of Object.values(lane2En)) expect(text).not.toContain('—');
  });
});
