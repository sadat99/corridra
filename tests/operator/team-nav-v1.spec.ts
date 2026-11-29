import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { fixtureTenant, startTodayFixture } from './team-today-fixture';

// The staff shell (Operator OS Option D; the file keeps the name of the Navigation v1 spec it replaced): the real
// sidebar and the segment strip, bundled with the real stylesheets (the Today fixture), at 320, 390, 768, 1024, 1280
// and 1440, for an owner and for an operator (no Routes & Settings, the Authenticator in the account menu). Guards:
// icon and text contrast on the navy bar in every state and in the collapsed rail, the strip wrapping at 320 with
// 44 px targets and no sideways scroll, no Navigation v1 sidebar, second level or pins, and the account menu.
let fixture: Awaited<ReturnType<typeof startTodayFixture>>;
test.beforeAll(async () => {
  fixture = await startTodayFixture();
});
test.afterAll(async () => {
  await fixture.close();
});

async function open(
  page: Page,
  role: string,
  hash = '',
  width = 1280,
  missionsV2 = true,
  urls = true,
) {
  await page.setViewportSize({ width, height: 900 });
  await page.route('**/api/**', (route) =>
    route.fulfill({ status: 404, json: { error: 'Not part of this fixture' } }),
  );
  await page.route('**/api/team-work/flags', (route) => route.fulfill({ json: { missionsV2 } }));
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
  await page.goto(`${fixture.origin}/operator?owner=on&urls=${urls ? 'on' : 'off'}${hash}`);
  const sidebar = page.locator('#workspace-navigation');
  if (width < 1024) await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(sidebar).toBeVisible();
  return sidebar;
}

/** Contrast ratio of the element's text colour against its own or inherited background. */
async function contrast(page: Page, selector: string) {
  return page.evaluate((sel) => {
    const parse = (value: string) => (value.match(/[\d.]+/g) ?? []).map(Number);
    const luminance = ([r = 0, g = 0, b = 0]: number[]) => {
      const channel = (c: number) => {
        const v = c / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    };
    const el = document.querySelector(sel) as HTMLElement;
    let background = el;
    let bg = parse(getComputedStyle(background).backgroundColor);
    while ((bg.length < 3 || (bg[3] ?? 1) === 0) && background.parentElement) {
      background = background.parentElement;
      bg = parse(getComputedStyle(background).backgroundColor);
    }
    const icon = el.querySelector('svg') ?? el;
    const fg = parse(getComputedStyle(icon).color);
    const [a, b] = [luminance(fg), luminance(bg)];
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }, selector);
}

test('the navy bar keeps white text and icons in every state, and in the collapsed rail (1024, 1280, 1440)', async ({
  page,
}) => {
  for (const width of [1024, 1280, 1440]) {
    const sidebar = await open(page, 'owner', '#workspace-missions', width);
    await expect(
      sidebar.getByRole('link', { name: 'Missions', exact: true }).first(),
    ).toHaveAttribute('aria-current', 'page');
    // Current item, a plain item, a hovered item, an Admin summary: at least 3:1 for icons, 4.5:1 for text.
    const selectors = [
      '#workspace-navigation a[aria-current]',
      '#workspace-navigation a:not([aria-current])',
    ];
    for (const selector of selectors)
      expect(await contrast(page, selector), `${width} ${selector}`).toBeGreaterThanOrEqual(4.5);
    // The group headings are mixed colours (color-mix), so they are read through a canvas.
    const headingRatio = await page.evaluate(() => {
      const heading = document.querySelector('#workspace-navigation .ux-team-menu-heading')!;
      const read = (css: string) => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const context = canvas.getContext('2d')!;
        context.fillStyle = css;
        context.fillRect(0, 0, 1, 1);
        return Array.from(context.getImageData(0, 0, 1, 1).data.slice(0, 3));
      };
      const channel = (c: number) => {
        const v = c / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      };
      const lum = ([r = 0, g = 0, b = 0]: number[]) =>
        0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
      const nav = document.querySelector('#workspace-navigation')!;
      const [a, b] = [
        lum(read(getComputedStyle(heading).color)),
        lum(read(getComputedStyle(nav).backgroundColor)),
      ];
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    });
    expect(headingRatio, `${width} group headings`).toBeGreaterThanOrEqual(4.5);
    await sidebar.getByRole('link', { name: 'Companies', exact: true }).hover();
    expect(
      await contrast(page, '#workspace-navigation a:hover'),
      `${width} hover`,
    ).toBeGreaterThanOrEqual(4.5);
    // The collapsed rail: names are hidden, icons remain and must be as visible.
    if ((await page.locator('.ux-leftnav-frame').getAttribute('data-collapsed')) !== 'true')
      await page.locator('.ux-leftnav-collapse').click();
    await expect(page.locator('.ux-leftnav-frame')).toHaveAttribute('data-collapsed', 'true');
    for (const selector of selectors)
      expect(await contrast(page, selector), `${width} rail ${selector}`).toBeGreaterThanOrEqual(
        4.5,
      );
    // Every link keeps its name as a tooltip.
    for (const title of await sidebar
      .locator('a')
      .evaluateAll((els) => els.map((el) => el.getAttribute('title'))))
      expect(title).toBeTruthy();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.evaluate(() => localStorage.clear());
  }
});

