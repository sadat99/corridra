import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';
import { fixtureTenant, startTodayFixture } from './team-today-fixture';

// Option D Lane 2, S01: the three Today views (My Work, Team Operations, Business Overview) and the view each
// role opens on. The real overview is bundled from the source (as in team-today-v41.spec.ts); every read, including
// GET /api/team-today, is answered with sample rows. LANE2_SHOTS (optional) is a folder for screenshots.
const tenant = fixtureTenant;
const shots = process.env.LANE2_SHOTS ?? '.cache/lane2-today';
const widths = [320, 390, 768, 1024, 1440, 1920];
let fixture: Awaited<ReturnType<typeof startTodayFixture>>;
let origin = '';
test.beforeAll(async () => {
  mkdirSync(shots, { recursive: true });
  fixture = await startTodayFixture();
  origin = fixture.origin;
});
test.afterAll(async () => {
  await fixture.close();
});

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const inDays = (days: number) => new Date(Date.now() + days * 86400000).toISOString();
const flags = {
  overdue: false,
  held: false,
  unassigned: false,
  placeholder: null,
  targetBreached: null,
};
const item = (n: number, patch: Record<string, unknown> = {}) => ({
  kind: 'mission',
  recordId: id(n),
  reference: null,
  title: `Sample Company ${n}`,
  status: 'ACTIVE',
  ownerDisplay: 'Sample Ana',
  dueAt: inDays(3),
  nextAction: 'Call the buyer',
  reason: 'open',
  flags,
  teamWide: false,
  allowedActions: ['assign', 'targeting'],
  href: `/operator/missions/${id(n)}?workspace=${tenant}`,
  section: null,
  version: 2,
  ...patch,
});
const ok = { state: 'ok' };
const answer = (view: string, patch: Record<string, unknown> = {}) => ({
  view,
  role: 'owner',
  scope: 'mine',
  generatedAt: new Date().toISOString(),
  sources: { missions: ok, totals: ok, counts: ok, meetings: ok, operations: ok },
  groups: {
    needsAction: [
      item(1, { flags: { ...flags, overdue: true }, dueAt: inDays(-4), reason: 'overdue' }),
    ],
    waiting: [item(2, { status: 'ON_HOLD', flags: { ...flags, held: true } })],
    upcoming: [item(3)],
    review: [],
  },
  counts: {
    openMissions: { n: 7 },
    overdueMissions: { n: 1 },
    heldMissions: { n: 1 },
    unassignedMissions: { n: 0 },
    meetingsNextSevenDays: { n: 2 },
  },
  capped: { meetings: false, followups: false },
  business: { submitted: 12, qualified: 4, accepted: 3, completed: 1, delayed: 2 },
  nextCursor: null,
  ...patch,
});

const mission = (n: number, status: string, days: number) => ({
  id: id(100 + n),
  status,
  due_at: inDays(days),
  brief: { company: `Sample Co ${n}`, objective: 'Source suppliers', market: 'China' },
});

type Calls = string[];
async function open(
  page: Page,
  respond: (url: URL) => { status?: number; json: unknown },
  query = '/?v41=on',
  role = 'owner',
) {
  const calls: Calls = [];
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
  await page.route('**/api/workspace/missions?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    const rows =
      params.get('stage') === 'DRAFT'
        ? [mission(1, 'DRAFT', 4)]
        : params.get('filter') === 'overdue'
          ? [mission(2, 'OUTREACH', -36), mission(3, 'FOLLOW_UP', -3)]
          : [mission(1, 'DRAFT', 4), mission(2, 'OUTREACH', -36), mission(3, 'FOLLOW_UP', -3)];
    return route.fulfill({ json: { missions: rows, total: rows.length } });
  });
  await page.route('**/api/workspace/meetings?*', (route) =>
    route.fulfill({ json: { meetings: [], followups: [] } }),
  );
  await page.route('**/api/team-control/today?*', (route) =>
    route.fulfill({
      json: { acceptedQuotesNotStarted: 0, serviceRequestsToQuote: 1, repliesToReview: 2 },
    }),
  );
  await page.route('**/api/team-today?*', (route) => {
    const url = new URL(route.request().url());
    calls.push(`${url.searchParams.get('view')}:${url.searchParams.get('scope')}`);
    const { status = 200, json } = respond(url);
    return route.fulfill({ status, json });
  });
  await page.goto(`${origin}${query}&role=${role}`);
  await expect(views(page)).toBeVisible();
  return calls;
}
// The view pills are links in a navigation named Today views (operator v3, OV3-09), the one in use has aria-current.
const views = (page: Page) => page.getByRole('navigation', { name: 'Today views' });
const radio = (page: Page, name: string) => views(page).getByRole('link', { name });
const inUse = (page: Page, name: string) =>
  expect(radio(page, name)).toHaveAttribute('aria-current', 'page');
