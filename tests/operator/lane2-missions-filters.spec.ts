import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';
import { startLane2Fixture } from './lane2-fixture';

// Option D Lane 2, S02: the Missions filters the server supports (whose missions, not updated since, plus the
// stage, route, type and show filters that were there). The real Missions list is mounted; the read is answered
// by the test, which records what the page asked for. Filters ride in the address.
let fixture: Awaited<ReturnType<typeof startLane2Fixture>>;
const shots = process.env.LANE2_SHOTS ?? '.cache/lane2-missions';
test.beforeAll(async () => {
  mkdirSync(shots, { recursive: true });
  fixture = await startLane2Fixture('missions');
});
test.afterAll(async () => {
  await fixture.close();
});

const owners = [
  { user_id: '00000000-0000-4000-8000-0000000000c1', role: 'operator', name: 'Sample Ana' },
];
const mission = (n: number, ownerId: string) => ({
  id: `00000000-0000-4000-8000-0000000000d${n}`,
  status: 'ACTIVE',
  version: 2,
  owner_id: ownerId,
  next_action: 'Call the buyer',
  due_at: '2026-12-05T10:00:00Z',
  updated_at: '2026-11-20T10:00:00Z',
  reason: 'Sample',
  brief: { company: `Sample Company ${n}`, objective: 'Source suppliers', market: 'China' },
  route_label: 'BD to CN',
  country_code: 'CN',
  target_profile: 'Sample',
});

async function open(page: Page, query = '') {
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
    const params = new URL(route.request().url()).searchParams;
    asked.push(params);
    const mine = params.get('mine') === 'yes';
    const unassigned = params.get('unassigned') === 'yes';
    const rows = unassigned
      ? [mission(3, 'gone')]
      : mine
        ? [mission(1, owners[0]!.user_id)]
        : [mission(1, owners[0]!.user_id), mission(2, owners[0]!.user_id), mission(3, 'gone')];
    return route.fulfill({
      json: {
        role: 'operator',
        total: rows.length,
        missions: rows,
        owners,
        history: [],
        replies: [],
      },
    });
  });
  await page.goto(`${fixture.origin}${query || '/'}`);
  await expect(page.getByText(/\d+ matching missions/)).toBeVisible();
  return asked;
}
const last = (asked: URLSearchParams[]) => asked[asked.length - 1]!;

test('My missions asks the server for mine, shows the count of that answer and keeps the filter in the address', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const asked = await open(page);
  await expect(page.getByText('3 matching missions')).toBeVisible();
  await page.getByRole('combobox', { name: 'Whose missions' }).selectOption('mine');
  await expect.poll(() => last(asked).get('mine')).toBe('yes');
  await expect(page.getByText('1 matching missions')).toBeVisible();
  await expect(page).toHaveURL(/[?&]scope=mine/);
  // Reload and back: the address alone restores the filter and the asked list.
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Whose missions' })).toHaveValue('mine');
  await expect.poll(() => last(asked).get('mine')).toBe('yes');
});

test('No eligible owner, overdue, a stage and a date combine, and clearing them leaves no filter behind', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const asked = await open(page);
  await page.getByRole('combobox', { name: 'Whose missions' }).selectOption('unassigned');
  await page.getByRole('combobox', { name: 'Show missions', exact: true }).selectOption('overdue');
  await page.getByLabel('Filter by stage').selectOption('ACTIVE');
  await page.getByLabel('Not updated since').fill('2026-11-25');
  await expect
    .poll(() => {
      const q = last(asked);
      return [q.get('unassigned'), q.get('filter'), q.get('stage'), q.get('updatedBefore')].join(
        '|',
      );
    })
    .toBe('yes|overdue|ACTIVE|2026-11-25');
  await expect(page.getByText('1 matching missions')).toBeVisible();
  await expect(page).toHaveURL(/scope=unassigned/);
  await expect(page).toHaveURL(/show=overdue/);
  await expect(page).toHaveURL(/since=2026-11-25/);
  // A shared link opens with all of it applied.
  const link = page.url();
  await page.unrouteAll();
  const again = await open(page, link.slice(link.indexOf('/?')));
  await expect.poll(() => last(again).get('unassigned')).toBe('yes');
  await expect(page.getByLabel('Not updated since')).toHaveValue('2026-11-25');
  // Back to the defaults: nothing is left in the address.
  await page.getByRole('combobox', { name: 'Whose missions' }).selectOption('');
  await page.getByRole('combobox', { name: 'Show missions', exact: true }).selectOption('open');
  await page.getByLabel('Filter by stage').selectOption('');
  await page.getByLabel('Not updated since').fill('');
  await expect.poll(() => new URL(page.url()).search).toBe('');
});

