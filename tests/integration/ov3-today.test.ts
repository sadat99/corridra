import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  buildTeamToday,
  type BuildInput,
  type MissionRead,
} from '../../packages/auth/src/team-today-items';
import {
  corridraKinds,
  moneyLines,
  pickTodayMoney,
  tradeKinds,
} from '../../apps/web/app/operator/today-money';
import { isPlainClick, todayViewHref } from '../../apps/web/app/operator/today-view-links';

// Operator v3, lane B1 (Today): the pure parts. OV3-09 the view pill addresses, OV3-11 the Business Overview money
// (one line per currency, no total, owner and admin only), OV3-14 Today half (no bulk assignment), OV3-10 (keep).
const tenant = '00000000-0000-4000-8000-0000000000a1';
const source = (path: string) => readFileSync(path, 'utf8');
const views = source('apps/web/app/operator/today-views.tsx');
const viewWords = views.replace(/\s+/g, ' ');

const dashboard = (patch: Record<string, unknown> = {}) => ({
  summary: { submitted: 3 },
  financeAvailable: true,
  corridraMoney: [
    { origin_market: 'China', kind: 'SERVICE_FEE', currency: 'USD', observed_minor: '120050' },
    { origin_market: 'Spain', kind: 'SERVICE_FEE', currency: 'USD', observed_minor: '30000' },
    { origin_market: 'China', kind: 'SERVICE_FEE', currency: 'EUR', observed_minor: '70000' },
    { origin_market: 'China', kind: 'CORRIDRA_INVOICE', currency: 'USD', observed_minor: '90000' },
    { origin_market: 'China', kind: 'DELIVERY_COST', currency: 'USD', observed_minor: '5000' },
    { origin_market: 'China', kind: 'CONTRACTOR_REWARD', currency: 'USD', observed_minor: '4' },
  ],
  customerTrade: [
    { kind: 'PROPOSAL', currency: 'USD', observed_minor: '500000', mission_denominator: 2 },
    { kind: 'CASH_RECEIPT', currency: 'USD', observed_minor: '250000', mission_denominator: 1 },
    {
      kind: 'CONTRACT',
      currency: 'BDT',
      observed_minor: '9007199254740993123',
      mission_denominator: 1,
    },
  ],
  ...patch,
});

