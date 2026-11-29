import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';
import { fixtureTenant, startTodayFixture } from './team-today-fixture';

// Option D Lane 2, S01: the three Today views (My Work, Team Operations, Business Overview). The real overview is
// bundled from the source (as in team-today-v41.spec.ts); every read, including GET /api/team-today, is answered
// with sample rows. SHOTS (optional) is a folder for screenshots at 390, 768 and 1440 for the owner's sign-off.
const tenant = fixtureTenant;
const shots = process.env.LANE2_SHOTS ?? '.cache/lane2-today';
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
  generatedAt: new Date().toISOString(),
  sources: { missions: ok, counts: ok, meetings: ok, operations: ok },
  groups: {
    needsAction: [
      item(1, { flags: { ...flags, overdue: true }, dueAt: inDays(-4), reason: 'overdue' }),
    ],
    waiting: [item(2, { status: 'ON_HOLD', flags: { ...flags, held: true } })],
    upcoming: [item(3)],
    review: [],
  },
  counts: {},
  business: null,
  nextCursor: null,
  ...patch,
});

type Calls = string[];
async function open(
  page: Page,
  respond: (url: URL) => { status?: number; json: unknown },
  query = '/?v41=on',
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
        role: 'owner',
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
  await page.route('**/api/team-today?*', (route) => {
    const url = new URL(route.request().url());
    calls.push(`${url.searchParams.get('view')}:${url.searchParams.get('scope')}`);
    const { status = 200, json } = respond(url);
    return route.fulfill({ status, json });
  });
  await page.goto(origin + query);
  await expect(page.getByRole('group', { name: 'Today views' })).toBeVisible();
  return calls;
}
const views = (page: Page) => page.getByRole('group', { name: 'Today views' });

test('three views, My Work first; the choice is kept in the address and survives a reload', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const calls = await open(page, (url) => ({ json: answer(url.searchParams.get('view') ?? 'my') }));
  await expect(views(page).getByRole('radio')).toHaveCount(3);
  await expect(views(page).getByRole('radio', { name: 'My Work' })).toBeChecked();
  await views(page).getByRole('radio', { name: 'Team Operations' }).check();
  await expect(page).toHaveURL(/[?&]view=team/);
  await expect.poll(() => calls.some((c) => c.startsWith('team:'))).toBe(true);
  await page.reload();
  await expect(views(page).getByRole('radio', { name: 'Team Operations' })).toBeChecked();
  await views(page).getByRole('radio', { name: 'My Work' }).check();
  await expect(page).not.toHaveURL(/view=team/);
});

test('My Work shows mine by default, Everyone on request, in four groups with separate flags', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const calls = await open(page, (url) => ({ json: answer('my') }));
  await page.getByRole('button', { name: 'Show Assigned Work' }).click();
  await expect.poll(() => calls).toContain('my:mine');
  for (const name of ['Needs action', 'Waiting', 'Upcoming', 'Review'])
    await expect(page.getByRole('heading', { name, level: 3, exact: true })).toBeVisible();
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

test('an unavailable source is Not available with its reason, never a zero or an all-clear', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, (url) =>
    url.searchParams.get('view') === 'team'
      ? {
          json: answer('team', {
            sources: {
              missions: ok,
              counts: { state: 'unavailable', reason: 'failed' },
              meetings: ok,
              operations: ok,
            },
            counts: {
              openMissions: { n: 7 },
              overdueMissions: { n: 0 },
              heldMissions: { n: null, reason: 'failed' },
              unassignedMissions: { n: null, reason: 'role' },
              repliesToReview: { n: null, reason: 'failed' },
            },
          }),
        }
      : { json: answer('my') },
  );
  await views(page).getByRole('radio', { name: 'Team Operations' }).check();
  const counts = page.getByRole('list', { name: 'Team counts' });
  await expect(counts).toContainText('7Open missions');
  // A real zero stays a zero; an unreadable count is a dash with its reason.
  await expect(counts.getByRole('listitem').filter({ hasText: 'Overdue' })).toContainText('0');
  await expect(counts.getByRole('listitem').filter({ hasText: 'Held' })).toContainText(
    'Not available',
  );
  await expect(counts.getByRole('listitem').filter({ hasText: 'Held' })).toContainText(
    'It could not be read just now.',
  );
  await expect(counts.getByRole('listitem').filter({ hasText: 'No eligible owner' })).toContainText(
    'Your role cannot see this.',
  );
  await expect(page.getByRole('region', { name: 'Review', exact: true })).toContainText(
    'Not available. This list could not be read.',
  );
});

