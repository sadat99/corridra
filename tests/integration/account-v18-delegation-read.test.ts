import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Customer account v18 Delegations hub, the server read (review fix F3): when the participant read fails, the list has
// no registrations, so the pill counts must say "at least" (N+) instead of drawing an exact 0 or N.
const read = vi.hoisted(() => ({
  own: async (): Promise<unknown> => ({ registrations: [], nextAfter: null }),
  list: {
    items: [] as unknown[],
    unreadable: [] as string[],
    partial: false,
    skippedWorkspaces: 0,
    workspaces: [] as unknown[],
  },
}));
vi.mock('../../apps/web/lib/foundations', () => ({
  foundations: () => ({
    ready: Promise.resolve(),
    customerParticipants: { own: () => read.own() },
  }),
}));
vi.mock('../../apps/web/lib/work-items/load', () => ({
  loadWorkItems: async () => read.list,
}));

const names = [
  'CORRIDRA_CUSTOMER_PROGRAMMES_ENABLED',
  'CORRIDRA_CUSTOMER_PARTICIPANTS_ENABLED',
  'CORRIDRA_CUSTOMER_REQUESTS_ENABLED',
  'CORRIDRA_CUSTOMER_WORKSPACES_ENABLED',
  'DATA_ENVIRONMENT',
] as const;
const saved = Object.fromEntries(names.map((name) => [name, process.env[name]]));
beforeEach(() => {
  process.env.DATA_ENVIRONMENT = 'synthetic';
  for (const name of names.slice(0, 4)) process.env[name] = 'true';
});
afterEach(() => {
  for (const name of names)
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
});
const run = async () => {
  const { readDelegations } =
    await import('../../apps/web/app/account/delegation-hub/read-delegations');
  return await readDelegations('user-1', 'https://auth.example');
};

describe('readDelegations when the registrations read fails', () => {
  it('reports the read as unread and the take-part count as partial (N+), not as an exact zero', async () => {
    read.own = async () => {
      throw new Error('database down');
    };
    const result = await run();
    expect(result.unread).toBe(true);
    expect(result.participatePartial).toBe(true);
    expect(result.rows).toEqual([]);
  });

  it('recovers: a read that works reports no partial count and no unread', async () => {
    read.own = async () => ({ registrations: [], nextAfter: null });
    const result = await run();
    expect(result.unread).toBe(false);
    expect(result.participatePartial).toBe(false);
  });

  it('a registrations list cut off at the page cap stays partial without being unread', async () => {
    read.own = async () => ({ registrations: [], nextAfter: 'more' });
    const result = await run();
    expect(result.unread).toBe(false);
    expect(result.participatePartial).toBe(true);
  });
});

describe('readDelegations carries what the Organising list filters by', () => {
  const programme = (id: string, archived?: boolean) => ({
    key: `programme:${id}`,
    kind: 'programme',
    id,
    workspaceId: 'w1',
    family: 'ORGANISE',
    title: `Programme ${id}`,
    status: '',
    at: '2026-11-03T09:00:00Z',
    atKind: 'created',
    href: '/account/delegations/w1',
    ...(archived === undefined ? {} : { archived }),
  });
  it('keeps the workspace, programme id and archived flag on each organise row, and returns the workspaces', async () => {
    read.own = async () => ({ registrations: [], nextAfter: null });
    read.list = {
      items: [programme('p1', true), programme('p2', false), programme('p3')],
      unreadable: [],
      partial: false,
      skippedWorkspaces: 0,
      workspaces: [
        { id: 'w1', name: 'Acme Textiles' },
        { id: 'w2', name: 'Old Desk', archived: true },
      ],
    };
    const result = await run();
    expect(result.rows.map((row) => [row.programmeId, row.workspaceId, row.archived])).toEqual([
      ['p1', 'w1', true],
      ['p2', 'w1', false],
      ['p3', 'w1', false],
    ]);
    expect(result.workspaces).toEqual([
      { id: 'w1', name: 'Acme Textiles' },
      { id: 'w2', name: 'Old Desk', archived: true },
    ]);
  });
  it('keeps failed-read reporting: an unreadable programmes source is still reported as unread', async () => {
    read.own = async () => ({ registrations: [], nextAfter: null });
    read.list = { ...read.list, items: [], unreadable: ['programmes'] };
    const result = await run();
    expect(result.unread).toBe(true);
    expect(result.rows).toEqual([]);
  });
});