describe('OV3-11 the money of the Business Overview comes from the dashboard read, per currency', () => {
  test('OV3-11 rows of one currency and kind are added, no currency is added to another, nothing is converted', () => {
    const money = pickTodayMoney(dashboard())!;
    expect(money.corridra).toEqual(
      expect.arrayContaining([
        { kind: 'SERVICE_FEE', currency: 'USD', minor: '150050' },
        { kind: 'SERVICE_FEE', currency: 'EUR', minor: '70000' },
        { kind: 'CORRIDRA_INVOICE', currency: 'USD', minor: '90000' },
      ]),
    );
    expect(money.corridra).toHaveLength(3);
    // Delivery cost and reward obligations are not drawn here.
    expect(JSON.stringify(money)).not.toMatch(/DELIVERY_COST|REWARD/);
    // An exact integer beyond the safe range stays exact.
    expect(money.customerTrade).toContainEqual({
      kind: 'CONTRACT',
      currency: 'BDT',
      minor: '9007199254740993123',
    });
    // No total key and no figure that is the sum of two currencies.
    expect(JSON.stringify(money)).not.toMatch(/total|converted|rate/i);
    const every = [...money.corridra, ...money.customerTrade].map((cell) => cell.minor);
    expect(every).not.toContain('220050');
  });

  test('OV3-11 only a role the read says may see finance gets any money; everyone else gets none', () => {
    expect(pickTodayMoney(dashboard({ financeAvailable: false }))).toBeNull();
    expect(pickTodayMoney(dashboard({ financeAvailable: undefined }))).toBeNull();
    expect(pickTodayMoney(null)).toBeNull();
  });

  test('OV3-11 a read with no money rows gives no block, and an unreadable amount is left out, never made zero', () => {
    expect(pickTodayMoney(dashboard({ corridraMoney: [], customerTrade: [] }))).toBeNull();
    const odd = pickTodayMoney(
      dashboard({
        corridraMoney: [
          { kind: 'SERVICE_FEE', currency: 'USD', observed_minor: null },
          { kind: 'SERVICE_FEE', currency: 'USD', observed_minor: '12.5' },
        ],
        customerTrade: [],
      }),
    );
    expect(odd).toBeNull();
  });

  test('OV3-11 one line per currency, sorted by code; only recorded kinds are figures, the rest are named, never 0', () => {
    const money = pickTodayMoney(dashboard())!;
    const lines = moneyLines(money.corridra, corridraKinds);
    expect(lines.map((line) => line.currency)).toEqual(['EUR', 'USD']);
    const usd = lines.find((line) => line.currency === 'USD')!;
    expect(usd.figures.map((figure) => [figure.label, figure.minor])).toEqual([
      ['Earned fee', '150050'],
      ['Invoiced fee', '90000'],
    ]);
    expect(usd.missing).toEqual(['Collected fee']);
    // One recorded kind for a currency: one figure, the other two named as not recorded.
    const eur = lines.find((line) => line.currency === 'EUR')!;
    expect(eur.figures.map((figure) => figure.label)).toEqual(['Earned fee']);
    expect(eur.missing).toEqual(['Invoiced fee', 'Collected fee']);
    const trade = moneyLines(money.customerTrade, tradeKinds);
    expect(trade.map((line) => line.currency)).toEqual(['BDT', 'USD']);
    expect(trade[1]!.figures.map((figure) => figure.label)).toEqual([
      'Proposals',
      'Reported receipts',
    ]);
    expect(trade[1]!.missing).toEqual(['Commitments', 'Recorded contracts', 'Invoiced']);
    // A customer's receipt is a report: the figure is never called confirmed cash or received.
    expect(JSON.stringify(trade)).not.toMatch(/Confirmed cash|Received/);
  });
});

describe('OV3-11 the compact money lines', () => {
  const all = [
    ...corridraKinds.map(([kind]) => ({ kind, currency: 'USD', observed_minor: '100' })),
  ];
  test('OV3-11 a currency with every kind recorded has every figure and nothing "not recorded"', () => {
    const money = pickTodayMoney(
      dashboard({
        corridraMoney: all,
        customerTrade: tradeKinds.map(([kind]) => ({ kind, currency: 'USD', observed_minor: '7' })),
      }),
    )!;
    const [fees] = moneyLines(money.corridra, corridraKinds);
    const [trade] = moneyLines(money.customerTrade, tradeKinds);
    expect(fees!.figures).toHaveLength(3);
    expect(fees!.missing).toEqual([]);
    expect(trade!.figures).toHaveLength(5);
    expect(trade!.missing).toEqual([]);
  });
  test('OV3-11 a kind recorded that nets to 0 after reversals is still an amount, not a missing kind', () => {
    const money = pickTodayMoney(
      dashboard({
        corridraMoney: [
          { kind: 'SERVICE_FEE', currency: 'USD', observed_minor: '500' },
          { kind: 'SERVICE_FEE', currency: 'USD', observed_minor: '-500' },
        ],
        customerTrade: [],
      }),
    )!;
    const [fees] = moneyLines(money.corridra, corridraKinds);
    expect(fees!.figures).toEqual([{ kind: 'SERVICE_FEE', label: 'Earned fee', minor: '0' }]);
    expect(fees!.missing).toEqual(['Invoiced fee', 'Collected fee']);
  });
});