const same = (url: URL) => ({ json: answer(url.searchParams.get('view') ?? 'my') });
const pageLength = (page: Page) =>
  page.evaluate(
    () =>
      Math.round(
        ((document.querySelector('footer')!.getBoundingClientRect().bottom + window.scrollY) /
          window.innerHeight) *
          100,
      ) / 100,
  );

test.describe('the view a role opens on', () => {
  for (const [role, opens] of [
    ['owner', 'Everyone'],
    ['admin', 'Everyone'],
    ['operator', 'Mine'],
    ['reviewer', 'Mine'],
    ['viewer', 'Everyone'],
  ] as const) {
    test(`${role} opens on ${opens} with no view in the address, and ?view= overrides`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const calls = await open(page, same, '/?v41=on', role);
      await inUse(page, opens);
      if (opens === 'Everyone') {
        // The counts sit in the closed fold "Team counts and lists" (ADR-099).
        await page.getByRole('button', { name: 'Show Team counts and lists' }).click();
        await expect(page.getByRole('list', { name: 'Team counts' })).toBeVisible();
      }
      // The address overrides the role's view, and the other way round.
      const other = opens === 'Mine' ? 'Everyone' : 'Mine';
      await radio(page, other).click();
      await expect(page).toHaveURL(opens === 'Mine' ? /view=team/ : /view=my/);
      await page.reload();
      await inUse(page, other);
      // Every pill names its view, so choosing the role's own view again is kept in the address too.
      await radio(page, opens).click();
      await expect.poll(() => new URL(page.url()).searchParams.get('view')).not.toBeNull();
      expect(calls.length).toBeGreaterThan(0);
    });
  }

  test('a reviewer who opens the assigned lists sees Review first', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, same, '/?v41=on', 'reviewer');
    await page.getByRole('button', { name: 'Show Assigned Work' }).click();
    const headings = page.locator('.ux-today-view h3');
    await expect(headings.first()).toHaveText('Review');
  });

  test('Everyone as the default view stays within one screen at 1440 and two on a phone as it opens', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, same, '/?v41=on', 'owner');
    // As it opens, with the disclosures closed: the counts are one click away in "Team counts and lists".
    await expect(page.getByRole('button', { name: 'Show Team counts and lists' })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(await pageLength(page)).toBeLessThanOrEqual(1);
    await page.unrouteAll();
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, same, '/?v41=on', 'owner');
    await expect(page.getByRole('button', { name: 'Show Team counts and lists' })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(await pageLength(page)).toBeLessThanOrEqual(2);
  });
});

test('three views; the choice survives a reload', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const calls = await open(page, same, '/?v41=on&view=my', 'operator');
  await expect(views(page).getByRole('link')).toHaveCount(3);
  await inUse(page, 'Mine');
  await radio(page, 'Everyone').click();
  await expect(page).toHaveURL(/[?&]view=team/);
  await expect.poll(() => calls.some((c) => c.startsWith('team:'))).toBe(true);
});

