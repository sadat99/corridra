import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';
import { fixtureTenant, startTodayFixture } from './team-today-fixture';

// Operator v3, lane B1 (Today). The real overview is bundled from the source (as in lane2-today-views.spec.ts) and
// every read, including GET /api/team-today, is answered with sample rows. OV3-09 the view pills are links,
// OV3-11 the Business Overview money (one line per currency, owner and admin only), OV3-10 (keep) unassigned and
// overdue are counted apart, OV3-32 targets, axe and one primary action. OV3_SHOTS (optional) is a screenshot folder.
const shots = process.env.OV3_SHOTS ?? '.cache/ov3-today';
let fixture: Awaited<ReturnType<typeof startTodayFixture>>;
test.beforeAll(async () => {
  mkdirSync(shots, { recursive: true });
  fixture = await startTodayFixture();
});
test.afterAll(async () => {
  await fixture.close();
});

const ok = { state: 'ok' };
// The existing dashboard route (GET /api/workspace/operations-dashboard) as the Today view reads it for an owner or
// admin. Several rows of one currency and kind are added; the delivery cost row is not drawn.
const dashboard = (patch: Record<string, unknown> = {}) => ({
  financeAvailable: true,
  summary: { submitted: 12 },
  corridraMoney: [
    { kind: 'SERVICE_FEE', currency: 'USD', observed_minor: '120050' },
    { kind: 'SERVICE_FEE', currency: 'USD', observed_minor: '30000' },
    { kind: 'CORRIDRA_INVOICE', currency: 'USD', observed_minor: '90000' },
    { kind: 'SERVICE_FEE', currency: 'EUR', observed_minor: '70000' },
    { kind: 'DELIVERY_COST', currency: 'USD', observed_minor: '5000' },
  ],
  customerTrade: [
    { kind: 'PROPOSAL', currency: 'USD', observed_minor: '500000' },
    { kind: 'CASH_RECEIPT', currency: 'USD', observed_minor: '250000' },
    { kind: 'CONTRACT', currency: 'BDT', observed_minor: '1234567' },
  ],
  ...patch,
});
type Dash = (call: number) => { status?: number; json: unknown };
const dashAsked: string[] = [];
const answer = (view: string, patch: Record<string, unknown> = {}) => ({
  view,
  role: 'owner',
  scope: 'all',
  generatedAt: new Date().toISOString(),
  sources: { missions: ok, totals: ok, counts: ok, meetings: ok, operations: ok },
  groups: { needsAction: [], waiting: [], upcoming: [], review: [] },
  counts: {
    openMissions: { n: 9 },
    overdueMissions: { n: 3 },
    heldMissions: { n: 1 },
    unassignedMissions: { n: 2 },
    placeholderMissions: { n: 1 },
    meetingsNextSevenDays: { n: 0 },
    repliesToReview: { n: 2 },
    serviceRequestsToQuote: { n: 0 },
    acceptedQuotesNotStarted: { n: 1 },
  },
  capped: { meetings: false, followups: false },
  business: { submitted: 12, qualified: 4, accepted: 3, completed: 1, delayed: 2 },
  nextCursor: null,
  owners: [],
  ...patch,
});

