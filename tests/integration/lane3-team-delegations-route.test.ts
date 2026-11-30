import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { DomainError, stepUpRequired } from '../../packages/domain/src/index';
import {
  delegationViews,
  filterIndependent,
  managedProgrammeDetail,
  statedDatesPhase,
} from '../../packages/domain/src/staff-delegations';

// Option D lane 3, PR 2 (ADR-095 section 1): the Delegations route and its projections. The desk's own authority is
// proved against real roles in lane3-staff-programme-desk.test.ts; here the route is checked at the door (session,
// methods, inputs, switches, headers) and the Corridra-managed projection is checked to drop every body and amount.
const tenant = '11111111-1111-4111-8111-111111111111';
const programme = '22222222-2222-4222-8222-222222222222';
const mission = '33333333-3333-4333-8333-333333333333';
const secrets = [
  'Synthetic answer text from the supplier',
  'Synthetic request question',
  'Synthetic Company Name Ltd',
  'Synthetic owner name',
  'Synthetic report copy body',
  '125000',
  'USD',
];
// The delivery read as DeliveryService.workspace returns it, with every body it carries.
const workspaceRead = {
  role: 'operator',
  programmes: [
    {
      id: programme,
      name: 'Synthetic buying trip',
      reporting_purpose: 'Synthetic reporting purpose for the trip',
      created_at: new Date('2026-11-01T09:00:00Z'),
    },
  ],
  programmeTotal: 1,
  participants: [
    { id: 'p1', reference: 'P-001', mission_id: mission, company: secrets[2], status: 'MEETINGS' },
  ],
  publications: [
    {
      id: '44444444-4444-4444-8444-444444444444',
      mission_id: mission,
      copy: { body: secrets[4], amount: { value: secrets[5], currency: secrets[6] } },
      created_at: new Date('2026-11-05T09:00:00Z'),
      revoked: false,
    },
  ],
  links: [
    {
      id: '55555555-5555-4555-8555-555555555555',
      audience: 'INSTITUTION_REPORT',
      reporting_purpose: 'Synthetic link purpose text',
      expires_at: new Date('2026-12-01T09:00:00Z'),
      allow_export: true,
      publication_ids: ['44444444-4444-4444-8444-444444444444'],
      revoked: false,
    },
  ],
  requests: [{ id: 'r1', question: secrets[1], response: secrets[0], status: 'RESPONDED' }],
  owners: [{ id: 'o1', name: secrets[3] }],
};

const desk = {
  list: vi.fn(),
  detail: vi.fn(),
};
const delivery = { workspace: vi.fn() };
vi.mock('../../apps/web/lib/foundations', () => ({
  foundations: () => ({
    ready: Promise.resolve(),
    config: { APP_ORIGIN: 'https://corridra.example.invalid' },
    provider: {
      getSession: async (headers: Headers) => {
        const token = headers.get('x-test-token');
        return token ? { token } : null;
      },
    },
    delivery,
    staffProgrammeDesk: desk,
  }),
}));

const route = await import('../../apps/web/app/api/team-delegations/[action]/route');
const ask = (action: string, params: Record<string, string>, token: string | null = 'owner') =>
  route.GET(
    new Request(
      `https://corridra.example.invalid/api/team-delegations/${action}?${new URLSearchParams(params)}`,
      { headers: token ? { 'x-test-token': token } : {} },
    ),
    { params: Promise.resolve({ action }) },
  );
const privateHeaders = (response: Response) => {
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(response.headers.get('Referrer-Policy')).toBe('no-referrer');
};