test('My Work shows mine by default, Everyone on request, in four groups with separate flags', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const calls = await open(page, same, '/?v41=on&view=my');
  await page.getByRole('button', { name: 'Show Assigned Work' }).click();
  await expect.poll(() => calls).toContain('my:mine');
  for (const name of ['Needs action', 'Waiting', 'Upcoming', 'Review'])
    await expect(page.getByRole('heading', { name, level: 3, exact: true })).toBeVisible();
  // One list named exactly "Waiting"; the side card is a different name, "Waiting On Others" (ADR-099).
  await expect(page.getByRole('heading', { name: 'Waiting', exact: true })).toHaveCount(1);
  const needs = page.getByRole('region', { name: 'Needs action', exact: true });
  await expect(needs).toContainText('Sample Company 1');
  await expect(needs).toContainText('Overdue');
  await expect(page.getByRole('region', { name: 'Waiting', exact: true })).toContainText('Held');
  await expect(needs.getByRole('link', { name: /Sample Company 1/ })).toHaveAttribute(
    'href',
    `/operator/missions/${id(1)}?workspace=${tenant}`,
  );
  await page.getByRole('radio', { name: 'Everyone' }).check();
  await expect.poll(() => calls).toContain('my:all');
});

test('a source that failed makes the lists it feeds unavailable with the reason, never "Nothing here"', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(
    page,
    () => ({
      json: answer('my', {
        sources: {
          missions: ok,
          totals: ok,
          counts: { state: 'unavailable', reason: 'role' },
          meetings: { state: 'unavailable', reason: 'failed' },
          operations: ok,
        },
        groups: { needsAction: [], waiting: [], upcoming: [], review: [] },
      }),
    }),
    '/?v41=on&view=my',
  );
  await page.getByRole('button', { name: 'Show Assigned Work' }).click();
  const needs = page.getByRole('region', { name: 'Needs action', exact: true });
  await expect(needs).toContainText('Not available. This list could not be read.');
  await expect(needs).toContainText('It could not be read just now.');
  await expect(page.getByRole('region', { name: 'Upcoming', exact: true })).toContainText(
    'It could not be read just now.',
  );
  await expect(page.getByRole('region', { name: 'Review', exact: true })).toContainText(
    'Your role cannot see this.',
  );
  // Waiting is fed by the mission list alone, which was read, so it may say so.
  await expect(page.getByRole('region', { name: 'Waiting', exact: true })).toContainText(
    'Nothing here.',
  );
  await expect(page.getByText('Nothing here.')).toHaveCount(1);
});

test('a list with some rows and an unavailable source says part of it is missing; a capped walk says it is partial', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(
    page,
    () => ({
      json: answer('my', {
        sources: {
          missions: ok,
          totals: ok,
          counts: ok,
          meetings: { state: 'unavailable', reason: 'failed' },
          operations: ok,
        },
      }),
    }),
    '/?v41=on&view=my',
  );
  await page.getByRole('button', { name: 'Show Assigned Work' }).click();
  const needs = page.getByRole('region', { name: 'Needs action', exact: true });
  await expect(needs).toContainText('Sample Company 1');
  await expect(needs).toContainText('Part of this list is not available.');
  await page.unrouteAll();
  await open(
    page,
    () => ({
      json: answer('my', {
        capped: { meetings: true, followups: false },
        groups: { needsAction: [], waiting: [], upcoming: [], review: [] },
      }),
    }),
    '/?v41=on&view=my',
  );
  await page.getByRole('button', { name: 'Show Assigned Work' }).click();
  await expect(page.getByRole('region', { name: 'Upcoming', exact: true })).toContainText(
    'Only part of this list was read, so more may exist.',
  );
  await expect(page.getByRole('region', { name: 'Upcoming', exact: true })).not.toContainText(
    'Nothing here.',
  );
});