describe('OV3-09 the view pills are real addresses', () => {
  const here = { pathname: '/operator', search: '?workspace=abc&view=my', hash: '#today' };
  test('OV3-09 every pill names its view, keeps the other words in the address and the # part', () => {
    expect(todayViewHref(here, 'team')).toBe('/operator?workspace=abc&view=team#today');
    expect(todayViewHref(here, 'my')).toBe('/operator?workspace=abc&view=my#today');
    expect(todayViewHref({ pathname: '/operator', search: '', hash: '' }, 'business')).toBe(
      '/operator?view=business',
    );
  });
  test('OV3-09 a plain click is taken over; a modified or middle click is left to the browser', () => {
    const click = {
      button: 0,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      defaultPrevented: false,
    };
    expect(isPlainClick(click)).toBe(true);
    for (const patch of [
      { metaKey: true },
      { ctrlKey: true },
      { shiftKey: true },
      { altKey: true },
      { button: 1 },
      { defaultPrevented: true },
    ])
      expect(isPlainClick({ ...click, ...patch })).toBe(false);
  });
  test('OV3-09 the pills are links in a navigation, not a radio group, and Back is a history entry', () => {
    const links = source('apps/web/app/operator/today-view-links.tsx');
    expect(links).toContain('<nav');
    expect(links).toContain("aria-current={item.view === current ? 'page' : undefined}");
    expect(views).not.toMatch(/SegmentedFilter<TodayView>/);
    expect(views).toContain('window.history.pushState');
    expect(views).not.toContain('replaceState');
  });
});

describe('OV3-14 Today has no bulk assignment', () => {
  test('OV3-14 the Today views do not import BulkAssign and have no Assign Missions words', () => {
    expect(views).not.toMatch(/BulkAssign/);
    expect(views).not.toMatch(/team-assignment/);
    expect(views).not.toMatch(/Assign Missions|ws2\.assign\.(open|title|lead)/);
  });
  test('OV3-14 the exceptions fold is a read-only list of links to the mission room', () => {
    const start = views.indexOf('function AssignmentExceptions');
    const fold = views.slice(start, views.indexOf('function withQuery'));
    expect(fold).toContain('href={missionHref(item.recordId, tenant)}');
    expect(fold).not.toMatch(/<button|<select|checkbox/);
  });
});

describe('OV3-10 (keep) flags are independent and unassigned is its own count', () => {
  const row = (id: string, patch: Record<string, unknown> = {}) => ({
    id,
    status: 'ACTIVE',
    version: 2,
    owner_id: 'o1',
    next_action: 'Call',
    due_at: '2026-12-05T10:00:00Z',
    brief: { company: id },
    ...patch,
  });
  const read = (missions: MissionRead['missions']) => ({
    ok: true as const,
    value: {
      missions,
      total: missions.length,
      owners: [{ user_id: 'o1', name: 'Ana' }],
      offset: 0,
    },
  });
  const flag = (missionId: string, eligibleOwner: boolean, intakePlaceholder: boolean) => ({
    missionId,
    eligibleOwner,
    intakePlaceholder,
    held: false,
    targetAt: null,
    targetBreached: null,
  });
  const input: BuildInput = {
    view: 'team',
    role: 'owner',
    tenant,
    now: new Date('2026-11-29T10:00:00Z'),
    missions: read([
      row('placeholder'),
      row('nobody', { owner_id: 'gone' }),
      row('late-placeholder', { due_at: '2026-11-01T10:00:00Z' }),
    ] as never),
    counts: null,
    meetings: null,
    operations: null,
    assignment: {
      ok: true,
      value: {
        counts: null,
        flags: [
          flag('placeholder', true, true),
          flag('nobody', false, false),
          flag('late-placeholder', true, true),
        ],
      },
    },
  };
  const items = Object.values(buildTeamToday(input).groups).flat();
  const flags = (id: string) => items.find((item) => item.recordId === id)?.flags;
  test('OV3-10 an intake-owner mission carries placeholder without unassigned, and the reverse; overdue is its own flag', () => {
    expect(flags('placeholder')).toMatchObject({
      placeholder: true,
      unassigned: false,
      overdue: false,
    });
    expect(flags('nobody')).toMatchObject({ placeholder: false, unassigned: true });
    expect(flags('late-placeholder')).toMatchObject({ placeholder: true, overdue: true });
  });
  test('OV3-10 the exceptions list counts a placeholder owner as unassigned', () => {
    expect(views).toContain('item.flags.unassigned || item.flags.placeholder === true');
  });
  test('OV3-10 the two sets are defined by different tests, so the page says they are counted apart and never adds them', () => {
    const queue = source('packages/missions/src/index.ts');
    expect(queue).toContain(
      'NOT EXISTS(SELECT FROM app.mission_owners(m.tenant_id) o WHERE o.user_id=m.owner_id)',
    );
    const sql = source('packages/db/operator-assignment-migrations/0001_operator_assignment.sql');
    expect(sql).toContain('m.owner_id IS NOT DISTINCT FROM');
    expect(viewWords).toContain('Unassigned work is counted apart from overdue work.');
    // The line is true for the numbers shown: the Unassigned tile is the server's no-current-owner count, and the
    // intake owner missions are the separate tile.
    expect(viewWords).toContain('Unassigned counts missions with no current owner.');
    expect(viewWords).toContain(
      'Missions on the intake owner are counted in Intake owner, never assigned.',
    );
    expect(viewWords).not.toContain('Missions on the intake owner are also unassigned.');
    // No expression on the page adds two counts.
    expect(views).not.toMatch(/\.n\s*\+|\+\s*\w+\.n\b/);
  });
});