test('Business Overview passes the dashboard through; a role without it sees the reason and no money', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, (url) =>
    url.searchParams.get('view') === 'business'
      ? {
          json: answer('business', {
            business: { submitted: 12, qualified: 4, accepted: 3, completed: null, delayed: 2 },
          }),
        }
      : { json: answer('my') },
  );
  await views(page).getByRole('radio', { name: 'Business Overview' }).check();
  const list = page.getByRole('list', { name: 'Business Overview' });
  await expect(list).toContainText('12Submitted');
  await expect(list.getByRole('listitem').filter({ hasText: 'Completed' })).toContainText(
    'Not available',
  );
  await expect(page.locator('.ux-today')).not.toContainText(/\$|€|£/);
  await expect(page.getByText('Money stays in Money, in its original currencies.')).toBeVisible();
  // Denied: the viewer's answer.
  await page.unroute('**/api/team-today?*');
  await page.route('**/api/team-today?*', (route) =>
    route.fulfill({
      json: answer('business', {
        role: 'viewer',
        sources: {
          missions: ok,
          counts: ok,
          meetings: ok,
          operations: { state: 'unavailable', reason: 'role' },
        },
        business: null,
      }),
    }),
  );
  await views(page).getByRole('radio', { name: 'My Work' }).check();
  await views(page).getByRole('radio', { name: 'Business Overview' }).check();
  await expect(page.getByText('Your role cannot see this.')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Business Overview' })).toHaveCount(0);
});

test('a failed view is named with Try Again, and the retry reads it again', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  let attempts = 0;
  await open(page, (url) => {
    if (url.searchParams.get('view') !== 'team') return { json: answer('my') };
    attempts += 1;
    return attempts === 1
      ? { status: 503, json: { error: 'Sample' } }
      : { json: answer('team', { counts: { openMissions: { n: 5 } } }) };
  });
  await views(page).getByRole('radio', { name: 'Team Operations' }).check();
  await expect(page.getByText('This view could not be loaded.')).toBeVisible();
  await page.getByRole('button', { name: 'Try Again' }).first().click();
  await expect(page.getByRole('list', { name: 'Team counts' })).toContainText('5Open missions');
});

test('every view at 390, 768 and 1440 has no sideways scroll, 44 px targets and is axe clean', async ({
  page,
}) => {
  test.setTimeout(120000);
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page, (url) => ({
      json: answer(url.searchParams.get('view') ?? 'my', {
        counts: {
          openMissions: { n: 7 },
          overdueMissions: { n: 1 },
          heldMissions: { n: 1 },
          unassignedMissions: { n: 0 },
        },
        business: { submitted: 12, qualified: 4, accepted: 3, completed: 1, delayed: 2 },
      }),
    }));
    for (const [label, name] of [
      ['my', 'My Work'],
      ['team', 'Team Operations'],
      ['business', 'Business Overview'],
    ] as const) {
      await views(page).getByRole('radio', { name }).check();
      if (label === 'my') await page.getByRole('button', { name: 'Show Assigned Work' }).click();
      await expect(page.locator('.ux-today-view')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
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
      const violations = (
        await new AxeBuilder({ page })
          .include('.ux-today')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`);
      expect(violations, `axe ${label} at ${width}`).toEqual([]);
      await page.screenshot({ path: `${shots}/today-${label}-${width}.png`, fullPage: true });
    }
    await page.unrouteAll();
  }
});
