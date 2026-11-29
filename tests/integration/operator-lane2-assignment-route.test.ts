import { beforeEach, describe, expect, test, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { DomainError, stepUpRequired } from '../../packages/domain/src/index';

// Option D Lane 2, PR 2 (ADR-094): the real route handlers of /api/team-today (with the assignment reads) and
// /api/team-assignment, with the services behind them replaced by spies, so what reaches the screen is proved: the
// placeholder and commitment flags, counts that are a dash with a reason when not installed, a stale write answered with
// the current record, and the refusals before any write.
const tenant = '00000000-0000-4000-8000-0000000000a1';
const missionA = '00000000-0000-4000-8000-0000000000b1';
const missionB = '00000000-0000-4000-8000-0000000000b2';
const state: { s: unknown } = { s: null };
vi.mock('../../apps/web/lib/foundations', () => ({ foundations: () => state.s }));
const today = await import('../../apps/web/app/api/team-today/route');
const assignment = await import('../../apps/web/app/api/team-assignment/[action]/route');

const calls: string[] = [];
const spy = <T>(name: string, value: T | ((...args: unknown[]) => T | Promise<T>)) =>
  vi.fn(async (...args: unknown[]) => {
    calls.push(name);
    return typeof value === 'function' ? (value as (...args: unknown[]) => T)(...args) : value;
  });
const row = (id: string) => ({
  id,
  status: 'DRAFT',
  version: 1,
  owner_id: 'owner-1',
  next_action: 'Review submitted brief',
  due_at: new Date(Date.now() + 86400000).toISOString(),
  brief: { company: `Company ${id.slice(-2)}` },
});
const installedCounts = {
  placeholderMissions: { n: 7 },
  targetBreaches: { n: 1 },
  erasureOpen: { n: 2 },
  problemReportsOpen: { n: null, reason: 'not_installed' },
  withdrawalSignals: { ids: [missionB] },
};
function services(patch: Record<string, unknown> = {}, role = 'owner') {
  return {
    ready: Promise.resolve(),
    config: { APP_ORIGIN: 'http://corridra.test' },
    provider: { getSession: async () => ({ token: 'session-token' }) },
    access: {
      tenants: spy('tenants', [{ id: tenant, name: 'Sample', role }]),
      today: spy('today', {
        acceptedQuotesNotStarted: 0,
        serviceRequestsToQuote: 0,
        repliesToReview: 0,
        meetingsNextSevenDays: 0,
        unavailable: [],
      }),
    },
    missions: {
      queue: spy('queue', {
        role,
        missions: [row(missionA), row(missionB)],
        total: 2,
        owners: [{ user_id: 'owner-1', name: 'Synthetic owner', role: 'owner' }],
      }),
      counts: spy('counts', {
        role,
        actorId: 'owner-1',
        open: 2,
        overdue: 0,
        held: 0,
        unassigned: 0,
      }),
    },
    meetings: {
      workspace: spy('meetings', { meetings: [], next: null, followups: [], followupsNext: null }),
    },
    operations: { dashboard: spy('operations', { summary: {} }) },
    assignment: {
      todayCounts: spy('todayCounts', installedCounts),
      flags: spy('flags', (_ctx: unknown, ids: unknown) =>
        (ids as string[]).map((missionId) => ({
          missionId,
          eligibleOwner: true,
          intakePlaceholder: missionId === missionA,
          held: false,
          targetAt: null,
          targetBreached: missionId === missionB ? true : null,
        })),
      ),
      bulkAssign: spy('bulkAssign', {
        batchId: 'batch-1',
        replayed: false,
        results: [
          { missionId: missionA, outcome: 'ASSIGNED', version: 2 },
          { missionId: missionB, outcome: 'STALE', version: 3 },
        ],
      }),
      setServiceTarget: spy('setServiceTarget', {
        state: 'stale',
        current: { targetVersion: 2, targetAt: '2026-12-10T10:00:00.000Z' },
      }),
      setNextAction: spy('setNextAction', { state: 'saved', replayed: false, version: 4 }),
      history: spy('history', { installed: true }),
      withdrawalRequested: spy('withdrawalRequested', true),
    },
    ...patch,
  };
}
type Answer = {
  counts: Record<string, { n: number | null; reason?: string }>;
  sources: Record<string, { state: string; reason?: string }>;
  groups: Record<string, { recordId: string; flags: Record<string, unknown> }[]>;
  owners: unknown[];
};
const ask = async (view: string) =>
  (await (
    await today.GET(
      new Request(`http://corridra.test/api/team-today?tenant=${tenant}&view=${view}`),
    )
  ).json()) as Answer;
const items = (answer: Answer) => Object.values(answer.groups).flat();
const post = (
  action: string,
  body: unknown,
  headers: Record<string, string> = {
    origin: 'http://corridra.test',
    'content-type': 'application/json',
  },
) =>
  assignment.POST(
    new Request(`http://corridra.test/api/team-assignment/${action}`, {
      method: 'POST',
      headers,
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ action }) },
  );

beforeEach(() => {
  calls.length = 0;
  state.s = services();
});

