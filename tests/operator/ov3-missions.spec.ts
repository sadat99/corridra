import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { startOv3Fixture } from './ov3-room-fixture';

// Operator account v3, the Missions list: OV3-12 (Show pills and the three selects), OV3-13 (no owner, whose missions
// or date control; old addresses still apply), OV3-14 (no bulk assign on this page), OV3-15 (five columns) and
// OV3-32 (44 px targets, axe at 390 and 1440). The real Missions list is mounted on its own with the real
// stylesheets; the reads are answered by the test, which records what the page asked for.
let fixture: Awaited<ReturnType<typeof startOv3Fixture>>;
test.beforeAll(async () => {
  fixture = await startOv3Fixture('missions');
});
test.afterAll(async () => {
  await fixture.close();
});

const ana = '00000000-0000-4000-8000-0000000000c1';
const owners = [{ user_id: ana, role: 'operator', name: 'Sample Ana' }];
const row = (n: number, ownerId: string, status = 'ACTIVE') => ({
  id: `00000000-0000-4000-8000-0000000000d${n}`,
  status,
  version: 2,
  owner_id: ownerId,
  next_action: `Call buyer ${n}`,
  due_at: '2026-12-05T10:00:00Z',
  updated_at: '2026-11-20T10:00:00Z',
  reason: 'Sample',
  brief: { company: `Sample Company ${n}`, objective: 'Source suppliers', market: 'Market' },
  route_label: null,
  country_code: null,
  target_profile: 'Sample',
});

async function open(page: Page, query = '', role = 'owner', rows = [row(1, ana), row(2, 'gone')]) {
  const asked: URLSearchParams[] = [];
  await page.route('**/api/**', (route) =>
    route.fulfill({ status: 404, json: { error: 'Not here' } }),
  );
  await page.route('**/api/team-work/flags', (route) =>
    route.fulfill({ json: { missionsV2: true } }),
  );
  await page.route('**/api/workspace/mission-catalogue?*', (route) =>
    route.fulfill({ json: { routes: [], packs: [] } }),
  );
  await page.route('**/api/workspace/missions?*', (route) => {
    asked.push(new URL(route.request().url()).searchParams);
    return route.fulfill({
      json: { role, total: rows.length, missions: rows, owners, history: [], replies: [] },
    });
  });
  await page.goto(`${fixture.origin}${query || '/'}`);
  await expect(page.getByText(/\d+ matching missions/)).toBeVisible();
  return asked;
}
const last = (asked: URLSearchParams[]) => asked[asked.length - 1]!;
const pill = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });
const sent = (q: URLSearchParams) =>
  [q.get('filter'), q.get('mine'), q.get('unassigned'), q.get('stage')].join('|');

test('OV3-12: the Show pills are My missions, All, Unassigned, Overdue, Closed, in that order, and All is chosen first', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  const group = page.getByRole('group', { name: 'Show' });
  await expect(group.getByRole('radio')).toHaveCount(5);
  await expect(group.locator('label')).toHaveText([
    'My missions',
    'All',
    'Unassigned',
    'Overdue',
    'Closed',
  ]);
  await expect(pill(page, 'All')).toBeChecked();
});

test('OV3-12: each Show pill filters in one tap with the server parameters it maps to', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const asked = await open(page);
  expect(sent(last(asked))).toBe('open|||');
  const taps: [string, string, string][] = [
    ['My missions', 'open|yes||', 'scope=mine'],
    ['Unassigned', 'open||yes|', 'scope=unassigned'],
    ['Overdue', 'overdue|||', 'show=overdue'],
    ['Closed', 'all|||CLOSED', 'stage=CLOSED'],
    ['All', 'open|||', ''],
  ];
  for (const [name, params, address] of taps) {
    await pill(page, name).check();
    await expect.poll(() => sent(last(asked)), name).toBe(params);
    await expect(pill(page, name)).toBeChecked();
    if (address) await expect(page).toHaveURL(new RegExp(address));
  }
  // The last tap leaves nothing in the address.
  await expect.poll(() => new URL(page.url()).search).toBe('');
});

test('OV3-12: Closed shows completed missions only, and a finished stage in the Stage select widens the list', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const asked = await open(page);
  // Cancelled stays reachable from Stage; no pill is chosen for it, and Closed is chosen only for Closed.
  await page.getByRole('combobox', { name: 'Stage', exact: true }).selectOption('CANCELLED');
  await expect.poll(() => sent(last(asked))).toBe('all|||CANCELLED');
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Stage', exact: true }).selectOption('CLOSED');
  await expect(pill(page, 'Closed')).toBeChecked();
  // A pill that needs the open list takes the finished stage away instead of asking for nothing.
  await pill(page, 'Overdue').check();
  await expect.poll(() => sent(last(asked))).toBe('overdue|||');
  await expect(page.getByRole('combobox', { name: 'Stage', exact: true })).toHaveValue('');
});

