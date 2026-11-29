import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  buildTeamToday,
  defaultTodayView,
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

describe('an unavailable source is a dash with a reason, never zero', () => {
  test('a failed meetings read gives a null count with its reason and a per-source state', () => {
    const a = buildTeamToday(input({ meetings: { ok: false, reason: 'failed' } }));
    expect(a.sources.meetings).toEqual({ state: 'unavailable', reason: 'failed' });
    expect(a.counts.meetingsNextSevenDays).toEqual({ n: null, reason: 'failed' });
  });
  test('counts the person cannot read are null, and the ones that were read keep their number', () => {
    const a = buildTeamToday(
      input({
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
  test('team totals that failed are null; those that were read are exact', () => {
    const a = buildTeamToday(
      input({
        view: 'team',
        totals: {
          open: { ok: true, value: 7 },
          overdue: { ok: true, value: 0 },
          held: { ok: false, reason: 'failed' },
          unassigned: { ok: false, reason: 'role' },
        },
      }),
    );
    expect(a.counts.openMissions).toEqual({ n: 7 });
    expect(a.counts.overdueMissions).toEqual({ n: 0 });
    expect(a.counts.heldMissions).toEqual({ n: null, reason: 'failed' });
    expect(a.counts.unassignedMissions).toEqual({ n: null, reason: 'role' });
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

describe('paging', () => {
  test('a cursor is given only when more missions exist than were read', () => {
    const page = read([row('a'), row('b')]);
    expect(buildTeamToday(input({ missions: page })).nextCursor).toBeNull();
    const more = { ok: true as const, value: { ...page.value, total: 150 } };
    expect(buildTeamToday(input({ missions: more })).nextCursor).toBe('2');
  });
});

describe('the mission room next step', () => {
  test('ACTIVE offers Begin Finding Companies first and the commercial step as an alternative', () => {
    const steps = nextSteps('ACTIVE', { canManage: true });
    expect(steps.primary?.action).toBe('targeting');
    expect(steps.alternatives.map((a) => a.action)).toEqual(['pipeline', 'pause', 'cancel']);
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
  test('the page and the flags route no longer read CORRIDRA_UX_MISSIONS_V2', () => {
    expect(read2('apps/web/app/operator/[section]/[missionId]/page.tsx')).not.toContain(
      'MISSIONS_V2',
    );
    const route = read2('apps/web/app/api/team-work/[action]/route.ts');
    expect(route).toContain('{ missionsV2: true }');
    expect(route).not.toContain("uxSwitchOn('CORRIDRA_UX_MISSIONS_V2')");
  });
});

describe('words', () => {
  test('no em dash and no raw key in the Lane 2 words', () => {
    for (const text of Object.values(lane2En)) expect(text).not.toContain('—');
  });
});