describe('GET /api/team-today with the team assignment module', () => {
  test('team view: placeholder, commitment and withdrawal flags on items, and the four counts', async () => {
    const answer = await ask('team');
    const a = items(answer).find((i) => i.recordId === missionA)!;
    const b = items(answer).find((i) => i.recordId === missionB)!;
    expect(a.flags).toMatchObject({
      placeholder: true,
      targetBreached: null,
      withdrawalRequested: false,
    });
    expect(b.flags).toMatchObject({
      placeholder: false,
      targetBreached: true,
      withdrawalRequested: true,
    });
    expect(answer.counts).toMatchObject({
      placeholderMissions: { n: 7 },
      targetBreaches: { n: 1 },
      erasureOpen: { n: 2 },
      problemReportsOpen: { n: null, reason: 'not_installed' },
    });
    expect(answer.sources.assignment).toEqual({ state: 'ok' });
    expect(answer.owners).toEqual([{ user_id: 'owner-1', name: 'Synthetic owner', role: 'owner' }]);
  });

  test('module not installed: the counts are a dash with "not_installed", never 0, and flags stay unknown', async () => {
    state.s = services({
      assignment: { todayCounts: spy('todayCounts', null), flags: spy('flags', null) },
    });
    const answer = await ask('team');
    for (const key of [
      'placeholderMissions',
      'targetBreaches',
      'erasureOpen',
      'problemReportsOpen',
    ])
      expect(answer.counts[key]).toEqual({ n: null, reason: 'not_installed' });
    expect(answer.sources.assignment).toEqual({ state: 'unavailable', reason: 'not_installed' });
    expect(items(answer).every((i) => i.flags.placeholder === null)).toBe(true);
  });

  test('a failed assignment read is a dash with "failed"; the rest of the view is still answered', async () => {
    state.s = services({
      assignment: {
        todayCounts: spy('todayCounts', () => {
          throw new Error('down');
        }),
        flags: spy('flags', []),
      },
    });
    const answer = await ask('team');
    expect(answer.counts.placeholderMissions).toEqual({ n: null, reason: 'failed' });
    expect(answer.sources.missions).toEqual({ state: 'ok' });
  });

  test('my view reads the flags but not the team counts; the business view reads neither', async () => {
    const mine = await ask('my');
    expect(calls).toContain('flags');
    expect(calls).not.toContain('todayCounts');
    expect(mine.counts.placeholderMissions).toBeUndefined();
    calls.length = 0;
    await ask('business');
    expect(calls).not.toContain('flags');
    expect(calls).not.toContain('todayCounts');
  });
});

describe('/api/team-assignment', () => {
  test('signed out: 401 and no write', async () => {
    state.s = services({ provider: { getSession: async () => null } });
    const r = await post('bulk', { tenant });
    expect(r.status).toBe(401);
    expect(calls).toEqual([]);
    expect(r.headers.get('cache-control')).toBe('no-store');
  });

  test('another origin or a body that is not JSON is refused before any write', async () => {
    const write = { tenant, commandId: randomUUID(), missionId: missionA, expectedVersion: 1 };
    for (const action of ['bulk', 'target', 'next-action']) {
      const elsewhere = await post(action, write, {
        origin: 'https://other.corridra.test',
        'content-type': 'application/json',
      });
      expect(elsewhere.status).toBe(403);
      expect(await elsewhere.json()).toMatchObject({ error: 'Request origin is not allowed' });
      expect((await post(action, write, { 'content-type': 'application/json' })).status).toBe(403);
      const form = await post(action, write, {
        origin: 'http://corridra.test',
        'content-type': 'text/plain',
      });
      expect(form.status).toBe(415);
    }
    expect(calls).toEqual([]);
  });

  test('a malformed, oversize or unknown request answers before any write', async () => {
    expect((await post('bulk', '{not json')).status).toBe(400);
    expect((await post('bulk', { tenant: 'not-a-uuid' })).status).toBe(400);
    expect((await post('bulk', 'x'.repeat(17 * 1024))).status).toBe(413);
    expect((await post('everything', { tenant })).status).toBe(404);
    expect(calls).toEqual([]);
  });

  test('a partial bulk result is 200 with one outcome per mission', async () => {
    const r = await post('bulk', { tenant, commandId: 'c', ownerId: 'o', reason: 'r', items: [] });
    expect(r.status).toBe(200);
    expect((await r.json()).results.map((x: { outcome: string }) => x.outcome)).toEqual([
      'ASSIGNED',
      'STALE',
    ]);
  });

  test('a stale commitment is 409 with the current one', async () => {
    const r = await post('target', { tenant });
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({
      code: 'STALE',
      current: { targetVersion: 2, targetAt: '2026-12-10T10:00:00.000Z' },
    });
  });

  test('refusals keep their status and words: denied 403, code needed 401, after the commitment 422', async () => {
    for (const [error, status, code] of [
      [new DomainError('Only an owner or admin can assign missions in bulk', 403), 403, undefined],
      [stepUpRequired(), 401, 'STEP_UP_REQUIRED'],
      [
        new DomainError(
          'The due date is after the commitment. Ask an owner or admin to change the commitment.',
          422,
        ),
        422,
        undefined,
      ],
    ] as const) {
      state.s = services({
        assignment: {
          ...services().assignment,
          bulkAssign: spy('bulkAssign', () => {
            throw error;
          }),
        },
      });
      const r = await post('bulk', { tenant });
      expect(r.status).toBe(status);
      const body = await r.json();
      expect(body.error).toBe(error.message);
      expect(body.code).toBe(code);
    }
  });

  test('the withdrawal flag is a boolean only', async () => {
    const r = await assignment.GET(
      new Request(
        `http://corridra.test/api/team-assignment/withdrawal-flag?tenant=${tenant}&mission=${missionA}`,
      ),
      { params: Promise.resolve({ action: 'withdrawal-flag' }) },
    );
    expect(await r.json()).toEqual({ requested: true });
  });
});
