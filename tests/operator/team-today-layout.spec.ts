import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';
import { fixtureTenant, startTodayFixture } from './team-today-fixture';

// Team Today redesign, Phase 1 (owner, 6 Nov 2026: "today page redesign"). The real overview (the team header,
// the team left bar, the workspace toolbar, Today with "Needs you now", "This week" and the Start card, and the
// quiet footer) is bundled from the source with the real stylesheets and the team shell switch on, and every
// read is answered by the same synthetic rows the operator Today test uses. Layout budget
// (docs/revamp/specs/layout-budget.md section 2): at most 1.0 screen at 1440 x 900 and 2.0 at 390 x 844, no
// sideways scroll at 320, 390, 768 and 1440, 44 px targets and axe clean.
const tenant = fixtureTenant;
// Screenshots go to the ignored cache, so a run never rewrites tracked evidence (KI-15).
const shots = '.cache/team-today';
let fixture: Awaited<ReturnType<typeof startTodayFixture>>;
let origin = '';

test.beforeAll(async () => {
  fixture = await startTodayFixture();
  origin = fixture.origin;
});
test.afterAll(async () => {
  await fixture.close();
});

type Row = { id: string; status: string; company: string; dueAt: string; market?: string };
const mission = ({ id, status, company, dueAt, market = 'China' }: Row) => ({
  id,
  status,
  due_at: dueAt,
  brief: { company, objective: 'Source suppliers', market },
});
const daysAgo = (days: number) => new Date(Date.now() - days * 86400000).toISOString();
const inDays = (days: number) => new Date(Date.now() + days * 86400000).toISOString();
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** The rows of the operator Today test (tests/operator/zz-today.spec.ts): one new request, two late missions. */
const operatorRows = {
  fresh: [{ id: id(1), status: 'DRAFT', company: 'Invented Towels Ltd', dueAt: daysAgo(17) }],
  overdue: [
    { id: id(2), status: 'OUTREACH', company: 'Invented Machinery Co', dueAt: daysAgo(36) },
    { id: id(3), status: 'FOLLOW_UP', company: 'Invented Foods Co', dueAt: daysAgo(35) },
  ],
  totals: { fresh: 1, overdue: 2, open: 7 },
};
const meetings = {
  meetings: [
    {
      id: id(44),
      title: 'Invented buyer introduction',
      status: 'SCHEDULED',
      starts_at: inDays(2),
      due_at: inDays(2),
      location: 'Invented meeting room',
    },
    {
      id: id(55),
      title: 'Invented factory visit',
      status: 'RESCHEDULE_REQUIRED',
      starts_at: null,
      due_at: inDays(2),
      location: null,
    },
  ],
  followups: [
    { id: id(66), status: 'OPEN', due_at: daysAgo(7), next_action: 'Send invented samples' },
    { id: id(77), status: 'COMPLETED', due_at: daysAgo(7), next_action: 'Completed invented task' },
  ],
};

type Scenario = {
  fresh: Row[];
  overdue: Row[];
  totals: { fresh: number; overdue: number; open: number };
  meetings?: typeof meetings | { status: number };
  team?: {
    acceptedQuotesNotStarted: number;
    serviceRequestsToQuote: number;
    repliesToReview: number;
    unavailable?: string[];
  };
  teamStatus?: number;
  missionsStatus?: number;
  /** Answers of the two existing queue routes; missing means the fixture refuses them as it refuses any other read. */
  problemReports?: unknown;
  erasure?: { status?: number; items?: unknown[]; nextAfter?: number | null };
  /** Every queue read the page made, so a test can prove a role made none. */
  queueReads?: string[];
};

