import { test, expect, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { startTodayFixture } from './team-today-fixture';

// The staff sidebar at laptop and phone heights, with the real stylesheets (the Today fixture): every row keeps a
// 44 px target, the phone drawer holds the five rows without scrolling (OV3-08) with the page behind inert and every
// focus ring in view, the icon rail keeps its choice across a reload, and nobody loses a route, a role rule or the
// drawer. (The Admin expander of Navigation v1 and its fit tests are gone with it.)
let fixture: Awaited<ReturnType<typeof startTodayFixture>>;
test.beforeAll(async () => {
  fixture = await startTodayFixture();
});
test.afterAll(async () => {
  await fixture.close();
});

type Options = {
  width: number;
  height: number;
  role?: string;
  hash?: string;
  collapsed?: boolean;
};

async function open(page: Page, options: Options) {
  const { width, height, role = 'owner', hash = '', collapsed = false } = options;
  await page.setViewportSize({ width, height });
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
  if (collapsed)
    await page.addInitScript(() =>
      window.localStorage.setItem('corridra.leftnav.collapsed', 'true'),
    );
  await page.goto(`${fixture.origin}/operator?owner=on&urls=on&role=${role}${hash}`);
  const sidebar = page.locator('#workspace-navigation');
  if (width < 1024) await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(sidebar).toBeVisible();
  // The pointer rests away from the sidebar so no row shows its hover fill.
  await page.mouse.move(Math.round(width * 0.7), Math.round(height * 0.5));
  return sidebar;
}

type Box = { top: number; bottom: number; left: number; right: number };
const boxOf = (locator: Locator): Promise<Box> =>
  locator.evaluate((el) => {
    const { top, bottom, left, right } = el.getBoundingClientRect();
    return { top, bottom, left, right };
  });

/** The focus ring is 3 px with a 2 px offset: 5 px of room inside the scroller keeps it uncut. */
const ring = 5;
const insideWithRing = (box: Box, area: Box) => ({
  top: box.top - area.top,
  bottom: area.bottom - box.bottom,
  left: box.left - area.left,
  right: area.right - box.right,
});

const collapseButton = (page: Page) => page.locator('.ux-leftnav-collapse');

test.describe('the phone drawer', () => {
  for (const [width, height] of [
    [768, 900],
    [390, 844],
  ] as const) {
    test(`keeps every target at 44 px at ${width}x${height}`, async ({ page }) => {
      await open(page, { width, height });
      const targets = await page.evaluate(() =>
        Array.from(document.querySelectorAll('#workspace-navigation a')).map(
          (el) => el.getBoundingClientRect().height,
        ),
      );
      // Today, Commercial Work, Network and Business (no applications in this fixture, so no Delegations row).
      expect(targets).toHaveLength(4);
      for (const height of targets) expect(height).toBeGreaterThanOrEqual(44);
    });
  }

  test('OV3-08 fits its own panel at 390x560 without scrolling and reaches Business, with the page behind inert', async ({
    page,
  }) => {
    await open(page, { width: 390, height: 560 });
    const panel = page.locator('.ux-leftnav-panel');
    expect(await panel.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(false);
    await expect(page.locator('.ux-leftnav-page')).toHaveJSProperty('inert', true);
    const last = page.locator('#workspace-navigation').getByRole('link', { name: 'Business' });
    for (let press = 0; press < 40; press += 1) {
      if (await last.evaluate((el) => el === document.activeElement)) break;
      await page.keyboard.press('Tab');
    }
    await expect(last).toBeFocused();
    const room = insideWithRing(await boxOf(last), await boxOf(panel));
    // The documented 5 px of room (a 3 px ring and its 2 px offset) is inside the panel on both sides.
    expect(room.top).toBeGreaterThanOrEqual(ring);
    expect(room.bottom).toBeGreaterThanOrEqual(ring);
    await page.keyboard.press('Escape');
    await expect(panel).toHaveAttribute('data-open', 'false');
    await expect(page.locator('[data-leftnav-opener]')).toBeFocused();
    await expect(page.locator('.ux-leftnav-page')).toHaveJSProperty('inert', false);
  });
});

test.describe('the icon rail', () => {
  test('the collapsed choice survives a reload', async ({ page }) => {
    await open(page, { width: 1440, height: 900 });
    await collapseButton(page).click();
    await expect(page.locator('.ux-leftnav-frame')).toHaveAttribute('data-collapsed', 'true');
    await page.reload();
    await expect(page.locator('.ux-leftnav-frame')).toHaveAttribute('data-collapsed', 'true');
    expect(
      await page.evaluate(() => window.localStorage.getItem('corridra.leftnav.collapsed')),
    ).toBe('true');
  });

  test('every icon is a full 44 px wide target and keeps its name', async ({ page }) => {
    await open(page, { width: 1440, height: 900, collapsed: true });
    const links = page.locator('#workspace-navigation a');
    for (const link of await links.all()) {
      const box = (await link.boundingBox())!;
      expect(Math.round(box.width)).toBeGreaterThanOrEqual(44);
      expect(Math.round(box.height)).toBeGreaterThanOrEqual(44);
      expect(await link.getAttribute('title')).toBeTruthy();
    }
  });
});

test.describe('roles that are not shown Routes and Settings', () => {
  test('an operator has no Routes and Settings or Team and Access in the menu; Business is there', async ({
    page,
  }) => {
    const sidebar = await open(page, { width: 1440, height: 900, role: 'operator' });
    await expect(sidebar.getByText('Routes and Settings')).toHaveCount(0);
    await expect(sidebar.getByText('Team and Access')).toHaveCount(0);
    await expect(sidebar.getByRole('link', { name: 'Business', exact: true })).toBeVisible();
  });
});

test.describe('axe on the sidebar', () => {
  const violations = async (page: Page) =>
    (
      await new AxeBuilder({ page })
        .include('#workspace-navigation')
        .withTags(['wcag2a', 'wcag2aa'])
        .analyze()
    ).violations.map((violation) => violation.id);

  test('has no violations at a short window', async ({ page }) => {
    await open(page, { width: 1440, height: 560 });
    expect(await violations(page)).toEqual([]);
  });

  test('has no violations in the open phone drawer', async ({ page }) => {
    await open(page, { width: 390, height: 560 });
    expect(await violations(page)).toEqual([]);
  });
});