async function open(
  page: Page,
  respond: (url: URL) => unknown,
  query = '/?v41=on&view=business',
  role = 'owner',
  dash: Dash = () => ({ json: dashboard() }),
) {
  const reads: string[] = [];
  dashAsked.length = 0;
  await page.route('**/api/**', (route) =>
    route.fulfill({ status: 404, json: { error: 'Not part of this fixture' } }),
  );
  await page.route('**/api/team-work/flags', (route) =>
    route.fulfill({ json: { missionsV2: true } }),
  );
  await page.route('**/api/workspace/workspace?*', (route) =>
    route.fulfill({
      json: {
        purpose: 'synthetic_validation',
        uploadsConfigured: false,
        scanMode: 'bypass',
        role,
        sources: [],
        claims: [],
        evidence: [],
        facts: [],
      },
    }),
  );
  await page.route('**/api/workspace/config?*', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/notifications?*', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/workspace/missions?*', (route) =>
    route.fulfill({ json: { missions: [], total: 0 } }),
  );
  await page.route('**/api/workspace/meetings?*', (route) =>
    route.fulfill({ json: { meetings: [], followups: [] } }),
  );
  await page.route('**/api/team-control/today?*', (route) =>
    route.fulfill({
      json: { acceptedQuotesNotStarted: 0, serviceRequestsToQuote: 0, repliesToReview: 0 },
    }),
  );
  await page.route('**/api/workspace/operations-dashboard?*', (route) => {
    dashAsked.push(route.request().url());
    const { status = 200, json } = dash(dashAsked.length);
    return route.fulfill({ status, json });
  });
  await page.route('**/api/team-today?*', (route) => {
    const url = new URL(route.request().url());
    reads.push(url.searchParams.get('view') ?? '');
    return route.fulfill({ json: respond(url) });
  });
  await page.goto(`${fixture.origin}${query}&role=${role}`);
  await expect(views(page)).toBeVisible();
  return reads;
}
const views = (page: Page) => page.getByRole('navigation', { name: 'Today views' });
const pill = (page: Page, name: string) => views(page).getByRole('link', { name });
const same = (url: URL) => answer(url.searchParams.get('view') ?? 'team');
const moneyBlock = (page: Page) => page.locator('.ux-today-money');

test.describe('OV3-09 the view pills are links', () => {
  test('OV3-09 three link pills with an address each and aria-current on the one in use; the other words in the address are kept', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, same, '/?v41=on&view=my', 'operator');
    await expect(views(page).getByRole('link')).toHaveCount(3);
    await expect(views(page).getByRole('radio')).toHaveCount(0);
    await expect(pill(page, 'Mine')).toHaveAttribute('aria-current', 'page');
    for (const [name, view] of [
      ['Mine', 'my'],
      ['Everyone', 'team'],
      ['Business Overview', 'business'],
    ] as const) {
      const href = (await pill(page, name).getAttribute('href'))!;
      const params = new URL(href, 'http://x.invalid').searchParams;
      expect(params.get('view'), name).toBe(view);
      expect(params.get('v41'), `${name} keeps the rest of the address`).toBe('on');
    }
    await expect(pill(page, 'Everyone')).not.toHaveAttribute('aria-current', /.*/);
  });

  test('OV3-09 a plain click switches without a page load, Back returns to the view before, a reload keeps the view', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const reads = await open(page, same, '/?v41=on&view=my', 'operator');
    let loads = 0;
    page.on('load', () => (loads += 1));
    await page.evaluate(() => ((window as unknown as { kept: number }).kept = 7));
    await pill(page, 'Everyone').click();
    await expect(pill(page, 'Everyone')).toHaveAttribute('aria-current', 'page');
    await expect(pill(page, 'Mine')).not.toHaveAttribute('aria-current', /.*/);
    await expect(page).toHaveURL(/[?&]view=team/);
    // Focus stays on the pressed pill, and a polite line says what is showing.
    await expect(pill(page, 'Everyone')).toBeFocused();
    await expect(
      page.getByRole('status').filter({ hasText: 'Showing Team Operations.' }),
    ).toHaveCount(1);
    await expect.poll(() => reads.includes('team')).toBe(true);
    await pill(page, 'Business Overview').click();
    await expect(page).toHaveURL(/[?&]view=business/);
    await page.goBack();
    await expect(pill(page, 'Everyone')).toHaveAttribute('aria-current', 'page');
    await expect(page).toHaveURL(/[?&]view=team/);
    await page.goBack();
    await expect(pill(page, 'Mine')).toHaveAttribute('aria-current', 'page');
    // Nothing reloaded: the marker set on the page is still there.
    expect(await page.evaluate(() => (window as unknown as { kept: number }).kept)).toBe(7);
    expect(loads).toBe(0);
    await pill(page, 'Business Overview').click();
    await page.reload();
    await expect(pill(page, 'Business Overview')).toHaveAttribute('aria-current', 'page');
    await expect(page).toHaveURL(/[?&]view=business/);
  });

  test('OV3-09 a modified click opens the address in a new tab and leaves this page on its view', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, same, '/?v41=on&view=my', 'operator');
    const opened = context.waitForEvent('page');
    await pill(page, 'Business Overview').click({ modifiers: ['Control'] });
    const tab = await opened;
    await expect(tab).toHaveURL(/[?&]view=business/);
    await expect(pill(page, 'Mine')).toHaveAttribute('aria-current', 'page');
    await expect(page).toHaveURL(/[?&]view=my/);
  });

  test('OV3-09 at 320 the pills scroll sideways inside their row with the view in use in sight, and the page does not', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await open(page, same, '/?v41=on&view=business');
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
    const box = await pill(page, 'Business Overview').boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual(320 + 1);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  });
});