test('the segment strip wraps, keeps 44 px targets and never scrolls sideways (320, 390, 768, 1024, 1440)', async ({
  page,
}) => {
  for (const width of [320, 390, 768, 1024, 1440]) {
    await open(page, 'owner', '#workspace-research', width);
    // Close the drawer on a phone so the strip is in view.
    if (width < 1024) await page.keyboard.press('Escape');
    const row = page.getByRole('navigation', { name: 'Companies pages' });
    await expect(row).toBeVisible();
    for (const name of ['Companies', 'Sources and Claims', 'Evidence Review'])
      await expect(row.getByRole('link', { name, exact: true })).toBeVisible();
    const boxes = await row
      .locator('a')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect()));
    for (const box of boxes) {
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.right).toBeLessThanOrEqual(width + 1);
      expect(box.left).toBeGreaterThanOrEqual(-1);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      `${width} sideways`,
    ).toBe(true);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  }
});

test('there is no Navigation v1 sidebar, second level or pinned queue, and an owner has the Business rows; axe is clean', async ({
  page,
}) => {
  const sidebar = await open(page, 'owner', '#workspace-settings');
  await expect(sidebar).toHaveAttribute('data-menu', 'staff');
  await expect(
    page.locator('details.ux-team-group, nav.ux-team-second, .ux-team-pins'),
  ).toHaveCount(0);
  for (const name of ['Routes & Settings', 'Team & Access', 'System Status', 'All Tools'])
    await expect(sidebar.getByRole('link', { name, exact: true })).toBeVisible();
  // The places inside Routes & Settings are the segments under the page title.
  const row = page.getByRole('navigation', { name: 'Routes & Settings pages' });
  for (const name of ['Routes & Settings', 'Control Center', 'Owner Controls'])
    await expect(row.getByRole('link', { name, exact: true })).toBeVisible();
  const axe = await new AxeBuilder({ page })
    .include('#workspace-navigation')
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
  const axeRow = await new AxeBuilder({ page })
    .include('.ux-desk-segments')
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  expect(axeRow.violations.map((v) => v.id)).toEqual([]);
});