test('OV3-12: Type, Stage and Route are three labelled selects on one line beside the pills', async ({
  page,
}) => {
  for (const width of [768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    const boxes = [];
    for (const name of ['Type', 'Stage', 'Route'])
      boxes.push(await page.getByRole('combobox', { name, exact: true }).boundingBox());
    const [type, stage, route] = boxes;
    expect(type && stage && route, `all three drawn at ${width}`).toBeTruthy();
    // One line: the three tops agree, left to right in the order Type, Stage, Route.
    expect(Math.abs(type!.y - stage!.y), `Type and Stage at ${width}`).toBeLessThan(2);
    expect(Math.abs(stage!.y - route!.y), `Stage and Route at ${width}`).toBeLessThan(2);
    expect(type!.x).toBeLessThan(stage!.x);
    expect(stage!.x).toBeLessThan(route!.x);
    await page.unrouteAll();
  }
});

test('OV3-12: Type lists the existing job list, Stage the stages and each select filters at once', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const asked = await open(page);
  const type = page.getByRole('combobox', { name: 'Type', exact: true });
  await expect(type.locator('option').first()).toHaveText('All types');
  expect(await type.locator('option').count()).toBeGreaterThan(1);
  await type.selectOption({ index: 1 });
  await expect.poll(() => last(asked).get('job')).not.toBe('');
  await page.getByRole('combobox', { name: 'Stage', exact: true }).selectOption('QUALIFICATION');
  await expect.poll(() => last(asked).get('stage')).toBe('QUALIFICATION');
});

test('OV3-12: on a phone Type, Stage and Route sit in a closed fold that says how many are chosen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const fold = page.locator('details.missions-selects');
  await expect(fold).not.toHaveAttribute('open', '');
  await expect(fold.locator('summary')).toHaveText('Type, Stage and Route');
  await fold.locator('summary').click();
  await page.getByRole('combobox', { name: 'Stage', exact: true }).selectOption('ACTIVE');
  await expect(fold.locator('summary')).toHaveText('Type, Stage and Route (1 chosen)');
});

test('ADR-099: the five focus views are a pill row on a desktop and a closed fold on a phone, with the same buttons', async ({
  page,
}) => {
  const labels = [
    'Awaiting qualification',
    'China sourcing',
    'China machinery',
    'Spain buyer access',
    'Delegation portfolio',
  ];
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  const group = page.getByRole('group', { name: 'Mission focus views' });
  await expect(group.getByRole('button')).toHaveText(labels);
  await expect(group.getByRole('button').first()).toBeVisible();
  await expect(page.locator('details.mission-focus > summary')).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  const fold = page.locator('details.mission-focus');
  await expect(fold).not.toHaveAttribute('open', '');
  await expect(fold.locator('summary')).toHaveText('Focus views');
  await expect(group.getByRole('button').first()).toBeHidden();
  await fold.locator('summary').click();
  await expect(group.getByRole('button')).toHaveText(labels);
});

test('ADR-099: a focus view sets its filter and the page names nothing it does not show', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const asked = await open(page);
  await page
    .getByRole('group', { name: 'Mission focus views' })
    .getByRole('button', { name: 'Awaiting qualification' })
    .click();
  await expect.poll(() => last(asked).get('stage')).toBe('QUALIFICATION');
  await expect(page.getByRole('combobox', { name: 'Stage', exact: true })).toHaveValue(
    'QUALIFICATION',
  );
});

test('ADR-099: the Show pills wrap inside their own track and nothing scrolls sideways at 390', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const fits = await page.evaluate(() => {
    const row = document.querySelector<HTMLElement>('.missions-toolbar .ux-segments-row')!;
    const edge = document.documentElement.clientWidth;
    return {
      page: document.documentElement.scrollWidth <= edge,
      track: row.scrollWidth <= row.clientWidth + 1,
      inside: Array.from(row.querySelectorAll('label')).every(
        (l) => l.getBoundingClientRect().right <= edge,
      ),
    };
  });
  expect(fits).toEqual({ page: true, track: true, inside: true });
});

test('OV3-13: no Owner, Whose missions or Not updated since control is drawn, and no old Show missions select', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  for (const name of [
    'Owner',
    'Filter by owner',
    'Whose missions',
    'Not updated since',
    'Show missions',
  ]) {
    await expect(page.getByRole('combobox', { name, exact: true }), name).toHaveCount(0);
    await expect(page.getByRole('textbox', { name, exact: true }), name).toHaveCount(0);
  }
  await expect(page.getByText('YYYY-MM-DD')).toHaveCount(0);
  await expect(page.getByRole('combobox')).toHaveCount(3);
});