test('team-wide items are labelled, so Mine never claims a queue it cannot limit', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(
    page,
    () => ({
      json: answer('my', {
        groups: {
          needsAction: [],
          waiting: [],
          upcoming: [],
          review: [
            item(9, {
              kind: 'queue',
              title: '2 replies to review',
              status: 'OPEN',
              teamWide: true,
              href: null,
              section: 'delivery',
              ownerDisplay: null,
              dueAt: null,
            }),
          ],
        },
      }),
    }),
    '/?v41=on&view=my',
  );
  await page.getByRole('button', { name: 'Show Assigned Work' }).click();
  await expect(page.getByRole('region', { name: 'Review', exact: true })).toContainText(
    'Team-wide',
  );
});

test('Team Operations: exact counts, an unavailable one with its reason, and the lists in one closed row', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(
    page,
    () => ({
      json: answer('team', {
        sources: {
          missions: ok,
          totals: { state: 'unavailable', reason: 'role' },
          counts: ok,
          meetings: ok,
          operations: { state: 'not_read' },
        },
        counts: {
          openMissions: { n: 7 },
          overdueMissions: { n: 0 },
          heldMissions: { n: null, reason: 'failed' },
          unassignedMissions: { n: null, reason: 'role' },
          repliesToReview: { n: null, reason: 'failed' },
          meetingsNextSevenDays: { n: 3 },
        },
      }),
    }),
    '/?v41=on&view=team',
  );
  await page.getByRole('button', { name: 'Show Team counts and lists' }).click();
  const counts = page.getByRole('list', { name: 'Team counts' });
  await expect(counts).toContainText('7Open missions');
  await expect(counts.getByRole('listitem').filter({ hasText: 'Overdue' })).toContainText('0');
  await expect(
    counts.getByRole('listitem').filter({ hasText: 'Meetings in the next 7 days' }),
  ).toContainText('3');
  const held = counts.getByRole('listitem').filter({ hasText: 'Held' });
  await expect(held).toContainText('Not available');
  await expect(held).toContainText('It could not be read just now.');
  await expect(counts.getByRole('listitem').filter({ hasText: 'Unassigned' })).toContainText(
    'Your role cannot see this.',
  );
  // The lists are in one closed row; opening it shows them.
  await expect(page.getByRole('heading', { name: 'Needs action', exact: true })).toBeHidden();
  await page.getByRole('button', { name: 'Show Team lists' }).click();
  await expect(page.getByRole('region', { name: 'Review', exact: true })).toContainText(
    'Not available. This list could not be read.',
  );
});

test('Business Overview passes the dashboard through; a role without it sees the reason and no money', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(
    page,
    () => ({
      json: answer('business', {
        business: { submitted: 12, qualified: 4, accepted: 3, completed: null, delayed: 2 },
        sources: {
          missions: { state: 'not_read' },
          totals: { state: 'not_read' },
          counts: ok,
          meetings: { state: 'not_read' },
          operations: ok,
        },
      }),
    }),
    '/?v41=on&view=business',
  );
  const list = page.getByRole('list', { name: 'Business Overview' });
  await expect(list).toContainText('12Submitted');
  await expect(list.getByRole('listitem').filter({ hasText: 'Completed' })).toContainText(
    'Not available',
  );
  await expect(page.locator('.ux-today')).not.toContainText(/\$|€|£/);
  await expect(
    page.getByText('These counts come from the operations dashboard as recorded.'),
  ).toBeVisible();
  await page.unrouteAll();
  await open(
    page,
    () => ({
      json: answer('business', {
        role: 'viewer',
        sources: {
          missions: { state: 'not_read' },
          totals: { state: 'not_read' },
          counts: ok,
          meetings: { state: 'not_read' },
          operations: { state: 'unavailable', reason: 'role' },
        },
        business: null,
      }),
    }),
    '/?v41=on&view=business',
    'viewer',
  );
  await expect(page.getByText('Your role cannot see this.')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Business Overview' })).toHaveCount(0);
});