test('an operator has no Routes & Settings, finds only the Authenticator in the account menu, and keeps the daily items', async ({
  page,
}) => {
  // Health and Readiness are for owner and admin only (owner ruling, 25 Nov 2026; KI-40 superseded).
  const sidebar = await open(page, 'operator', '#workspace-authenticator');
  await expect(sidebar.getByRole('link', { name: 'Routes & Settings', exact: true })).toHaveCount(
    0,
  );
  for (const name of ['Today', 'Missions', 'Companies', 'Meetings', 'Money', 'All Tools'])
    await expect(sidebar.getByRole('link', { name, exact: true })).toBeVisible();
  // No sidebar item claims the Authenticator page; the account menu carries it.
  await expect(sidebar.locator('[aria-current]')).toHaveCount(0);
  const menu = page.locator('header.ux-app-header').getByRole('button', { name: 'Account menu' });
  await menu.click();
  for (const name of ['Authenticator', 'Sign Out'])
    await expect(page.getByRole('menuitem', { name, exact: true })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Authenticator', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  // Nothing an operator may not open is offered, Health and Readiness included.
  for (const name of ['Health', 'Readiness', 'Audit', 'Team & Access', 'Settings'])
    await expect(page.getByRole('menuitem', { name, exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  const axe = await new AxeBuilder({ page })
    .include('#workspace-navigation')
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
});

test('a mission hit opens the mission page when mission pages are on and the Missions section when they are off', async ({
  page,
}) => {
  for (const missionsV2 of [true, false]) {
    await open(page, 'owner', '', 1280, missionsV2);
    await page.route('**/api/workspace/search?*', (route) =>
      route.fulfill({
        json: {
          missions: [
            {
              id: '00000000-0000-4000-8000-000000000042',
              label: 'Invented Towels Ltd',
              detail: 'Source suppliers · China',
            },
          ],
          companies: [],
          denied: [],
          partial: [],
        },
      }),
    );
    await page.keyboard.press('Control+k');
    const dialog = page.getByRole('dialog', { name: 'Search missions, companies and actions' });
    await dialog.getByRole('combobox').fill('Invented');
    const hit = dialog.getByRole('option', { name: /Invented Towels Ltd/ });
    await expect(hit).toBeVisible();
    const href = await hit.getAttribute('href');
    if (missionsV2)
      expect(href).toBe(
        `/operator/missions/00000000-0000-4000-8000-000000000042?workspace=${fixtureTenant}`,
      );
    else {
      expect(href).toBe(`/operator/missions?workspace=${fixtureTenant}`);
      await expect(hit).toContainText('Opens Missions');
    }
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  }
});

test('the keyboard keeps the selected option in view in a long list (Actions)', async ({
  page,
}) => {
  await open(page, 'owner', '#workspace-missions');
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog', { name: 'Search missions, companies and actions' });
  await dialog.getByRole('button', { name: 'Actions', exact: true }).click();
  await dialog.getByRole('combobox').focus();
  const options = dialog.getByRole('option');
  expect(await options.count()).toBeGreaterThan(12);
  for (let step = 0; step < 14; step++) await page.keyboard.press('ArrowDown');
  const selected = dialog.locator('[role="option"][aria-selected="true"]');
  await expect(selected).toHaveCount(1);
  const [item, list] = await Promise.all([
    selected.boundingBox(),
    dialog.getByRole('listbox').boundingBox(),
  ]);
  expect(item!.y).toBeGreaterThanOrEqual(list!.y - 1);
  expect(item!.y + item!.height).toBeLessThanOrEqual(list!.y + list!.height + 1);
});

test('an owner finds only the Authenticator in the avatar menu, with Health and Readiness in System Status', async ({
  page,
}) => {
  await open(page, 'owner', '#workspace-authenticator');
  const menu = page.locator('header.ux-app-header').getByRole('button', { name: 'Account menu' });
  await menu.click();
  await expect(page.getByRole('menuitem', { name: 'Authenticator', exact: true })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Health', exact: true })).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: 'Sign Out', exact: true })).toBeVisible();
});

test('choosing the Authenticator from the Account menu switches the section, with section addresses off', async ({
  page,
}) => {
  // With the address switch off the menu links are `#` addresses: a plain anchor changes the hash and the workspace
  // switches section (a router link to the same page would change the address and leave the old section on screen).
  // The switch-on case needs the real router and is in the verification spec ws-e/team-shell.
  await open(page, 'operator', '#workspace-missions', 1280, true, false);
  const menu = page.locator('header.ux-app-header').getByRole('button', { name: 'Account menu' });
  await expect(page.locator('#workspace-missions')).toBeVisible();
  await menu.click();
  // Health and Readiness are for owner and admin only: an operator's menu does not offer them.
  await expect(page.getByRole('menuitem', { name: 'Health', exact: true })).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Authenticator', exact: true }).click();
  await expect(page.locator('#workspace-authenticator')).toBeVisible();
  await expect(page.locator('#workspace-missions')).toHaveCount(0);
  await menu.click();
  await expect(page.getByRole('menuitem', { name: 'Authenticator', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('an owner moves from Health in System Status to the Authenticator in the Account menu, with section addresses off', async ({
  page,
}) => {
  // Two places, one workspace: Health is a segment of System Status (owner and admin only), the Authenticator is in
  // the account menu. Each `#` address must switch the section in view and leave the one before it off the screen.
  const sidebar = await open(page, 'owner', '#workspace-missions', 1280, true, false);
  await expect(page.locator('#workspace-missions')).toBeVisible();
  await sidebar.getByRole('link', { name: 'System Status', exact: true }).click();
  await expect(page.locator('#workspace-operations')).toBeVisible();
  await page
    .getByRole('navigation', { name: 'System Status pages' })
    .getByRole('link', { name: 'Health', exact: true })
    .click();
  await expect(page.locator('#ops-health')).toBeVisible();
  await expect(page.locator('#workspace-missions')).toHaveCount(0);
  const menu = page.locator('header.ux-app-header').getByRole('button', { name: 'Account menu' });
  await menu.click();
  await page.getByRole('menuitem', { name: 'Authenticator', exact: true }).click();
  await expect(page.locator('#workspace-authenticator')).toBeVisible();
  await expect(page.locator('#ops-health')).toHaveCount(0);
  await menu.click();
  await expect(page.getByRole('menuitem', { name: 'Authenticator', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('the team inbox panel offers no Mark All Read and asks for no server count, because the staff inbox cannot answer either', async ({
  page,
}) => {
  // The staff route lists items and marks one read; it has no bulk call and no count. A full list of unread items is
  // the case that made the grouped panel offer both. Opening one item still marks that one read.
  const unread = Array.from({ length: 30 }, (_, index) => ({
    id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
    type: 'REPLY_POSTED',
    payload: { title: `Reply ${index + 1}` },
    readAt: null,
    createdAt: '2026-11-03T11:00:00Z',
  }));
  const asked: string[] = [];
  await open(page, 'operator');
  await page.route('**/api/notifications?*', (route) => {
    asked.push(route.request().method() + ' ' + route.request().url());
    return route.fulfill({ json: unread });
  });
  await page.reload();
  const header = page.locator('header.ux-app-header');
  await header.getByRole('button', { name: 'Notifications', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Notifications' })).toBeVisible();
  await expect(page.getByText('Reply 1', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mark All Read' })).toHaveCount(0);
  expect(asked.filter((entry) => entry.includes('count=1'))).toEqual([]);
  expect(asked.filter((entry) => !entry.startsWith('GET '))).toEqual([]);
});

// Keep the fixture id referenced so a rename of the tenant fails here and not silently.
test('the fixture workspace id is the one the team shell reads', () => {
  expect(fixtureTenant).toMatch(/^[0-9a-f-]{36}$/);
});