async function open(page: Page, scenario: Scenario, query = '') {
  // Any other read (the hidden panels with the switch off) gets a plain refusal, never the fixture page.
  await page.route('**/api/**', (route) =>
    route.fulfill({ status: 404, json: { error: 'Not part of this fixture' } }),
  );
  // The mission pages switch, read as the Missions panel reads it; `missions=off` turns it off.
  await page.route('**/api/team-work/flags', (route) =>
    route.fulfill({ json: { missionsV2: !query.includes('missions=off') } }),
  );
  await page.route('**/api/workspace/workspace?*', (route) =>
    route.fulfill({
      json: {
        purpose: 'synthetic_validation',
        uploadsConfigured: false,
        scanMode: 'bypass',
        role: query.includes('role=operator') ? 'operator' : 'owner',
        sources: [],
        claims: [],
        evidence: [],
        facts: [],
      },
    }),
  );
  await page.route('**/api/workspace/config?*', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/notifications?*', (route) =>
    route.fulfill({
      json: [1, 2, 3].map((n) => ({
        id: id(900 + n),
        type: 'REQUEST_RECEIVED',
        payload: { title: 'Invented request' },
        readAt: null,
        createdAt: daysAgo(n),
      })),
    }),
  );
  // Only Today's own reads; the mission and meeting panels behind the switch get the plain refusal above.
  await page.route('**/api/workspace/missions?*view=today*', (route) => {
    if (scenario.missionsStatus)
      return route.fulfill({ status: scenario.missionsStatus, json: { error: 'Synthetic' } });
    const url = new URL(route.request().url());
    const draft = url.searchParams.get('stage') === 'DRAFT';
    const overdue = url.searchParams.get('filter') === 'overdue';
    const rows = draft ? scenario.fresh : overdue ? scenario.overdue : [];
    const total = draft
      ? scenario.totals.fresh
      : overdue
        ? scenario.totals.overdue
        : scenario.totals.open;
    return route.fulfill({ json: { missions: rows.map(mission), total } });
  });
  await page.route('**/api/workspace/meetings?*view=today*', (route) => {
    const answer = scenario.meetings ?? meetings;
    return 'status' in answer
      ? route.fulfill({ status: answer.status, json: { error: 'Synthetic' } })
      : route.fulfill({ json: answer });
  });
  await page.route('**/api/team-control/today?*', (route) =>
    scenario.teamStatus
      ? route.fulfill({ status: scenario.teamStatus, json: { error: 'Synthetic' } })
      : route.fulfill({
          json: scenario.team ?? {
            acceptedQuotesNotStarted: 0,
            serviceRequestsToQuote: 0,
            repliesToReview: 0,
          },
        }),
  );
  await page.route('**/api/workspace/problem-reports?*', (route) => {
    scenario.queueReads?.push(route.request().url());
    return scenario.problemReports
      ? route.fulfill({ json: scenario.problemReports })
      : route.fulfill({ status: 503, json: { error: 'Synthetic' } });
  });
  await page.route('**/api/workspace/customer-erasure-queue?*', (route) => {
    scenario.queueReads?.push(route.request().url());
    const status = new URL(route.request().url()).searchParams.get('status');
    const answer = scenario.erasure;
    if (!answer || answer.status)
      return route.fulfill({ status: answer?.status ?? 503, json: { error: 'Synthetic' } });
    const items = (answer.items ?? []).filter((i) => (i as { status: string }).status === status);
    return route.fulfill({ json: { items, nextAfter: answer.nextAfter ?? null } });
  });
  await page.goto(origin + query);
  await expect(page.getByRole('heading', { name: 'Start with a mission.' })).toBeVisible();
}
const today = (page: Page) => page.getByRole('region', { name: 'Today', exact: true });
const needs = (page: Page) => page.getByRole('region', { name: 'Needs you now' });
const loaded = async (page: Page) =>
  expect(today(page).getByRole('list', { name: 'Counts' })).toBeVisible();

/**
 * Every visible link, button, summary, select and segment of the team header and the page is at least 44 px
 * tall. The left bar has its own guard (tests/ux/left-nav.spec.ts) and the quiet footer is not part of this page.
 */
async function smallTargets(page: Page) {
  const targets = ':is(a[href], button, summary, select, .ux-segment)';
  return page.evaluate(
    (selector) =>
      Array.from(document.querySelectorAll(`header.ux-app-header ${selector}, main ${selector}`))
        .filter((element) => (element as HTMLElement).offsetParent !== null)
        .map((element) => ({
          text: (element.textContent ?? '').trim().slice(0, 40),
          height: Math.round(element.getBoundingClientRect().height),
        }))
        .filter((target) => target.height < 44),
    targets,
  );
}
async function axe(page: Page) {
  // From the top, so the sticky header does not cover the toolbar while axe measures target sizes.
  await page.evaluate(() => window.scrollTo(0, 0));
  return (
    await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  ).violations.map((violation) => `${violation.id}: ${violation.nodes[0]?.target}`);
}