test('OV3-13: an old address with owner, since or show=stale still applies and is named in one quiet line with Clear Filter', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const query = `/?owner=${ana}&since=2026-11-25&show=stale`;
  const asked = await open(page, query);
  expect(last(asked).get('owner')).toBe(ana);
  expect(last(asked).get('updatedBefore')).toBe('2026-11-25');
  expect(last(asked).get('filter')).toBe('stale');
  const line = page.locator('[data-also-filtered]');
  await expect(line).toHaveCount(1);
  await expect(line).toContainText('Also filtered by:');
  await expect(line).toContainText('Owner Sample Ana');
  await expect(line).toContainText('Not updated since 2026-11-25');
  await expect(line).toContainText('No update in 7+ days.');
  await line.getByRole('button', { name: 'Clear Filter' }).click();
  await expect(line).toHaveCount(0);
  await expect.poll(() => last(asked).get('owner')).toBe('');
  expect(last(asked).get('updatedBefore')).toBeNull();
  expect(last(asked).get('filter')).toBe('open');
  await expect.poll(() => new URL(page.url()).search).toBe('');
});

test('OV3-13: a plain list says nothing about filters it does not have', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await expect(page.locator('[data-also-filtered]')).toHaveCount(0);
  await pill(page, 'My missions').check();
  await expect(page.locator('[data-also-filtered]')).toHaveCount(0);
});

test('OV3-14: the Missions page has no Assign Missions button for an owner, an admin or an operator', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const role of ['owner', 'admin', 'operator']) {
    await open(page, '', role);
    await expect(page.getByRole('button', { name: 'Assign Missions' }), role).toHaveCount(0);
    await expect(page.getByText('Assign Missions'), role).toHaveCount(0);
    await expect(page.getByText(/Assign owners/i), role).toHaveCount(0);
    await page.unrouteAll();
  }
});

test('OV3-15: the table columns are exactly Request, Route, Stage, Due, Owner and Next Action', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  const table = page.getByRole('table', { name: 'Missions' });
  await expect(table.getByRole('columnheader')).toHaveText([
    'Request',
    'Route',
    'Stage',
    'Due',
    'Owner and Next Action',
  ]);
  const first = table.locator('[data-mission-row]').first();
  await expect(first.getByRole('rowheader')).toContainText('Sample Company 1');
  await expect(first.getByRole('cell')).toHaveCount(4);
  // The owner is the first line of the last cell and the next action sits under it.
  const last = first.getByRole('cell').last();
  await expect(last).toContainText('Sample Ana');
  await expect(last).toContainText('Call buyer 1');
  await expect(first.getByRole('cell').nth(2)).toContainText('Dec');
});

test('OV3-15: a phone draws each mission as a card and the last value is named Owner and Next Action', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const cells = page.locator('[data-mission-row]').first().getByRole('cell');
  await expect(cells).toHaveCount(4);
  await expect(cells.nth(0)).toHaveAttribute('data-label', 'Route');
  await expect(cells.nth(1)).toHaveAttribute('data-label', 'Stage');
  await expect(cells.nth(2)).toHaveAttribute('data-label', 'Due');
  await expect(cells.nth(3)).toHaveAttribute('data-label', 'Owner and Next Action');
  // Cards, not a sideways table.
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
  expect(
    await page.evaluate(() => getComputedStyle(document.querySelector('tbody tr')!).display),
  ).toBe('grid');
});

for (const width of [390, 1440])
  test(`OV3-32: the Missions toolbar and rows have 44 px targets and no axe violation at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    if (width < 700) await page.getByText(/^Type, Stage and Route/).click();
    const small = await page.evaluate(() =>
      Array.from(
        document.querySelectorAll(
          '.missions-toolbar label.ux-segment, .missions-toolbar select, .missions-toolbar button, .mission-queue a',
        ),
      )
        .filter((e) => (e as HTMLElement).offsetParent !== null)
        .filter((e) => e.getBoundingClientRect().height < 43.99)
        .map((e) => `${e.tagName}.${e.className} ${e.getBoundingClientRect().height}`),
    );
    expect(small, 'targets under 44 px').toEqual([]);
    // No primary action competes on a list: the page has no cobalt button.
    await expect(page.locator('.missions-home .primary-link:visible')).toHaveCount(0);
    const violations = (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`);
    expect(violations, `axe at ${width}`).toEqual([]);
  });