beforeEach(() => {
  vi.stubEnv('CORRIDRA_DELIVERY_ENABLED', 'true');
  delivery.workspace.mockReset().mockResolvedValue(workspaceRead);
  desk.list.mockReset().mockResolvedValue({ programmes: [], total: 0, nextAfter: null });
  desk.detail.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe('the Corridra-managed projection', () => {
  test('the detail carries participant reference, mission id and status only; no request text, answer, owner list or amount', async () => {
    const response = await ask('programme', { tenant, kind: 'corridra', id: programme });
    expect(response.status).toBe(200);
    privateHeaders(response);
    const body = await response.json();
    expect(body).toEqual({
      kind: 'corridra',
      programme: {
        id: programme,
        name: 'Synthetic buying trip',
        reportingPurpose: 'Synthetic reporting purpose for the trip',
        createdAt: '2026-11-01T09:00:00.000Z',
      },
      participants: [{ reference: 'P-001', missionId: mission, missionStatus: 'MEETINGS' }],
      publications: [
        {
          id: '44444444-4444-4444-8444-444444444444',
          missionId: mission,
          createdAt: '2026-11-05T09:00:00.000Z',
          revoked: false,
        },
      ],
      links: [
        {
          id: '55555555-5555-4555-8555-555555555555',
          audience: 'INSTITUTION_REPORT',
          expiresAt: '2026-12-01T09:00:00.000Z',
          revoked: false,
        },
      ],
      capped: false,
    });
    const text = JSON.stringify(body);
    for (const secret of [...secrets, 'Synthetic link purpose text', 'requests', 'owners'])
      expect(text).not.toContain(secret);
    expect(delivery.workspace).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: tenant, token: 'owner' }),
      programme,
      0,
    );
  });

  test('the overview lists metadata only, with the total and the role the read answered', async () => {
    const response = await ask('overview', { tenant, view: 'corridra', offset: '100' });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({
      view: 'corridra',
      role: 'operator',
      programmes: [
        {
          id: programme,
          name: 'Synthetic buying trip',
          reportingPurpose: 'Synthetic reporting purpose for the trip',
          createdAt: '2026-11-01T09:00:00.000Z',
        },
      ],
      programmeTotal: 1,
    });
    for (const secret of secrets) expect(JSON.stringify(body)).not.toContain(secret);
    expect(delivery.workspace.mock.calls[0]![1]).toBeUndefined();
    expect(delivery.workspace.mock.calls[0]![2]).toBe(100);
  });

  test('a programme that is not on the page of the read is 404 and names nothing', async () => {
    const response = await ask('programme', {
      tenant,
      kind: 'corridra',
      id: '66666666-6666-4666-8666-666666666666',
    });
    expect(response.status).toBe(404);
    privateHeaders(response);
    expect(await response.text()).not.toContain('Synthetic');
  });

  test('a list at the read limit says it may not show everything', () => {
    const many = Array.from({ length: 1000 }, (_, n) => ({
      reference: `P-${n}`,
      mission_id: mission,
      status: 'ACTIVE',
    }));
    expect(
      managedProgrammeDetail({ ...workspaceRead, participants: many }, programme)!.capped,
    ).toBe(true);
  });
});

describe('the route at the door', () => {
  test('POST, PUT, PATCH and DELETE are 405 with Allow GET and private headers', async () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE'] as const) {
      const response = route[method]();
      expect(response.status).toBe(405);
      expect(response.headers.get('Allow')).toBe('GET');
      privateHeaders(response);
    }
  });

  test('no session is 401 before any input is read, for every action', async () => {
    for (const action of ['overview', 'programme', 'unknown']) {
      const response = await ask(action, { tenant, view: 'corridra' }, null);
      expect(response.status).toBe(401);
      privateHeaders(response);
    }
    expect(delivery.workspace).not.toHaveBeenCalled();
    expect(desk.list).not.toHaveBeenCalled();
  });

  test('an unknown action, view, kind or extra input is 400 and reads nothing', async () => {
    const cases: [string, Record<string, string>][] = [
      ['export', { tenant, view: 'corridra' }],
      ['overview', { tenant, view: 'everything' }],
      ['overview', { tenant }],
      ['overview', { tenant: 'not-a-workspace', view: 'corridra' }],
      ['overview', { tenant, view: 'corridra', scope: 'all' }],
      ['overview', { tenant, view: 'independent', after: 'x' }],
      ['programme', { tenant, kind: 'customer', id: programme }],
      ['programme', { tenant, kind: 'independent', id: 'x' }],
      ['programme', { tenant, kind: 'corridra', id: programme, offset: '-1' }],
    ];
    for (const [action, params] of cases) {
      const response = await ask(action, params);
      expect(response.status, `${action} ${JSON.stringify(params)}`).toBe(400);
      privateHeaders(response);
    }
    expect(delivery.workspace).not.toHaveBeenCalled();
    expect(desk.list).not.toHaveBeenCalled();
    expect(desk.detail).not.toHaveBeenCalled();
  });

  test('delivery off is 503 for the Corridra-managed reads only; the independent read does not need it', async () => {
    vi.stubEnv('CORRIDRA_DELIVERY_ENABLED', 'false');
    for (const [action, params] of [
      ['overview', { tenant, view: 'corridra' }],
      ['programme', { tenant, kind: 'corridra', id: programme }],
    ] as const) {
      const response = await ask(action, params);
      expect(response.status).toBe(503);
      privateHeaders(response);
    }
    expect(delivery.workspace).not.toHaveBeenCalled();
    expect((await ask('overview', { tenant, view: 'independent' })).status).toBe(200);
  });

  test('a refusal of the desk is passed on with no body: 403, the step up with its code, and not installed with its code', async () => {
    desk.list.mockRejectedValueOnce(
      new DomainError('You cannot read independent programmes from this account.', 403),
    );
    const refused = await ask('overview', { tenant, view: 'independent' }, 'operator');
    expect(refused.status).toBe(403);
    privateHeaders(refused);
    expect(Object.keys(await refused.json())).toEqual(['error']);
    desk.detail.mockRejectedValueOnce(stepUpRequired());
    const stale = await ask('programme', { tenant, kind: 'independent', id: programme });
    expect(stale.status).toBe(401);
    expect((await stale.json()).code).toBe('STEP_UP_REQUIRED');
    desk.list.mockRejectedValueOnce(
      new DomainError(
        'Independent programmes are unavailable until the desk module is installed.',
        503,
        'unavailable',
      ),
    );
    const missing = await ask('overview', { tenant, view: 'independent' });
    expect(missing.status).toBe(503);
    expect(await missing.json()).toEqual({
      error: 'Independent programmes are unavailable until the desk module is installed.',
      code: 'unavailable',
    });
  });

  test('a database refusal is 403 and an unexpected failure is 500 with no internals', async () => {
    delivery.workspace.mockRejectedValueOnce(
      Object.assign(new Error('permission denied for table delivery_request'), { code: '42501' }),
    );
    const refused = await ask('overview', { tenant, view: 'corridra' }, 'customer');
    expect(refused.status).toBe(403);
    expect(await refused.text()).not.toContain('delivery_request');
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    desk.detail.mockRejectedValueOnce(new Error('SELECT secret FROM customer_private.x failed'));
    const broken = await ask('programme', { tenant, kind: 'independent', id: programme });
    expect(broken.status).toBe(500);
    expect(await broken.text()).not.toContain('customer_private');
    expect(logged).toHaveBeenCalledTimes(1);
    expect(String(logged.mock.calls[0]![0])).toContain('team_delegations_read_failed');
    logged.mockRestore();
  });

  test('the independent overview passes the cursor and nothing else', async () => {
    const after = '77777777-7777-4777-8777-777777777777';
    await ask('overview', { tenant, view: 'independent', after });
    expect(desk.list).toHaveBeenCalledWith(expect.objectContaining({ tenantId: tenant }), {
      after,
    });
  });
});