test('with the operator fixtures Today fits one screen at 1440 x 900 and two at 390 x 844, without sideways scroll, with 44 px targets and axe clean', async ({
  page,
}) => {
  mkdirSync(shots, { recursive: true });
  const lengths: Record<string, number> = {};
  for (const [name, width, height, limit, scale] of [
    ['desktop', 1440, 900, 1.0, 1],
    ['phone', 390, 844, 2.0, 2],
  ] as const) {
    const context = await page
      .context()
      .browser()!
      .newContext({ viewport: { width, height }, deviceScaleFactor: scale });
    const view = await context.newPage();
    await open(view, operatorRows);
    await loaded(view);
    await expect(needs(view).getByText('Invented Towels Ltd')).toBeVisible();
    await view.evaluate(() => document.fonts.ready);
    // The document height can never be under one screen; the end of the footer shows the real length.
    const [screens, content] = await view.evaluate(() => [
      document.documentElement.scrollHeight / window.innerHeight,
      (document.querySelector('footer')!.getBoundingClientRect().bottom + window.scrollY) /
        window.innerHeight,
    ]);
    lengths[name] = Math.round(content * 1000) / 1000;
    expect(screens, `${name} page length in screens`).toBeLessThanOrEqual(limit);
    expect(content, `${name} content length in screens`).toBeLessThanOrEqual(limit);
    expect(await smallTargets(view)).toEqual([]);
    expect(await axe(view)).toEqual([]);
    await view.screenshot({ path: `${shots}/after-${width}.png`, fullPage: true });
    await context.close();
  }
  test.info().annotations.push({ type: 'page length', description: JSON.stringify(lengths) });
  console.log(`Team Today page length in screens: ${JSON.stringify(lengths)}`);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page, operatorRows);
    await loaded(page);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      `sideways scroll at ${width}`,
    ).toBeLessThanOrEqual(0);
  }
});

test('with text at 200% Needs you now keeps each name on whole words, This week lines do not run under their links and nothing scrolls sideways', async ({
  page,
}) => {
  mkdirSync(shots, { recursive: true });
  // Larger text as a person sets it in the browser: the root font size doubles and the window stays as wide.
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page, operatorRows);
    await loaded(page);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
    await expect(needs(page).getByText('Invented Machinery Co')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `${shots}/text200-${width}.png`, fullPage: true });
    const seen = await page.evaluate(() => {
      const box = (element: Element) => element.getBoundingClientRect();
      const lineHeight = (element: Element) => parseFloat(getComputedStyle(element).lineHeight);
      // A name broken letter by letter is many lines tall; "Invented Machinery Co" is three words.
      const names = Array.from(
        document.querySelectorAll('.ux-needs-list .ux-needs-text strong'),
      ).map((name) => ({
        text: name.textContent,
        lines: Math.round(box(name).height / lineHeight(name)),
      }));
      const overlaps: string[] = [];
      for (const group of Array.from(document.querySelectorAll('.ux-week-group'))) {
        const link = group.querySelector('.ux-week-link');
        if (!link) continue;
        for (const line of Array.from(group.querySelectorAll('.ux-week-line, li'))) {
          const a = box(line);
          const b = box(link);
          if (
            a.left < b.right - 1 &&
            b.left < a.right - 1 &&
            a.top < b.bottom - 1 &&
            b.top < a.bottom - 1
          )
            overlaps.push(`${(line.textContent ?? '').trim().slice(0, 30)} | ${link.textContent}`);
        }
      }
      return {
        names,
        overlaps,
        // An item of This week that is clipped to one line with an ellipsis.
        cut: Array.from(document.querySelectorAll('.ux-week-group li'))
          .filter((item) => item.scrollWidth > item.clientWidth)
          .map((item) => (item.textContent ?? '').slice(0, 30)),
        sideways: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(seen.names.length, `rows at ${width}`).toBe(3);
    expect(
      seen.names.filter((name) => name.lines > 3),
      `names broken inside words at ${width}`,
    ).toEqual([]);
    expect(seen.overlaps, `This week lines under their links at ${width}`).toEqual([]);
    // Where the list is narrow in text sizes (a wide window with its two columns, or a phone) an item wraps.
    if (width !== 768) expect(seen.cut, `This week items cut at ${width}`).toEqual([]);
    expect(seen.sideways, `sideways scroll at ${width} with text at 200%`).toBeLessThanOrEqual(0);
  }
});

