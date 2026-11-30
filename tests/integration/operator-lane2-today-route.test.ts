import { beforeEach, describe, expect, test, vi } from 'vitest';

// Option D Lane 2, PR 1: the real GET /api/team-today handler, with the services behind it replaced by spies, so
// the order of checks (session, then membership, then reads) and what the body may hold are proved.
const tenant = '00000000-0000-4000-8000-0000000000a1';
const state: { s: unknown } = { s: null };
vi.mock('../../apps/web/lib/foundations', () => ({ foundations: () => state.s }));
const { GET } = await import('../../apps/web/app/api/team-today/route');

const calls: string[] = [];
const spy = <T>(name: string, value: T | (() => T | Promise<T>)) =>
  vi.fn(async () => {
    calls.push(name);
    return typeof value === 'function' ? (value as () => T)() : value;
  });
function services(role: string | null, patch: Record<string, unknown> = {}) {
  return {
    ready: Promise.resolve(),
    provider: { getSession: async () => ({ token: 'session-token' }) },
    access: {
      tenants: spy('tenants', role ? [{ id: tenant, name: 'Sample', role }] : []),
      today: spy('today', {
        acceptedQuotesNotStarted: 0,
        serviceRequestsToQuote: 0,
        repliesToReview: 1,
        meetingsNextSevenDays: 0,
        unavailable: [],
      }),
    },
    missions: {
      queue: spy('queue', { role, missions: [], total: 0, owners: [] }),
      counts: spy('counts', {
        role,
        actorId: 'actor-1',
        open: 0,
        overdue: 0,
        held: 0,
        unassigned: 0,
      }),
    },
    meetings: {
      workspace: spy('meetings', { meetings: [], next: null, followups: [], followupsNext: null }),
    },
    operations: {
      dashboard: spy('operations', {
        summary: { submitted: 3 },
        corridraMoney: [{ currency: 'USD' }],
      }),
    },
    ...patch,
  };
}
const ask = (query = `tenant=${tenant}`) =>
  GET(new Request(`http://corridra.test/api/team-today?${query}`));

beforeEach(() => {
  calls.length = 0;
  state.s = services('owner');
});

describe('GET /api/team-today', () => {
  test('no session answers 401 and reads nothing', async () => {
    state.s = services('owner', { provider: { getSession: async () => null } });
    const r = await ask();
    expect(r.status).toBe(401);
    expect(calls).toEqual([]);
    expect(r.headers.get('cache-control')).toBe('no-store');
  });

  test('a person who is not a member gets 403 before any read is made', async () => {
    state.s = services(null);
    const r = await ask();
    expect(r.status).toBe(403);
    expect(calls).toEqual(['tenants']);
    expect(r.headers.get('cache-control')).toBe('no-store');
  });

  test('unknown keys and malformed values answer 400 with no read', async () => {
    for (const query of [
      `tenant=${tenant}&extra=1`,
      `tenant=${tenant}&view=everything`,
      `tenant=not-a-uuid`,
      `tenant=${tenant}&scope=nobody`,
      `tenant=${tenant}&after=-3`,
    ]) {
      calls.length = 0;
      const r = await ask(query);
      expect(r.status, query).toBe(400);
      expect(calls, query).toEqual([]);
    }
  });

  test('a good answer is no-store and says which sources were read; the team view reads the count-only totals, not four queues', async () => {
    const r = await ask(`tenant=${tenant}&view=team`);
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('no-store');
    const body = await r.json();
    expect(body.sources).toMatchObject({
      missions: { state: 'ok' },
      totals: { state: 'ok' },
      counts: { state: 'ok' },
      meetings: { state: 'ok' },
      operations: { state: 'not_read' },
    });
    expect(calls.filter((c) => c === 'queue')).toHaveLength(1);
    expect(calls.filter((c) => c === 'counts')).toHaveLength(1);
  });

  test('an owner with no view in the address gets Team Operations; an operator gets My Work', async () => {
    expect((await (await ask()).json()).view).toBe('team');
    state.s = services('operator');
    expect((await (await ask()).json()).view).toBe('my');
    state.s = services('viewer');
    expect((await (await ask()).json()).view).toBe('team');
    expect((await (await ask(`tenant=${tenant}&view=my`)).json()).view).toBe('my');
  });

  test('My Work limits the list to the caller; Everyone does not', async () => {
    state.s = services('operator');
    await ask(`tenant=${tenant}&view=my`);
    const queue = (state.s as ReturnType<typeof services>).missions.queue;
    expect(queue).toHaveBeenLastCalledWith(expect.anything(), 'open', 0, { mine: true });
    await ask(`tenant=${tenant}&view=my&scope=all`);
    expect(queue).toHaveBeenLastCalledWith(expect.anything(), 'open', 0, {});
  });

  test('a viewer and a reviewer get operations unavailable(role) in Business Overview, and no money', async () => {
    for (const role of ['viewer', 'reviewer']) {
      calls.length = 0;
      state.s = services(role);
      const r = await ask(`tenant=${tenant}&view=business`);
      expect(r.status).toBe(200);
      const text = await r.text();
      const body = JSON.parse(text);
      expect(body.sources.operations).toEqual({ state: 'unavailable', reason: 'role' });
      expect(body.business).toBeNull();
      expect(text).not.toMatch(/amount|currency|money|USD/i);
      expect(calls).not.toContain('operations');
      // The business view did not read the lists, so it does not claim them.
      expect(body.sources.missions).toEqual({ state: 'not_read' });
    }
  });

  test('an owner gets the dashboard counts; the dashboard rows themselves are never passed on (the money is picked and summed per currency, see ov3-today.test.ts)', async () => {
    const text = await (await ask(`tenant=${tenant}&view=business`)).text();
    const body = JSON.parse(text);
    expect(body.business).toMatchObject({ submitted: 3 });
    expect(text).not.toMatch(/corridraMoney|observed_minor|USD/i);
  });

  test('a source that fails is unavailable with its reason, and the body holds no error text', async () => {
    const secret = 'relation "app.secret_table" does not exist';
    state.s = services('owner', {
      meetings: {
        workspace: vi.fn(async () => {
          throw new Error(secret);
        }),
      },
      access: {
        tenants: spy('tenants', [{ id: tenant, name: 'Sample', role: 'owner' }]),
        today: vi.fn(async () => {
          throw Object.assign(new Error(secret), { code: '42501' });
        }),
      },
    });
    const r = await ask(`tenant=${tenant}&view=team`);
    expect(r.status).toBe(200);
    const text = await r.text();
    expect(text).not.toContain('secret_table');
    const body = JSON.parse(text);
    expect(body.sources.meetings).toEqual({ state: 'unavailable', reason: 'failed' });
    expect(body.sources.counts).toEqual({ state: 'unavailable', reason: 'role' });
  });

  test('an unexpected failure outside a source is a plain 500 with fixed words', async () => {
    state.s = services('owner', {
      access: {
        tenants: vi.fn(async () => {
          throw new Error('connection string postgres://user:pw@host/db');
        }),
      },
    });
    const r = await ask();
    expect(r.status).toBe(500);
    expect(await r.text()).not.toContain('postgres://');
  });
});