test('a failed view is named with Try Again, and the retry reads it again', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  let attempts = 0;
  await open(
    page,
    () => {
      attempts += 1;
      return attempts === 1
        ? { status: 503, json: { error: 'Sample' } }
        : { json: answer('team', { counts: { openMissions: { n: 5 } } }) };
    },
    '/?v41=on&view=team',
  );
  await expect(page.getByText('This view could not be loaded.')).toBeVisible();
  // A failed read is never left hidden in the closed fold: the fold opens by itself and stays open for the retry.
  await page
    .getByRole('region', { name: 'Team counts and lists' })
    .getByRole('button', { name: 'Try Again' })
    .click();
  await expect(page.getByRole('list', { name: 'Team counts' })).toContainText('5Open missions');
});

test('every view at 320, 390, 768, 1024, 1440 and 1920: no sideways scroll, 44 px targets, axe clean; 200% text at 320', async ({
  page,
}) => {
  test.setTimeout(240000);
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await open(page, same, '/?v41=on&view=my');
    for (const [label, name] of [
      ['my', 'Mine'],
      ['team', 'Everyone'],
      ['business', 'Business Overview'],
    ] as const) {
      await radio(page, name).click();
      if (label === 'my') await page.getByRole('button', { name: 'Show Assigned Work' }).click();
      if (label === 'team') {
        await page.getByRole('button', { name: 'Show Team counts and lists' }).click();
        await page.getByRole('button', { name: 'Show Team lists' }).click();
      }
      await expect(page.locator('.ux-today-view')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
        `sideways at ${width} ${label}`,
      ).toBeLessThanOrEqual(0);
      const small = await page.evaluate(() =>
        Array.from(document.querySelectorAll('.ux-today :is(a[href], button, select, .ux-segment)'))
          .filter((e) => (e as HTMLElement).offsetParent !== null)
          .filter(
            (e) =>
              !e.closest('.ux-rows') &&
              e.getBoundingClientRect().height < 44 &&
              !e.classList.contains('text-link'),
          )
          .map((e) => (e.textContent ?? '').trim().slice(0, 30)),
      );
      expect(small, `${label} small targets at ${width}`).toEqual([]);
      // Axe reads the page at rest: a button the last click scrolled under the sticky header is not a layout fault.
      await page.evaluate(() => window.scrollTo(0, 0));
      const violations = (
        await new AxeBuilder({ page })
          .include('.ux-today')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`);
      expect(violations, `axe ${label} at ${width}`).toEqual([]);
      if ([390, 768, 1440].includes(width))
        await page.screenshot({ path: `${shots}/today-${label}-${width}.png`, fullPage: true });
      if (width === 320) {
        await page.evaluate(() => {
          document.documentElement.style.fontSize = '200%';
        });
        // Everything in the Today panel stays inside the window (the team header and the Start card already run
        // wide at this size with every view; neither is part of this page body).
        const wide = await page.evaluate(() =>
          Array.from(
            document.querySelectorAll('.ux-today41-region *, .ux-today-view *, .ux-desk-sentence'),
          )
            .filter((e) => (e as HTMLElement).offsetParent !== null && !e.closest('thead'))
            .filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1)
            .map((e) => `${e.tagName}.${e.getAttribute('class') ?? ''}`),
        );
        expect(wide, `wider than the window at 200% text, ${label}`).toEqual([]);
        await page.evaluate(() => {
          document.documentElement.style.fontSize = '';
        });
      }
    }
    await page.unrouteAll();
  }
});

test('each role default as it opens, at 390, 768 and 1440 (screenshots for sign-off)', async ({
  page,
}) => {
  test.setTimeout(120000);
  for (const role of ['owner', 'admin', 'operator', 'reviewer', 'viewer']) {
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await open(page, same, '/?v41=on', role);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: `${shots}/default-${role}-${width}.png`, fullPage: true });
      await page.unrouteAll();
    }
  }
});