test('Needs you now lists each new or late mission once, most overdue first, with its chips, filters and link', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, {
    ...operatorRows,
    fresh: [
      ...operatorRows.fresh,
      // Both new and late: listed once, with both chips.
      { id: id(2), status: 'DRAFT', company: 'Invented Machinery Co', dueAt: daysAgo(36) },
    ],
    totals: { fresh: 2, overdue: 2, open: 7 },
  });
  await loaded(page);
  await expect(today(page)).toContainText('3 missions need you.');
  await expect(today(page)).toContainText('2 are new and 2 are past their due date.');
  const rows = needs(page).getByRole('listitem');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('Invented Machinery Co');
  await expect(rows.nth(0)).toContainText('New');
  await expect(rows.nth(0)).toContainText('36 days late');
  await expect(rows.nth(1)).toContainText('Invented Foods Co');
  await expect(rows.nth(1)).toContainText('35 days late');
  await expect(rows.nth(1)).toContainText('Follow-up');
  await expect(rows.nth(2)).toContainText('Invented Towels Ltd');
  await expect(rows.nth(2).locator('time')).toHaveAttribute('datetime', /.+/);
  await expect(rows.nth(2).getByRole('link')).toHaveAttribute(
    'href',
    `/operator/missions/${id(1)}?workspace=${tenant}`,
  );
  await expect(needs(page).getByRole('link', { name: 'Open Missions' })).toHaveAttribute(
    'href',
    '#workspace-missions',
  );
  const show = needs(page).getByRole('group', { name: 'Show' });
  await expect(show.getByRole('radio', { name: 'All 3' })).toBeChecked();
  await show.getByRole('radio', { name: 'New 2' }).check();
  await expect(rows).toHaveCount(2);
  await show.getByRole('radio', { name: 'Past due 2' }).check();
  await expect(rows).toHaveCount(2);
  await expect(needs(page).getByText('Invented Towels Ltd')).toHaveCount(0);
  // The counts strip keeps its seven links and words, plus the service requests tile (W3).
  const counts = today(page).getByRole('list', { name: 'Counts' }).getByRole('listitem');
  await expect(counts).toHaveCount(8);
  await expect(
    today(page).getByText('missions past their due date', { exact: true }),
  ).toBeVisible();
});

test('the Needs you now filter opens on All and is kept in the address, so back and reload keep it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, operatorRows);
  await loaded(page);
  const show = needs(page).getByRole('group', { name: 'Show' });
  const rows = needs(page).getByRole('listitem');
  await expect(show.getByRole('radio', { name: 'All 3' })).toBeChecked();
  expect(new URL(page.url()).searchParams.has('needs')).toBe(false);
  await show.getByRole('radio', { name: 'Past due 2' }).check();
  await expect(rows).toHaveCount(2);
  expect(new URL(page.url()).searchParams.get('needs')).toBe('overdue');
  await page.reload();
  await loaded(page);
  await expect(show.getByRole('radio', { name: 'Past due 2' })).toBeChecked();
  await expect(rows).toHaveCount(2);
  await page.goBack();
  await expect(show.getByRole('radio', { name: 'All 3' })).toBeChecked();
  await expect(rows).toHaveCount(3);
  await page.goForward();
  await expect(show.getByRole('radio', { name: 'Past due 2' })).toBeChecked();
});

test('an address that names the New filter opens on it, and an unknown one opens on All', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, operatorRows, '?needs=new');
  await loaded(page);
  const show = needs(page).getByRole('group', { name: 'Show' });
  await expect(show.getByRole('radio', { name: 'New 1' })).toBeChecked();
  await expect(needs(page).getByRole('listitem')).toHaveCount(1);
  await page.goto(origin + '?needs=nonsense');
  await loaded(page);
  await expect(show.getByRole('radio', { name: 'All 3' })).toBeChecked();
});