test.describe('OV3-11 the Business Overview money', () => {
  const business =
    (patch: Record<string, unknown> = {}) =>
    () =>
      answer('business', patch);

  test('OV3-11 one line per currency, Corridra fees apart from customers trade, exact amounts, no total and no conversion', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, business());
    const block = moneyBlock(page);
    await expect(block.getByRole('heading', { name: 'Money, by currency' })).toBeVisible();
    const fees = block.getByRole('group', { name: 'Corridra fees' });
    const trade = block.getByRole('group', { name: "Customers' trade" });
    // One line per currency, sorted by code.
    await expect(fees.locator('dl')).toHaveCount(2);
    await expect(fees.locator('dl').nth(0)).toHaveAccessibleName('EUR amounts');
    await expect(fees.locator('dl').nth(1)).toHaveAccessibleName('USD amounts');
    const usd = fees.locator('dl[aria-label="USD amounts"]');
    await expect(usd.locator('div').filter({ hasText: 'Earned fee' })).toContainText('USD 1500.50');
    await expect(usd.locator('div').filter({ hasText: 'Invoiced fee' })).toContainText(
      'USD 900.00',
    );
    // Only recorded kinds are drawn as figures; the others are named in one quiet line, never drawn as zero.
    await expect(usd.locator('div')).toHaveCount(2);
    await expect(usd.locator('div').filter({ hasText: 'Collected fee' })).toHaveCount(0);
    await expect(fees.getByText('Not recorded: Collected fee.', { exact: true })).toBeVisible();
    // One recorded kind for a currency: one figure and one line naming the two that are not recorded.
    const eur = fees.locator('dl[aria-label="EUR amounts"]');
    await expect(eur.locator('div')).toHaveCount(1);
    await expect(eur).toContainText('EUR 700.00');
    await expect(
      fees.getByText('Not recorded: Invoiced fee, Collected fee.', { exact: true }),
    ).toBeVisible();
    await expect(block.getByText('Not recorded', { exact: false })).toHaveCount(4);
    await expect(trade.locator('dl')).toHaveCount(2);
    await expect(trade.locator('dl[aria-label="BDT amounts"] div')).toHaveCount(1);
    await expect(
      trade.locator('dl[aria-label="USD amounts"] div').filter({ hasText: 'Reported receipts' }),
    ).toContainText('USD 2500.00');
    await expect(
      trade.locator('dl[aria-label="BDT amounts"] div').filter({ hasText: 'Recorded contracts' }),
    ).toContainText('BDT 12345.67');
    // The two groups never share a figure label.
    await expect(fees.getByText('Reported receipts')).toHaveCount(0);
    await expect(trade.getByText('Earned fee')).toHaveCount(0);
    await expect(block).toContainText('No total across currencies is shown.');
    await expect(block).toContainText(
      'Reported receipts are not confirmed cash. Confirmed cash is in Money.',
    );
    // Words that would claim more than the record says are absent.
    await expect(block).not.toContainText(/Received|Total:|converted/i);
    // The delivery cost row of the dashboard is not drawn, and nothing says money lives elsewhere above the block.
    await expect(block).not.toContainText('50.00');
    await expect(page.getByText('Money stays in Money')).toHaveCount(0);
    expect(dashAsked).toHaveLength(1);
    // The block follows the count tiles and the note, and comes before Decisions.
    const [tiles, note, blockBox, decisions] = await Promise.all([
      page.getByRole('list', { name: 'Business Overview' }).boundingBox(),
      page.getByText('These counts come from the operations dashboard as recorded.').boundingBox(),
      block.boundingBox(),
      page.getByRole('list', { name: 'Decisions' }).boundingBox(),
    ]);
    expect(tiles!.y).toBeLessThan(note!.y);
    expect(note!.y).toBeLessThan(blockBox!.y);
    expect(blockBox!.y).toBeLessThan(decisions!.y);
    await page.screenshot({ path: `${shots}/business-money-1440.png`, fullPage: true });
  });

  test('OV3-11 an admin sees the block; an operator, a reviewer and a viewer see only the one line, never an amount', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, business({ role: 'admin' }), '/?v41=on&view=business', 'admin');
    await expect(moneyBlock(page)).toBeVisible();
    expect(dashAsked).toHaveLength(1);
    for (const role of ['operator', 'reviewer', 'viewer']) {
      await page.unrouteAll();
      await open(page, business({ role }), '/?v41=on&view=business', role);
      // Nothing money-like is asked for, or drawn, for any role but owner and admin.
      expect(dashAsked, `${role} never asks for the dashboard money`).toHaveLength(0);
      await expect(page.getByText('Money figures are shown to owners and admins.')).toBeVisible();
      await expect(moneyBlock(page)).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Money, by currency' })).toHaveCount(0);
      await expect(page.locator('.ux-today')).not.toContainText(/\b(USD|EUR|BDT)\b/);
    }
    // The other two views never carry the line.
    await page.unrouteAll();
    await open(page, same, '/?v41=on&view=team', 'operator');
    await expect(page.getByText('Money figures are shown to owners and admins.')).toHaveCount(0);
  });

  test('OV3-11 when the dashboard read carries no money rows an owner is told there are no records, never a zero, and the counts remain', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, business(), '/?v41=on&view=business', 'owner', () => ({
      json: dashboard({ corridraMoney: [], customerTrade: [] }),
    }));
    await expect(page.getByRole('list', { name: 'Business Overview' })).toContainText(
      '12Submitted',
    );
    await expect(moneyBlock(page)).toContainText(
      'No money records yet. A missing record means unknown, not zero.',
    );
    await expect(moneyBlock(page).locator('dl')).toHaveCount(0);
    await expect(moneyBlock(page)).not.toContainText(/\b0\b/);
    await expect(page.getByText('Money figures are shown to owners and admins.')).toHaveCount(0);
    await expect(page.getByRole('list', { name: 'Decisions' })).toBeVisible();
  });

  test('OV3-11 a group with no records says a missing record means unknown, not zero', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, business(), '/?v41=on&view=business', 'owner', () => ({
      json: dashboard({ customerTrade: [] }),
    }));
    await expect(moneyBlock(page)).toContainText(
      'No customer trade records yet. A missing record means unknown, not zero.',
    );
    await page.unrouteAll();
    await open(page, business(), '/?v41=on&view=business', 'owner', () => ({
      json: dashboard({ corridraMoney: [] }),
    }));
    await expect(moneyBlock(page)).toContainText(
      'No Corridra fee records yet. A missing record means unknown, not zero.',
    );
  });

  test('OV3-11 a currency with every kind recorded draws every figure and no "Not recorded" line', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const kinds = (list: string[], minor: string) =>
      list.map((kind) => ({ kind, currency: 'USD', observed_minor: minor }));
    await open(page, business(), '/?v41=on&view=business', 'owner', () => ({
      json: dashboard({
        corridraMoney: kinds(['SERVICE_FEE', 'CORRIDRA_INVOICE', 'CORRIDRA_RECEIPT'], '100'),
        customerTrade: kinds(
          ['PROPOSAL', 'COMMITMENT', 'CONTRACT', 'INVOICE', 'CASH_RECEIPT'],
          '700',
        ),
      }),
    }));
    await expect(moneyBlock(page).locator('dl')).toHaveCount(2);
    await expect(
      moneyBlock(page).locator('dl[aria-label="USD amounts"]').nth(0).locator('div'),
    ).toHaveCount(3);
    await expect(
      moneyBlock(page).locator('dl[aria-label="USD amounts"]').nth(1).locator('div'),
    ).toHaveCount(5);
    await expect(moneyBlock(page).getByText('Not recorded')).toHaveCount(0);
  });

  test('OV3-11 the Business Overview with two currencies stays within the page-length record (desktop 2.5, phone 4 screens)', async ({
    page,
  }) => {
    const lengths: Record<string, number> = {};
    for (const [width, height] of [
      [1440, 900],
      [320, 700],
      [390, 844],
    ] as const) {
      await page.setViewportSize({ width, height });
      await open(page, business());
      await expect(moneyBlock(page).getByRole('group', { name: 'Corridra fees' })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      lengths[`${width}x${height}`] =
        Math.round(
          (await page.evaluate(
            () =>
              (document.querySelector('footer')!.getBoundingClientRect().bottom + window.scrollY) /
              window.innerHeight,
          )) * 100,
        ) / 100;
      await page.unrouteAll();
    }
    console.log(`Business Overview page length in screens: ${JSON.stringify(lengths)}`);
    expect(lengths['1440x900']).toBeLessThanOrEqual(2.5);
    expect(lengths['320x700']).toBeLessThanOrEqual(4);
    expect(lengths['390x844']).toBeLessThanOrEqual(4);
  });

  test('OV3-11 a dashboard read that is refused or fails says why with the existing words, never a zero; Try Again reads it again', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, business(), '/?v41=on&view=business', 'owner', () => ({
      status: 403,
      json: { error: 'Operations access denied' },
    }));
    const note = page.locator('.ux-today-view');
    await expect(note).toContainText('Not available');
    await expect(note).toContainText('Your role cannot see this.');
    await expect(moneyBlock(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Try Again' })).toHaveCount(0);
    await page.unrouteAll();
    await open(page, business(), '/?v41=on&view=business', 'owner', (call) =>
      call === 1 ? { status: 503, json: { error: 'Sample' } } : { json: dashboard() },
    );
    await expect(note).toContainText('It could not be read just now.');
    await expect(moneyBlock(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Try Again' }).click();
    await expect(moneyBlock(page).getByRole('group', { name: 'Corridra fees' })).toBeVisible();
    expect(dashAsked).toHaveLength(2);
    // A read that does not say finance is available is the role's refusal, never an amount.
    await page.unrouteAll();
    await open(page, business(), '/?v41=on&view=business', 'owner', () => ({
      json: dashboard({ financeAvailable: false }),
    }));
    await expect(note).toContainText('Your role cannot see this.');
    await expect(moneyBlock(page)).toHaveCount(0);
  });
});

test('OV3-10 (keep) Unassigned, Overdue and the intake owner are three separate counts, never added, and the page says so', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const counts = {
    openMissions: { n: 20 },
    overdueMissions: { n: 4 },
    heldMissions: { n: 1 },
    unassignedMissions: { n: 5 },
    placeholderMissions: { n: 3 },
    meetingsNextSevenDays: { n: 0 },
  };
  await open(page, () => answer('team', { counts }), '/?v41=on&sections=on&view=team');
  // The counts sit in the closed fold "Team counts and lists" (ADR-099).
  await page.getByRole('button', { name: 'Show Team counts and lists' }).click();
  const tiles = page.getByRole('list', { name: 'Team counts' });
  const tile = (name: string) => tiles.getByRole('listitem').filter({ hasText: name });
  await expect(tile('Unassigned')).toContainText('5');
  await expect(tile('Overdue')).toContainText('4');
  await expect(tile('Intake owner, never assigned')).toContainText('3');
  await expect(tiles.getByText('No eligible owner')).toHaveCount(0);
  // No tile holds a sum of two of them.
  for (const sum of ['7', '8', '9', '12'])
    await expect(tiles.locator('strong', { hasText: new RegExp(`^${sum}$`) })).toHaveCount(0);
  // The one line is true for the numbers shown: 5 is missions with no current owner, 3 the intake owner missions.
  const line = page.locator('.ux-today-note');
  await expect(line).toContainText('Unassigned work is counted apart from overdue work.');
  await expect(line).toContainText('Unassigned counts missions with no current owner.');
  await expect(line).toContainText(
    'Missions on the intake owner are counted in Intake owner, never assigned.',
  );
  await expect(page.getByText('Missions on the intake owner are also unassigned.')).toHaveCount(0);
  // The addresses the tiles open on the Missions page are unchanged (cross-lane contract with the list).
  await expect(tile('Overdue').getByRole('link')).toHaveAttribute(
    'href',
    /\/missions\?.*show=overdue/,
  );
  await expect(tile('Unassigned').getByRole('link')).toHaveAttribute(
    'href',
    /\/missions\?.*scope=unassigned/,
  );
  await expect(tile('Held').getByRole('link')).toHaveAttribute(
    'href',
    /\/missions\?.*stage=ON_HOLD/,
  );
  expect(fixtureTenant).toBeTruthy();
});