// OV3-11, no API change (the owner pack says UI only): the money is read in the browser from the dashboard route the
// Operations page already uses, and only for an owner or admin. /api/team-today is exactly as it was.
describe('OV3-11 the Business Overview money is read from the existing dashboard route, for owner and admin only', () => {
  const route = source('apps/web/app/api/team-today/route.ts');
  test('OV3-11 the team-today route carries no money and imports nothing about it', () => {
    expect(route).not.toMatch(/money|today-money|pickTodayMoney/i);
  });
  test('OV3-11 the browser asks the existing operations-dashboard route, only from the owner and admin branch', () => {
    expect(viewWords).toContain('/api/workspace/operations-dashboard?tenant=');
    const at = viewWords.indexOf("answer.role === 'owner' || answer.role === 'admin'");
    expect(at).toBeGreaterThan(0);
    // The component that asks is mounted only inside that branch; no other place mounts it.
    expect(viewWords.match(/<BusinessMoney/g)).toHaveLength(1);
    expect(viewWords.indexOf('<BusinessMoney')).toBeGreaterThan(at);
    expect(viewWords.indexOf('Money figures are shown to owners and admins.')).toBeGreaterThan(
      viewWords.indexOf('<BusinessMoney'),
    );
    // The read must say finance is available, else the answer is "your role cannot see this", never an amount.
    expect(viewWords).toContain('body?.financeAvailable !== true');
  });
  test('OV3-11 the old note that sends money elsewhere is not drawn above the money block', () => {
    expect(views).not.toContain("w('ws2.today.business.note')");
    expect(viewWords).toContain('These counts come from the operations dashboard as recorded.');
  });
  test('OV3-11 a dashboard read with no money rows picks nothing, so the view says there are no records', () => {
    expect(pickTodayMoney(dashboard({ corridraMoney: [], customerTrade: [] }))).toBeNull();
    expect(viewWords).toContain('No money records yet. A missing record means unknown, not zero.');
  });
  test('OV3-11 the money grid does not depend on another page: money-figures.css is imported by the view', () => {
    expect(views).toContain("import './money-figures.css'");
  });
});

describe('OV3-14 the Today stylesheet does not reach the legacy Today', () => {
  test('OV3-14 the page grid rule is scoped to the desk Today (ux-today41), not every ux-today', () => {
    const css = source('apps/web/app/operator/today-views.css');
    expect(css).toContain('.ux-operator-home .ux-today41 {');
    expect(css).not.toMatch(/\.ux-operator-home \.ux-today \{/);
  });
});