describe('who sees which view', () => {
  test('owner and admin see all three views; operator, reviewer and viewer see Corridra-managed only; anyone else none', () => {
    expect(delegationViews('owner')).toEqual(['corridra', 'independent', 'applications']);
    expect(delegationViews('admin')).toEqual(['corridra', 'independent', 'applications']);
    for (const role of ['operator', 'reviewer', 'viewer'])
      expect(delegationViews(role)).toEqual(['corridra']);
    for (const role of ['contributor', 'customer', 'Owner', '', null, undefined])
      expect(delegationViews(role)).toEqual([]);
  });
});

describe('independent filters use only stored states and the dates the organiser stated', () => {
  const rows = [
    { pageState: 'OPEN', archived: false, startsOn: '2027-04-12', endsOn: '2027-04-18' },
    { pageState: 'CLOSED', archived: true, startsOn: '2026-01-01', endsOn: '2026-01-05' },
    { pageState: 'WITHDRAWN' },
  ];
  test('by stated dates: before the start, between the two days, after the end, and none without dates', () => {
    expect(statedDatesPhase('2027-04-12', '2027-04-18', '2027-04-11')).toBe('upcoming');
    expect(statedDatesPhase('2027-04-12', '2027-04-18', '2027-04-12')).toBe('running');
    expect(statedDatesPhase('2027-04-12', '2027-04-18', '2027-04-18')).toBe('running');
    expect(statedDatesPhase('2027-04-12', '2027-04-18', '2027-04-19')).toBe('finished');
    expect(statedDatesPhase(undefined, undefined, '2027-04-12')).toBeNull();
  });
  test('each filter narrows, and a programme whose archived state is unknown matches neither choice', () => {
    const today = '2026-11-29';
    expect(filterIndependent(rows, {}, today)).toHaveLength(3);
    expect(filterIndependent(rows, { pageState: 'OPEN' }, today)).toEqual([rows[0]]);
    expect(filterIndependent(rows, { archived: true }, today)).toEqual([rows[1]]);
    expect(filterIndependent(rows, { archived: false }, today)).toEqual([rows[0]]);
    expect(filterIndependent(rows, { dates: 'upcoming' }, today)).toEqual([rows[0]]);
    expect(filterIndependent(rows, { dates: 'finished' }, today)).toEqual([rows[1]]);
    expect(filterIndependent(rows, { dates: 'running' }, today)).toEqual([]);
  });
});