test('a malformed address value is ignored rather than sent to the server', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const asked = await open(page, '/?scope=everything&since=yesterday&show=drop');
  await expect(page.getByRole('combobox', { name: 'Whose missions' })).toHaveValue('');
  await expect(page.getByLabel('Not updated since')).toHaveValue('');
  expect(last(asked).get('mine')).toBeNull();
  expect(last(asked).get('updatedBefore')).toBeNull();
  expect(last(asked).get('filter')).toBe('open');
});

const good = {
  route: '00000000-0000-4000-8000-0000000000e1',
  owner: '00000000-0000-4000-8000-0000000000c1',
  job: 'sourcing',
  stage: 'ACTIVE',
};
for (const [key, bad] of [
  ['route', 'not-a-route'],
  ['job', 'Bad Job!'],
  ['owner', '12345'],
  ['stage', 'EVERYTHING'],
] as const)
  test(`a malformed ${key} in the address is dropped, the other filters stay, and the list still loads`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const others = Object.entries(good).filter(([name]) => name !== key);
    const query = new URLSearchParams([...others, [key, bad]]);
    const asked = await open(page, `/?${query}`);
    await expect(page.getByText(/\d+ matching missions/)).toBeVisible();
    // The bad value was never sent; the good ones were.
    expect(last(asked).get(key) ?? '').toBe('');
    for (const [name, value] of others) expect(last(asked).get(name), name).toBe(value);
    // And the address no longer carries it.
    expect(new URL(page.url()).searchParams.get(key)).toBeNull();
  });

test('every good filter in the address is sent as it is', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const asked = await open(page, `/?${new URLSearchParams(good)}`);
  for (const [name, value] of Object.entries(good)) expect(last(asked).get(name), name).toBe(value);
});

test('the filters at 320, 390, 768, 1024, 1440 and 1920: no sideways scroll, axe clean; 200% text at 320', async ({
  page,
}) => {
  test.setTimeout(240000);
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    await page.evaluate(() => document.fonts.ready);
    if (width < 700) {
      const fold = page.getByText('Filters', { exact: true });
      if (await fold.count()) await fold.first().click();
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      `sideways at ${width}`,
    ).toBeLessThanOrEqual(0);
    const violations = (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`);
    expect(violations, `axe at ${width}`).toEqual([]);
    if ([390, 768, 1440].includes(width))
      await page.screenshot({ path: `${shots}/missions-${width}.png`, fullPage: true });
    if (width === 320) {
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      const wide = await page.evaluate(() =>
        Array.from(document.querySelectorAll('.missions-filters *'))
          .filter((e) => (e as HTMLElement).offsetParent !== null)
          .filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1)
          .map((e) => `${e.tagName}.${e.getAttribute('class') ?? ''}`),
      );
      expect(wide, 'the filters are wider than the window at 200% text').toEqual([]);
    }
    await page.unrouteAll();
  }
});

test('the date box is plain text with a format hint: half a date is not used, one Tab leaves it, a real date is', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const asked = await open(page);
  const box = page.getByLabel('Not updated since');
  await box.fill('2026-11');
  await expect(page.getByText(/Write a whole date as year, month, day/)).toBeVisible();
  await expect(box).toHaveAttribute('aria-invalid', 'true');
  expect(last(asked).get('updatedBefore')).toBeNull();
  await box.fill('2026-02-31');
  expect(last(asked).get('updatedBefore')).toBeNull();
  await box.fill('2026-11-25');
  await expect.poll(() => last(asked).get('updatedBefore')).toBe('2026-11-25');
  await expect(
    page.getByText('Write the date as year, month, day, for example 2026-11-25.'),
  ).toBeVisible();
  // One Tab moves to the next control; focus is not kept by the date box.
  await box.focus();
  await page.keyboard.press('Tab');
  await expect(box).not.toBeFocused();
});