test('Needs you now shows five rows, then Show N More, and says when not every row was loaded', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const late = Array.from({ length: 7 }, (_, n) => ({
    id: id(100 + n),
    status: 'OUTREACH',
    company: `Invented Company ${n + 1}`,
    dueAt: daysAgo(10 + n),
  }));
  await open(page, { fresh: [], overdue: late, totals: { fresh: 0, overdue: 9, open: 12 } });
  await loaded(page);
  await expect(today(page)).toContainText('At least 9 missions need you.');
  const rows = needs(page).getByRole('listitem');
  await expect(rows.filter({ visible: true })).toHaveCount(5);
  await expect(rows.first()).toContainText('Invented Company 7');
  const more = needs(page).getByRole('button', { name: 'Show 2 More' });
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await more.click();
  await expect(rows.filter({ visible: true })).toHaveCount(7);
  await expect(needs(page).getByRole('button', { name: 'Show Fewer' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await expect(needs(page)).toContainText('Showing 7 of at least 9.');
  await needs(page).getByRole('radio', { name: 'Past due 9' }).check();
  await expect(needs(page)).toContainText('Showing 7 of 9.');
  expect(await smallTargets(page)).toEqual([]);
  expect(await axe(page)).toEqual([]);
});

test('with nothing waiting Today says so, and This week shows each group as one quiet line with its link', async ({
  page,
}) => {
  await open(page, {
    fresh: [],
    overdue: [],
    totals: { fresh: 0, overdue: 0, open: 0 },
    meetings: { meetings: [], followups: [] },
  });
  await loaded(page);
  await expect(today(page)).toContainText('No missions need you now.');
  await expect(needs(page).getByText('Nothing is waiting.')).toBeVisible();
  const week = page.getByRole('region', { name: 'This week' });
  await expect(week.getByText('No meetings in the next 7 days')).toBeVisible();
  await expect(week.getByText('No follow-ups past their due date')).toBeVisible();
  await expect(week.getByText('No meetings need a new time')).toBeVisible();
  await expect(week.getByText('No replies to review')).toBeVisible();
  await expect(week.getByRole('link', { name: 'Open Replies' })).toHaveAttribute(
    'href',
    '#workspace-delivery',
  );
  await expect(week.getByRole('link', { name: 'Open Follow-ups' })).toHaveAttribute(
    'href',
    '#workspace-meetings',
  );
  expect(await axe(page)).toEqual([]);
});

const emptyRows = {
  fresh: [],
  overdue: [],
  totals: { fresh: 0, overdue: 0, open: 0 },
  meetings: { meetings: [], followups: [] },
};
const counts = (page: Page) =>
  today(page).getByRole('list', { name: 'Counts' }).getByRole('listitem');
const toQuote = (page: Page) => counts(page).filter({ hasText: /paid-service requests? to quote/ });

test('W3-1 a count of service requests waiting for a quote shows the number, the plural words and a link to the Delivery section', async ({
  page,
}) => {
  await open(page, {
    ...operatorRows,
    team: { acceptedQuotesNotStarted: 0, serviceRequestsToQuote: 3, repliesToReview: 0 },
  });
  await loaded(page);
  const tile = toQuote(page);
  await expect(tile).toHaveCount(1);
  await expect(tile.locator('strong')).toHaveText('3');
  await expect(tile.locator('span')).toHaveText('paid-service requests to quote');
  await expect(tile).not.toHaveAttribute('data-tone', /.+/);
  await expect(tile.getByRole('link')).toHaveAttribute('href', '#billing-services');
  // The tile sits directly after "accepted quotes not started" and the earlier tiles are unchanged.
  await expect(
    counts(page)
      .filter({ hasText: 'accepted quotes not started' })
      .locator('xpath=following-sibling::li[1]'),
  ).toContainText('paid-service requests to quote');
  await expect(counts(page)).toHaveCount(8);
  expect(await axe(page)).toEqual([]);
});

test('W3-2 exactly one service request uses the singular words', async ({ page }) => {
  await open(page, {
    ...operatorRows,
    team: { acceptedQuotesNotStarted: 0, serviceRequestsToQuote: 1, repliesToReview: 0 },
  });
  await loaded(page);
  await expect(toQuote(page).locator('strong')).toHaveText('1');
  await expect(toQuote(page).locator('span')).toHaveText('paid-service request to quote');
  await expect(
    today(page).getByText('paid-service requests to quote', { exact: true }),
  ).toHaveCount(0);
});

test('W3-3 zero service requests waiting shows 0 with the quiet zero tone, and the accepted quotes tile is unchanged', async ({
  page,
}) => {
  await open(page, {
    ...operatorRows,
    team: { acceptedQuotesNotStarted: 2, serviceRequestsToQuote: 0, repliesToReview: 0 },
  });
  await loaded(page);
  await expect(toQuote(page)).toHaveAttribute('data-tone', 'zero');
  await expect(toQuote(page).locator('strong')).toHaveText('0');
  await expect(toQuote(page).locator('span')).toHaveText('paid-service requests to quote');
  await expect(toQuote(page).getByRole('link')).toHaveAttribute('href', '#billing-services');
  const accepted = counts(page).filter({ hasText: 'accepted quotes not started' });
  await expect(accepted.locator('strong')).toHaveText('2');
  await expect(accepted).not.toHaveAttribute('data-tone', /.+/);
  await expect(accepted.getByRole('link')).toHaveAttribute('href', '#workspace-commercial');
});

test('W3-4 service requests that cannot be read say Not available and are never shown as zero', async ({
  page,
}) => {
  await open(page, {
    ...operatorRows,
    team: {
      acceptedQuotesNotStarted: 0,
      serviceRequestsToQuote: 0,
      repliesToReview: 0,
      unavailable: ['acceptedQuotesNotStarted', 'serviceRequestsToQuote'],
    },
  });
  await loaded(page);
  await expect(toQuote(page)).toHaveAttribute('data-tone', 'unavailable');
  await expect(toQuote(page).locator('strong')).toHaveText('Not available');
  await expect(toQuote(page).locator('span')).toHaveText('paid-service requests to quote');
  await expect(toQuote(page).getByRole('link')).toHaveAttribute('href', '#billing-services');
  const accepted = counts(page).filter({ hasText: 'accepted quotes not started' });
  await expect(accepted.locator('strong')).toHaveText('Not available');
  expect(await axe(page)).toEqual([]);
});

test('W3-4b a role that can never read the paid-service counts has no tile for them; the other six stay', async ({
  page,
}) => {
  await open(
    page,
    {
      ...operatorRows,
      team: {
        acceptedQuotesNotStarted: 0,
        serviceRequestsToQuote: 0,
        repliesToReview: 0,
        unavailable: ['acceptedQuotesNotStarted', 'serviceRequestsToQuote'],
      },
    },
    '?role=operator',
  );
  await loaded(page);
  await expect(counts(page).locator('span')).toHaveText([
    /^new requests? to review$/,
    /^missions? past their due date$/,
    /^open missions?$/,
    /^repl(y|ies) to review$/,
    /^follow-ups? past (their|its) due date$/,
    /^meetings? in the next 7 days$/,
  ]);
  await expect(toQuote(page)).toHaveCount(0);
  await expect(counts(page).filter({ hasText: 'accepted quotes not started' })).toHaveCount(0);
});

test('W3-5 Today never says nothing is waiting while a service request waits for a quote', async ({
  page,
}) => {
  await open(page, {
    ...emptyRows,
    team: { acceptedQuotesNotStarted: 0, serviceRequestsToQuote: 2, repliesToReview: 0 },
  });
  await loaded(page);
  await expect(needs(page).getByText('Nothing is waiting.')).toHaveCount(0);
  await page.unrouteAll();
  await open(page, {
    ...emptyRows,
    team: { acceptedQuotesNotStarted: 0, serviceRequestsToQuote: 0, repliesToReview: 0 },
  });
  await loaded(page);
  await expect(needs(page).getByText('Nothing is waiting.')).toBeVisible();
});

test('meetings and replies that cannot be read are named honestly, never shown as none', async ({
  page,
}) => {
  await open(page, { ...operatorRows, meetings: { status: 403 }, teamStatus: 403 });
  await loaded(page);
  const week = page.getByRole('region', { name: 'This week' });
  await expect(
    week.getByText('Meetings and follow-ups could not be read for your role.'),
  ).toBeVisible();
  await expect(week.getByText('Replies could not be read for your role.')).toBeVisible();
  await expect(week.getByText('No meetings in the next 7 days')).toHaveCount(0);
  await expect(today(page).getByRole('list', { name: 'Counts' }).getByRole('listitem')).toHaveCount(
    3,
  );
  await page.unrouteAll();
  await open(page, { ...operatorRows, meetings: { status: 500 } });
  await loaded(page);
  await expect(
    page
      .getByRole('region', { name: 'This week' })
      .getByText('Meetings and follow-ups could not be read right now.'),
  ).toBeVisible();
});

test('a failed Today read says so with a retry, and the Start card and its shortcuts still work', async ({
  page,
}) => {
  await open(page, { ...operatorRows, missionsStatus: 503 });
  await expect(today(page).getByRole('status')).toContainText("Today's list could not be loaded.");
  await expect(
    page.getByRole('navigation', { name: 'Mission workflow' }).getByRole('link'),
  ).toHaveCount(5);
  await expect(page.getByText('Manage this workspace', { exact: true })).toBeVisible();
  await expect(page.locator('.operator-management')).not.toHaveAttribute('open');
  await page.unroute('**/api/workspace/missions?*view=today*');
  await page.route('**/api/workspace/missions?*view=today*', (route) => {
    const url = new URL(route.request().url());
    const draft = url.searchParams.get('stage') === 'DRAFT';
    return route.fulfill({
      json: { missions: draft ? operatorRows.fresh.map(mission) : [], total: draft ? 1 : 0 },
    });
  });
  await today(page).getByRole('button', { name: "Retry Today's List" }).click();
  await expect(needs(page).getByText('Invented Towels Ltd')).toBeVisible();
  await expect(today(page)).toContainText('1 mission needs you. It is a new request.');
});

test('the team header shows the inbox as an icon with its unread count, the website in the help menu and the account menu with Authenticator and Sign Out', async ({
  page,
}) => {
  await open(page, operatorRows);
  const header = page.locator('header.ux-app-header');
  const inbox = header.getByRole('button', { name: 'Notifications', exact: true });
  await expect(inbox).toBeVisible();
  await expect(header.getByText('3 unread')).toBeAttached();
  await expect(header.getByRole('button', { name: /Search/ })).toBeVisible();
  const help = header.getByRole('button', { name: 'Help and accessibility' });
  await help.click();
  await expect(page.getByRole('menuitem', { name: 'Corridra Website' })).toHaveAttribute(
    'href',
    '/',
  );
  // W7: the team menu offers the same two reading controls as the customer menu.
  await expect(
    page.getByRole('group', { name: 'Text Size' }).getByRole('menuitemradio'),
  ).toHaveCount(3);
  await expect(page.getByRole('menuitemcheckbox', { name: /Less Movement/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  const menu = header.getByRole('button', { name: 'Account menu' });
  await menu.click();
  await expect(page.getByRole('menuitem', { name: 'Sign Out' })).toBeVisible();
  // ADR-099: with the workspace on screen the Authenticator opens as a pop-up over it, and Escape returns to the avatar.
  await page.getByRole('menuitem', { name: 'Authenticator' }).click();
  const dialog = page.getByRole('dialog', { name: 'Authenticator' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(menu).toBeFocused();
});

test('with the team shell switch off the overview keeps Today, the Start card, both disclosures and every shortcut, axe clean and without sideways scroll', async ({
  page,
}) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page, operatorRows, '/?shells=off');
    await loaded(page);
    await expect(needs(page).getByText('Invented Towels Ltd')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Your workspace.' })).toBeVisible();
    await expect(
      page.getByRole('navigation', { name: 'Mission workflow' }).getByRole('link'),
    ).toHaveCount(5);
    await expect(page.locator('.operator-management')).not.toHaveAttribute('open');
    await expect(page.locator('#workspace-navigation details')).not.toHaveAttribute('open');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
    expect(await smallTargets(page)).toEqual([]);
    expect(await axe(page)).toEqual([]);
    await page.screenshot({ path: `${shots}/switch-off-${width}.png`, fullPage: true });
    await page.unrouteAll();
  }
});

test('with mission pages switched off, a Needs you now row opens the mission list instead of a missing page', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, operatorRows, '?missions=off');
  await loaded(page);
  const rows = needs(page).locator('.ux-needs-list > li');
  await expect(rows).toHaveCount(3);
  for (const index of [0, 1, 2])
    await expect(rows.nth(index).getByRole('link')).toHaveAttribute('href', '#workspace-missions');
});

// Mandate F (11 Nov 2026): "Also waiting" and the overdue erasure rows.
const erasureItem = (n: number, daysLeft: number, status = 'received') => ({
  id: id(500 + n),
  number: n,
  reference: `ER-000${n}`,
  filedAt: daysAgo(40),
  dueAt: inDays(daysLeft),
  daysLeft,
  status,
  note: null,
  accountStatus: 'closed',
  closedAt: null,
  undoUntil: null,
  name: 'Rafiq Hasan',
  email: 'rafiq@example.test',
  workspaceName: 'Synthetic Workspace Ltd',
});
const reportQueue = {
  counts: { received: 2, in_review: 1, resolved: 4, closed: 0 },
  oldestReceivedAt: daysAgo(6),
  items: [],
};
const empty = { fresh: [], overdue: [], totals: { fresh: 0, overdue: 0, open: 0 } };

test('an owner sees Also waiting with both queues, and overdue erasure rows show only the reference, days overdue and due date', async ({
  page,
}) => {
  const queueReads: string[] = [];
  await open(
    page,
    {
      ...operatorRows,
      problemReports: reportQueue,
      erasure: {
        items: [
          erasureItem(1, -3),
          erasureItem(2, -9, 'in_progress'),
          erasureItem(3, 4),
          erasureItem(4, -1),
          erasureItem(5, -2),
          erasureItem(6, -4),
          erasureItem(7, -5),
          erasureItem(8, -6),
        ],
      },
      queueReads,
    },
    '?reports=on',
  );
  await loaded(page);
  const also = page.getByRole('region', { name: 'Also waiting' });
  await expect(
    also.getByRole('link', { name: /3 problem reports open, oldest waiting 6 days/ }),
  ).toHaveAttribute('href', '#problem-report-queue');
  await expect(
    also.getByRole('link', { name: /8 erasure requests open, 7 overdue, nearest due/ }),
  ).toHaveAttribute('href', '#workspace-settings');
  const rows = needs(page).getByRole('list', { name: 'Overdue erasure requests' });
  await expect(rows.getByRole('listitem')).toHaveCount(6);
  await expect(rows.getByText('9 days overdue')).toBeVisible();
  await expect(rows.getByRole('link', { name: 'and 2 more' })).toHaveAttribute(
    'href',
    '#workspace-settings',
  );
  const text = (await rows.textContent()) ?? '';
  expect(text).toContain('ER-0002');
  for (const word of ['Rafiq', 'example.test', 'Synthetic Workspace']) {
    expect(text).not.toContain(word);
    expect(await also.textContent()).not.toContain(word);
  }
  expect(queueReads.length).toBeGreaterThan(0);
  expect(await axe(page)).toEqual([]);
});

test('an operator role gets no Also waiting tiles and the page makes no queue read', async ({
  page,
}) => {
  const queueReads: string[] = [];
  await open(
    page,
    {
      ...operatorRows,
      problemReports: reportQueue,
      erasure: { items: [erasureItem(1, -3)] },
      queueReads,
    },
    '?reports=on&role=operator',
  );
  await loaded(page);
  await expect(page.getByRole('region', { name: 'Also waiting' })).toHaveCount(0);
  await expect(needs(page).getByRole('list', { name: 'Overdue erasure requests' })).toHaveCount(0);
  await expect(page.getByText('ER-0001')).toHaveCount(0);
  expect(queueReads).toEqual([]);
});

test('with Report a Problem not installed or a queue unavailable, that tile is absent and never zero', async ({
  page,
}) => {
  const queueReads: string[] = [];
  // Not offered: no problem report read at all; the erasure queue answers 503 (account module not installed).
  await open(page, { ...empty, erasure: { status: 503 }, queueReads });
  await loaded(page);
  await expect(page.getByRole('region', { name: 'Also waiting' })).toHaveCount(0);
  expect(queueReads.some((url) => url.includes('/problem-reports'))).toBe(false);
  expect(queueReads.some((url) => url.includes('/customer-erasure-queue'))).toBe(true);
});

test('with only the erasure queue readable, Also waiting shows that one tile and no problem report tile', async ({
  page,
}) => {
  await open(page, { ...empty, erasure: { items: [erasureItem(1, 10)] } }, '?reports=on');
  await loaded(page);
  const also = page.getByRole('region', { name: 'Also waiting' });
  await expect(
    also.getByRole('link', { name: /1 erasure request open, nearest due/ }),
  ).toBeVisible();
  await expect(also.getByText(/problem report/)).toHaveCount(0);
  await expect(needs(page).getByRole('list', { name: 'Overdue erasure requests' })).toHaveCount(0);
});