test('OV3-32 every Today view at 390 and 1440: targets of 44 px, no sideways scroll, axe clean, no primary action added', async ({
  page,
}) => {
  test.setTimeout(120000);
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page, (url) => answer(url.searchParams.get('view') ?? 'team'), '/?v41=on&view=my');
    for (const name of ['Mine', 'Everyone', 'Business Overview']) {
      await pill(page, name).click();
      if (name === 'Mine') await page.getByRole('button', { name: 'Show Assigned Work' }).click();
      if (name === 'Everyone') {
        await page.getByRole('button', { name: 'Show Team counts and lists' }).click();
        await page.getByRole('button', { name: 'Show Assignment exceptions' }).click();
      }
      await expect(page.locator('.ux-today-view')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
        `sideways at ${width} ${name}`,
      ).toBeLessThanOrEqual(0);
      const small = await page.evaluate(() =>
        Array.from(document.querySelectorAll('.ux-today :is(a[href], button, select)'))
          .filter((e) => (e as HTMLElement).offsetParent !== null)
          .filter(
            (e) =>
              !e.closest('.ux-rows') &&
              e.getBoundingClientRect().height < 44 &&
              !e.classList.contains('text-link'),
          )
          .map((e) => (e.textContent ?? '').trim().slice(0, 30)),
      );
      expect(small, `${name} small targets at ${width}`).toEqual([]);
      expect(
        await page.locator('.ux-today-view :is(a.primary-link, button:not(.text-link))').count(),
        `${name} adds no primary action`,
      ).toBe(0);
      const violations = (
        await new AxeBuilder({ page })
          .include('.ux-today')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`);
      expect(violations, `axe ${name} at ${width}`).toEqual([]);
      if (name === 'Business Overview')
        await page.screenshot({ path: `${shots}/business-${width}.png`, fullPage: true });
    }
    await page.unrouteAll();
  }
});
