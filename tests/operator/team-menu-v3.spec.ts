import { mkdirSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { fixtureTenant, startMenuFixture } from './team-menu-v3-fixture';

// The operator v3 staff menu in a browser, with the real stylesheets (the menu fixture): five rows of plain links
// (Today, Work, Delegations, Network, Business), no heading, no foot, no workspace switch, no expander and
// no number; the bar is navy to the window's edge and scrolls with the page; each role sees only the rows it may
// open; the icon rail and the phone drawer keep working; and the same menu is drawn whatever the team desk switch
// says (it no longer chooses the menu). OV3-01 and OV3-02 carry the new rules; the case ids are in the test names.
let fixture: Awaited<ReturnType<typeof startMenuFixture>>;
test.beforeAll(async () => {
  fixture = await startMenuFixture();
});
test.afterAll(async () => {
  await fixture.close();
});

const widths = [320, 390, 768, 1024, 1440, 1920] as const;
// Screenshots are written only when asked for (D3_SHOTS=1), into the untracked work/ folder.
const shots = process.env.D3_SHOTS ? 'work/d3/' : null;
if (shots) mkdirSync(shots, { recursive: true });

async function open(
  page: Page,
  query: string,
  size: { width: number; height?: number } = { width: 1440 },
  path = '/operator',
) {
  await page.setViewportSize({ width: size.width, height: size.height ?? 900 });
  const [address = '', hash] = path.split('#') as [string, string | undefined];
  await page.goto(
    `${fixture.origin}${address}${address.includes('?') ? '&' : '?'}${query}${hash === undefined ? '' : '#' + hash}`,
  );
  const sidebar = page.locator('#workspace-navigation');
  if (size.width < 1024) await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(sidebar).toBeVisible();
  await page.mouse.move(Math.round(size.width * 0.7), 450);
  return sidebar;
}
const full = 'supply=on&reports=on&programmes=on&owner=on&issuer=on';
const w = `?workspace=${fixtureTenant}`;

const fiveRows = ['Today', 'Work', 'Delegations', 'Network', 'Business'];

test('OV3-01 five rows in order: every row one plain link, no heading, no foot, no expander and no number', async ({
  page,
}) => {
  const sidebar = await open(page, `v41=on&${full}`);
  await expect(sidebar).toHaveAttribute('data-menu', 'staff');
  expect(await sidebar.getByRole('link').allInnerTexts()).toEqual(fiveRows);
  await expect(
    sidebar.locator(
      'details, summary, .ux-team-menu-heading, .ux-team-menu-foot, [role="group"], p',
    ),
  ).toHaveCount(0);
  // No digit anywhere in the menu: Inbox carries no count (decision 5), and nothing else is counted.
  expect(await sidebar.innerText()).not.toMatch(/\d/);
  const href = (name: string) =>
    sidebar.getByRole('link', { name, exact: true }).getAttribute('href');
  expect(await href('Today')).toBe(`/operator${w}`);
  expect(await href('Work')).toBe(`/operator/missions${w}`);
  // Guardian G78, option B: Delegations opens the overview.
  expect(await href('Delegations')).toBe(`/operator/delegations${w}`);
  expect(await href('Network')).toBe(`/operator/research${w}`);
  // ADR-099: Business opens Money, the first page every role may open under it.
  expect(await href('Business')).toBe(`/operator/commercial${w}`);
  await expect(sidebar.getByRole('link', { name: 'Today', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(sidebar.locator('[aria-current]')).toHaveCount(1);
});

test('OV3-01 section addresses off: the old # links, workspace kept', async ({ page }) => {
  const sidebar = await open(page, 'v41=on&urls=off');
  const href = (name: string) =>
    sidebar.getByRole('link', { name, exact: true }).getAttribute('href');
  expect(await href('Work')).toBe(`/operator?workspace=${fixtureTenant}#workspace-missions`);
  expect(await href('Business')).toBe(`/operator?workspace=${fixtureTenant}#workspace-commercial`);
});

test('OV3-01 the menu is the same whatever the team desk switch says; without the Inbox page its pages open the Settings tabs', async ({
  page,
}) => {
  const links = async (query: string) =>
    (await open(page, query)).locator('a').evaluateAll((all) => all.map((a) => a.textContent));
  const on = await links(`v41=on&${full}`);
  expect(await links(full)).toEqual(on);
  await expect(page.locator('#workspace-navigation')).toHaveAttribute('data-menu', 'staff');
  const sidebar = await open(
    page,
    `inbox=off&reports=on&programmes=on&role=admin`,
    { width: 1440 },
    '/operator/missions',
  );
  await expect(sidebar.getByRole('link', { name: 'Delegations', exact: true })).toHaveAttribute(
    'href',
    `/operator/settings?workspace=${fixtureTenant}&tab=settings-applications`,
  );
  // The Inbox is a tab of the Work family row; without the Inbox page it opens the Settings tab.
  const family = page.getByRole('navigation', { name: 'Work pages' });
  await expect(family.getByRole('link', { name: 'Inbox', exact: true })).toHaveAttribute(
    'href',
    `/operator/settings?workspace=${fixtureTenant}&tab=settings-reports`,
  );
});

test('OV3-01 each role sees only the rows it may open; Delegations only while the applications are offered', async ({
  page,
}) => {
  const seen = async (query: string) =>
    (await open(page, `v41=on&${query}`)).locator('a').allInnerTexts();
  const four = ['Today', 'Work', 'Network', 'Business'];
  expect(await seen('role=operator&supply=on&programmes=on')).toEqual(four);
  expect(await seen('role=reviewer&supply=on&programmes=on')).toEqual(four);
  expect(await seen('role=viewer')).toEqual(four);
  expect(await seen('role=owner')).toEqual(four);
  expect(await seen('role=admin&programmes=on')).toEqual(fiveRows);
  expect(await seen('role=owner&programmes=on')).toEqual(fiveRows);
  expect(await seen('role=none&supply=on&programmes=on')).toEqual(await seen('role=viewer'));
});

test('OV3-01 the lit row follows the address: a page of the row lights it, a queue tab lights Work, applications too', async ({
  page,
}) => {
  const lit = async (path: string) => {
    const sidebar = await open(page, `v41=on&${full}`, { width: 1440 }, path);
    await expect(sidebar.locator('[aria-current]')).toHaveCount(1);
    const link = sidebar.locator('[aria-current]');
    return [await link.innerText(), await link.getAttribute('aria-current')];
  };
  // "page" only where the row's own address is open; "true" on another page of the row or a page inside it.
  expect(await lit('/operator/missions')).toEqual(['Work', 'page']);
  expect(await lit('/operator/missions/abc')).toEqual(['Work', 'true']);
  expect(await lit('/operator/meetings')).toEqual(['Work', 'true']);
  expect(await lit('/operator/inbox')).toEqual(['Work', 'true']);
  expect(await lit('/operator/inbox?tab=erasure')).toEqual(['Work', 'true']);
  expect(await lit('/operator/inbox?tab=services')).toEqual(['Work', 'true']);
  expect(await lit('/operator/inbox?tab=applications')).toEqual(['Work', 'true']);
  expect(await lit('/operator/research')).toEqual(['Network', 'page']);
  expect(await lit('/operator/sources')).toEqual(['Network', 'true']);
  expect(await lit('/operator/evidence')).toEqual(['Network', 'true']);
  expect(await lit('/operator/network')).toEqual(['Network', 'true']);
  expect(await lit('/operator/supply')).toEqual(['Network', 'true']);
  expect(await lit('/operator/supply/missions/abc')).toEqual(['Network', 'true']);
  // Money is the page the Business row opens: the row is the page itself there, and the parent on every other page.
  expect(await lit('/operator/commercial')).toEqual(['Business', 'page']);
  expect(await lit('/operator#workspace-commercial')).toEqual(['Business', 'page']);
  for (const path of [
    '/operator/delivery',
    '/operator/settings',
    '/operator/assistance',
    '/operator/control-center',
    '/operator/owner',
    '/operator/controls',
    '/operator/audit',
    '/operator/operations',
    '/operator/dashboard',
    '/operator/health',
    '/operator/readiness',
    '/operator/invoice-issuer',
    '/operator/settings?tab=settings-policies',
  ])
    expect(await lit(path), path).toEqual(['Business', 'true']);
  expect(await lit('/operator/delegations')).toEqual(['Delegations', 'page']);
  expect(await lit('/operator/delegations/corridra/0f8fad5b-d9cb-469f-a165-70867728950e')).toEqual([
    'Delegations',
    'true',
  ]);
  expect(
    await lit('/operator/delegations/independent/0f8fad5b-d9cb-469f-a165-70867728950e'),
  ).toEqual(['Delegations', 'true']);
  // An old address of a queue inside Settings still lights Work (the workspace sends it on to the Inbox).
  expect(await lit('/operator/settings?tab=settings-erasure')).toEqual(['Work', 'true']);
  expect(await lit('/operator/settings?tab=settings-applications')).toEqual(['Work', 'true']);
  expect(await lit('/operator/settings?tab=settings-reports')).toEqual(['Work', 'true']);
  // A tab chosen on the page changes ?tab= without a page load; the menu follows it.
  await page.evaluate(() => {
    const url = new URL(window.location.href);
    url.searchParams.set('tab', 'settings-policies');
    window.history.replaceState(window.history.state, '', url);
    document.body.click();
  });
  await expect(page.locator('#workspace-navigation [aria-current]')).toHaveText('Business');
  // The Authenticator and Problem Reports are reached from the account menu: nothing in the sidebar is lit.
  for (const path of ['/operator/authenticator', '/operator/problem-reports']) {
    const sidebar = await open(page, 'v41=on', { width: 1440 }, path);
    await expect(sidebar.locator('[aria-current]')).toHaveCount(0);
  }
});

test('the header breadcrumb has its own name, so a page that draws a Breadcrumb never has two', async ({
  page,
}) => {
  for (const path of [
    '/operator/missions/123e4567-e89b-42d3-a456-426614174000',
    '/operator/supply/missions/123e4567-e89b-42d3-a456-426614174000',
  ]) {
    await open(page, `v41=on&${full}`, { width: 1440 }, path);
    // The Supply mission page draws its own Breadcrumb inside the page (the fixture draws one there too).
    const own = page.locator('main#main').getByRole('navigation', { name: 'Breadcrumb' });
    expect(await own.count()).toBeLessThanOrEqual(1);
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toHaveCount(
      await own.count(),
    );
    await expect(page.getByRole('navigation', { name: 'You are in' })).toHaveCount(1);
  }
});

test('OV3-02 the breadcrumb is "page" only where the page\'s own address is open, otherwise a location', async ({
  page,
}) => {
  const last = async (path: string) => {
    await open(page, `v41=on&${full}`, { width: 1440 }, path);
    return page.getByRole('navigation', { name: 'You are in' }).locator('li').last();
  };
  await expect(await last('/operator/missions')).toHaveAttribute('aria-current', 'page');
  await expect(await last('/operator/controls')).toHaveAttribute('aria-current', 'page');
  await expect(await last('/operator/audit')).toHaveAttribute('aria-current', 'location');
  await expect(await last('/operator/health')).toHaveAttribute('aria-current', 'location');
  await expect(await last('/operator/missions/abc')).toHaveAttribute('aria-current', 'location');
});

test('OV3-02 the breadcrumb names no workspace; it keeps the destination, truncates, and never pushes the tools out', async ({
  page,
}) => {
  for (const width of [640, 1024, 1280, 1440]) {
    await open(page, `v41=on&${full}`, { width }, '/operator/health');
    const crumb = page.getByRole('navigation', { name: 'You are in' });
    await expect(crumb, `${width}`).toBeVisible();
    await expect(crumb.locator('li:visible').last()).toHaveText('System Status');
    await expect(crumb).not.toContainText('Synthetic');
    // The group (the first part) drops below 1440 px, and the slash that followed it goes with it.
    await expect(crumb.locator('li[data-part="group"]')).toBeVisible({ visible: width >= 1440 });
    if (width < 1440)
      expect(
        await crumb
          .locator('li:visible')
          .last()
          .evaluate((el) => getComputedStyle(el, '::before').content),
      ).toBe('none');
    const header = (await page.locator('header.ux-app-header').boundingBox())!;
    const account = (await page.getByRole('button', { name: 'Account menu' }).boundingBox())!;
    expect(account.y + account.height, `${width}`).toBeLessThanOrEqual(
      header.y + header.height + 0.5,
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
      `${width}`,
    ).toBeLessThanOrEqual(0);
  }
  // At 200% text the last item keeps its place and the ellipsis works (the item may shrink, never overflow).
  for (const width of [640, 1280]) {
    await open(page, `v41=on&${full}`, { width }, '/operator/health');
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
    const item = page.getByRole('navigation', { name: 'You are in' }).locator('li').last();
    const style = await item.evaluate((el) => {
      const s = getComputedStyle(el);
      return { min: s.minWidth, shrink: s.flexShrink, overflow: s.textOverflow };
    });
    expect(style).toEqual({ min: '0px', shrink: '1', overflow: 'ellipsis' });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
      `200% at ${width}`,
    ).toBeLessThanOrEqual(0);
  }
});

test('the header names the place in plain text and the bell is called Notifications', async ({
  page,
}) => {
  await open(page, `v41=on&${full}`, { width: 1440 }, '/operator/missions');
  const crumb = page.getByRole('navigation', { name: 'You are in' });
  await expect(crumb.locator('li').last()).toHaveText('Missions');
  await expect(crumb.locator('li').last()).toHaveAttribute('aria-current', 'page');
  await expect(crumb).toContainText('Work');
  await expect(crumb).not.toContainText('Synthetic request operations');
  await expect(crumb.getByRole('link')).toHaveCount(0);
  await open(page, `v41=on&${full}`, { width: 1440 }, '/operator/health');
  await expect(page.getByRole('navigation', { name: 'You are in' })).toContainText('Business');
  await expect(page.getByRole('navigation', { name: 'You are in' })).toContainText('System Status');
  await open(page, `v41=on&${full}`, { width: 1440 }, '/operator/commercial');
  await expect(
    page.getByRole('navigation', { name: 'You are in' }).locator('li').last(),
  ).toHaveText('Money');
  await expect(page.getByRole('button', { name: 'Notifications' })).toBeVisible();
  // On a phone only the destination shows, and on a small phone the breadcrumb is hidden.
  await open(page, `v41=on&${full}`, { width: 768 }, '/operator/missions');
  await expect(
    page.getByRole('navigation', { name: 'You are in' }).locator('li:visible'),
  ).toHaveText(['Missions']);
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('navigation', { name: 'You are in' })).toBeHidden();
});

test('the bar is light to the edge and scrolls with the page (ADR-099)', async ({ page }) => {
  const sidebar = await open(page, `v41=on&${full}&tall=on`, { width: 1440, height: 700 });
  const facts = () =>
    page.evaluate(() => {
      const nav = document.querySelector('#workspace-navigation') as HTMLElement;
      const rail = document.querySelector('.ux-leftnav-rail') as HTMLElement;
      const first = nav.querySelector('a') as HTMLElement;
      return {
        railPosition: getComputedStyle(rail).position,
        navOverflow: getComputedStyle(nav).overflowY,
        navScrolls: nav.scrollHeight > nav.clientHeight + 1,
        top: first.getBoundingClientRect().top,
        railLeft: rail.getBoundingClientRect().left,
        column: getComputedStyle(document.querySelector('.site-shell')!, '::before')
          .backgroundColor,
        nav: getComputedStyle(nav).backgroundColor,
        brand: getComputedStyle(document.querySelector('.ux-app-header .brand')!).backgroundColor,
        pageLeft: (
          document.querySelector('.ux-leftnav-page') as HTMLElement
        ).getBoundingClientRect().left,
        railRight: rail.getBoundingClientRect().right,
      };
    });
  const before = await facts();
  expect(before.railPosition).toBe('static');
  expect(before.navOverflow).toBe('visible');
  expect(before.navScrolls).toBe(false);
  expect(before.railLeft).toBe(0);
  // Light: the painted column is white (the token), the menu is that column or clear over it, and the brand corner is
  // no longer navy.
  const white = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.backgroundColor = 'var(--cv-white)';
    document.body.append(probe);
    const colour = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return colour;
  });
  expect(before.column).toBe(white);
  expect([white, 'rgba(0, 0, 0, 0)']).toContain(before.nav);
  expect(before.brand).not.toBe('rgb(24, 40, 61)');
  expect(before.pageLeft).toBeGreaterThanOrEqual(before.railRight);
  await page.evaluate(() => window.scrollTo(0, 300));
  const after = await facts();
  expect(Math.round(before.top - after.top)).toBe(300);
  // The last row is reachable at a short window: nothing is cut off inside the bar.
  await sidebar.getByRole('link', { name: 'Business', exact: true }).scrollIntoViewIfNeeded();
  await expect(sidebar.getByRole('link', { name: 'Business', exact: true })).toBeInViewport();
});

for (const width of widths)
  test(`OV3-08 ${width} px: five rows, no sideways scroll, 44 px targets, axe clean`, async ({
    page,
  }) => {
    for (const query of [`v41=on&${full}`, full]) {
      const sidebar = await open(page, query, { width });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0);
      await expect(sidebar).toHaveAttribute('data-menu', 'staff');
      // The owner's five rows, and nothing else.
      await expect(sidebar.getByRole('link')).toHaveCount(5);
      for (const link of await sidebar.getByRole('link').all()) {
        const box = (await link.boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.width).toBeGreaterThanOrEqual(44);
      }
      if (shots) await page.screenshot({ path: `${shots}menu-${width}.png` });
      const results = await new AxeBuilder({ page }).include('.ux-leftnav-rail').analyze();
      expect(results.violations.map((v) => v.id)).toEqual([]);
    }
  });

test('OV3-01 icons only: every row keeps its name and a 44 px target', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('corridra.leftnav.collapsed', 'true'));
  const sidebar = await open(page, `v41=on&${full}`);
  await expect(page.locator('.ux-leftnav-frame')).toHaveAttribute('data-collapsed', 'true');
  for (const link of await sidebar.getByRole('link').all()) {
    const box = (await link.boundingBox())!;
    expect(Math.round(box.width)).toBeGreaterThanOrEqual(44);
    expect(Math.round(box.height)).toBeGreaterThanOrEqual(44);
    expect(await link.getAttribute('title')).toBeTruthy();
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
  if (shots) await page.screenshot({ path: `${shots}menu-on-1440-collapsed.png` });
  const results = await new AxeBuilder({ page }).include('.ux-leftnav-rail').analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);
});

test('OV3-08 phone drawer: opens as a dialog, Escape closes it and returns focus, keyboard reaches every row', async ({
  page,
}) => {
  const sidebar = await open(page, `v41=on&${full}`, { width: 390, height: 844 });
  await expect(page.getByRole('dialog', { name: 'Team sections' })).toBeVisible();
  const count = await sidebar.getByRole('link').count();
  expect(count).toBe(5);
  // Close menu, then the five rows, in order: no workspace switch in between.
  await expect(page.getByRole('button', { name: 'Close menu' })).toBeFocused();
  for (let index = 0; index < count; index += 1) {
    await page.keyboard.press('Tab');
    await expect(sidebar.getByRole('link').nth(index)).toBeFocused();
    expect(
      await sidebar
        .getByRole('link')
        .nth(index)
        .evaluate((el) => getComputedStyle(el).outlineStyle),
    ).not.toBe('none');
  }
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeFocused();
});

test('the old Back to workspace sections link (#workspace-navigation) opens the drawer on a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${fixture.origin}/operator?v41=on#workspace-navigation`);
  await expect(page.getByRole('dialog', { name: 'Team sections' })).toBeVisible();
});

/** The reads the mounted workspace makes, answered as an empty sample workspace. */
async function answerWorkspace(page: Page, role = 'owner') {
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
}

test('OV3-02 switch off, workspace mounted: the toolbar has no workspace select and no All Workspaces; Help and Sign Out stay', async ({
  page,
}) => {
  await answerWorkspace(page);
  await open(page, 'mount=on', { width: 1440 }, '/operator/missions');
  const toolbar = page.locator('.operator-toolbar');
  await expect(page.locator('select#operator-workspace-select')).toHaveCount(0);
  await expect(page.locator('select')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'All Workspaces' })).toHaveCount(0);
  await expect(toolbar.getByRole('link', { name: 'Sign-In and Access Help' })).toHaveCount(1);
  await expect(toolbar.getByRole('button', { name: 'Sign Out' })).toHaveCount(1);
  await expect(page.locator('#workspace-navigation select')).toHaveCount(0);
  await expect(page.locator('#workspace-navigation')).toHaveAttribute('data-menu', 'staff');
  // The Navigation v1 second level is gone under any switch: the strip is the one segment component.
  await expect(page.locator('nav.ux-team-second')).toHaveCount(0);
  await expect(page.locator('.ux-team-pins')).toHaveCount(0);
});

test('OV3-02 switch on, workspace mounted: no toolbar and no workspace control anywhere; Sign Out and the Authenticator are in the account menu', async ({
  page,
}) => {
  await answerWorkspace(page);
  const sidebar = await open(page, 'v41=on&mount=on', { width: 1440 }, '/operator/missions');
  await expect(page.locator('nav.ux-team-second')).toHaveCount(0);
  await expect(page.locator('.operator-toolbar')).toHaveCount(0);
  await expect(page.locator('select')).toHaveCount(0);
  await expect(sidebar.getByLabel('Workspace', { exact: true })).toHaveCount(0);
  await expect(sidebar.getByRole('link', { name: 'All Workspaces' })).toHaveCount(0);
  await expect(sidebar.getByRole('status')).toHaveCount(0);
  expect(await sidebar.innerText()).not.toMatch(/workspace/i);
  // Sign Out and the Authenticator stay reachable from the header's account menu.
  await page.getByRole('button', { name: 'Account menu' }).click();
  await expect(page.getByRole('menuitem', { name: 'Sign Out' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Authenticator' })).toBeVisible();
  await page.keyboard.press('Escape');
  if (shots) await page.screenshot({ path: `${shots}menu-on-1440-mounted.png` });
  const results = await new AxeBuilder({ page }).include('.ux-leftnav-rail').analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);
});

test('ADR-099: the phone account menu keeps Language and Help behind one row each, Sign Out in reach and no customer Start a Request', async ({
  page,
}) => {
  await answerWorkspace(page);
  await open(page, 'v41=on&mount=on', { width: 390, height: 844 }, '/operator/missions');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Account menu' }).click();
  const menu = page.getByRole('menu', { name: 'Account menu' });
  await expect(menu).toBeVisible();
  // Short enough that Sign Out is in view without scrolling the menu, with Help closed.
  const signOut = menu.getByRole('menuitem', { name: 'Sign Out' });
  await expect(signOut).toBeInViewport();
  await expect(menu.getByRole('menuitem', { name: 'Authenticator' })).toBeInViewport();
  const help = menu.getByRole('menuitem', { name: 'Help', exact: true });
  await expect(help).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Chat on WhatsApp' })).toBeHidden();
  // Opening Help shows its groups in place; the customer's Start a Request is not one of them.
  await help.click();
  await expect(menu.getByRole('menuitem', { name: 'See How It Works' })).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Start a Request' })).toHaveCount(0);
  await expect(menu.getByRole('menuitem', { name: 'Sign Out' })).toBeInViewport();
});

test('OV3-02 no menu jump on load: the menu keeps its place before and after the workspace publishes the role', async ({
  page,
}) => {
  const firstTop = () =>
    page
      .locator('#workspace-navigation a')
      .first()
      .evaluate((el) => Math.round(el.getBoundingClientRect().top));
  // Nothing has said which role is open yet: the menu as the server render and the first paint draw it.
  const pending = await open(page, 'v41=on&role=none', { width: 1440 }, '/operator/missions');
  await expect(pending.locator('.ux-team-menu-switch')).toHaveCount(0);
  await expect(pending.locator('select')).toHaveCount(0);
  const before = await firstTop();
  await answerWorkspace(page);
  const loaded = await open(page, 'v41=on&mount=on', { width: 1440 }, '/operator/missions');
  await expect(loaded.locator('.ux-team-menu-switch')).toHaveCount(0);
  expect(await firstTop()).toBe(before);
});

// The audit of 25 Nov 2026 (staff-core-06, staff-admin-17) asked for the switch on every team page. Operator v3 (V2)
// removes it everywhere: every staff member has one workspace, so no team page draws a control for it.
test('OV3-02 no team page draws a workspace control, on the pages that mount the workspace or not', async ({
  page,
}) => {
  for (const address of [
    '/operator/inbox',
    '/operator/supply',
    '/operator/supply/do-not-contact',
    '/operator/supply/missions/123e4567-e89b-42d3-a456-426614174000',
    '/operator/missions/123e4567-e89b-42d3-a456-426614174000',
    '/operator/owner',
    '/operator/commercial',
  ]) {
    const sidebar = await open(page, 'v41=on&supply=on', { width: 1440 }, address);
    await expect(page.locator('select'), address).toHaveCount(0);
    await expect(sidebar.getByLabel('Workspace', { exact: true }), address).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'All Workspaces' }), address).toHaveCount(0);
  }
  // On a phone the drawer holds the rows only.
  const drawer = await open(page, 'v41=on', { width: 390 }, '/operator/inbox');
  await expect(drawer.getByLabel('Workspace', { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

// Owner rule, 24 Nov 2026: "Avoid unnecessary repetition of navigation links on a single screen". The menu is the
// one global path, so each destination has one link in it, and what moved into it is not also drawn in the page.
test('one link per destination: no address twice in the menu, and the page does not repeat what moved into it', async ({
  page,
}) => {
  const hrefs = (scope: string) =>
    page
      .locator(`${scope} a[href]`)
      .evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));
  for (const query of [
    'v41=on&supply=on&reports=on&role=owner',
    'v41=on&supply=on&role=owner',
    'v41=on&supply=on&role=admin&programmes=on',
    'v41=on&supply=on&role=operator',
    'v41=on&supply=on&role=reviewer',
    'v41=on&supply=on&role=viewer',
    'v41=on&supply=on&role=owner&urls=off',
  ]) {
    await open(page, query);
    const menu = await hrefs('#workspace-navigation');
    expect(menu.length).toBeGreaterThanOrEqual(4);
    expect(new Set(menu).size, `no address twice in the menu (${query})`).toBe(menu.length);
  }
  // With the workspace mounted the page holds no link to the list of workspaces at all, and no second tab row.
  await answerWorkspace(page);
  await open(page, 'v41=on&mount=on&supply=on', { width: 1440 }, '/operator/missions');
  expect((await hrefs('body')).filter((href) => href === '/workspace')).toEqual([]);
  await expect(
    page.locator('.ux-leftnav-page').getByRole('button', { name: 'Sign Out' }),
  ).toHaveCount(0);
  await expect(page.locator('nav.ux-team-second')).toHaveCount(0);
});

// Audit of 25 Nov 2026, staff-admin-16, kept as a floor: with five rows the menu and "Collapse menu" are on the first
// screen at 1440 x 900 with 44 px rows.
test('OV3-08 at 1440 x 900 the five rows and Collapse Menu are on the first screen with 44 px rows', async ({
  page,
}) => {
  for (const query of [
    'v41=on&supply=on&reports=on&role=owner&programmes=on',
    'v41=on&supply=on&reports=on&role=admin&programmes=on',
  ]) {
    const sidebar = await open(page, query, { width: 1440, height: 900 });
    const business = (await sidebar
      .getByRole('link', { name: 'Business', exact: true })
      .boundingBox())!;
    expect(business.y + business.height).toBeLessThanOrEqual(900);
    const collapse = (await page.getByRole('button', { name: /collapse menu/i }).boundingBox())!;
    expect(collapse.y + collapse.height).toBeLessThanOrEqual(900);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    for (const height of await sidebar
      .getByRole('link')
      .evaluateAll((links) => links.map((link) => link.getBoundingClientRect().height)))
      expect(height).toBeGreaterThanOrEqual(44);
    // No row overlaps the next one.
    const tops = await sidebar
      .locator('a')
      .evaluateAll((rows) =>
        rows.map((row) => [row.getBoundingClientRect().top, row.getBoundingClientRect().bottom]),
      );
    for (let index = 1; index < tops.length; index += 1)
      expect(tops[index]![0]!).toBeGreaterThanOrEqual(tops[index - 1]![1]! - 0.5);
  }
});

// Audit of 25 Nov 2026, staff-admin-03: the search listed the old maps, so "helpers" found nothing and "network"
// found the page the menu calls Helpers.
test('OV3-01 (keep) search: a page is found by the word the menu shows, and Assistance is found for an operator', async ({
  page,
}) => {
  const search = async (query: string, words: string) => {
    await open(page, query, { width: 1440 });
    await page.keyboard.press('Control+K');
    const dialog = page.locator('dialog.ux-palette[open]');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('combobox').fill(words);
    return dialog.getByRole('option');
  };
  const on = `v41=on&${full}&role=owner`;
  await expect(await search(on, 'helpers')).toHaveText([/Open Helpers.*Network/s]);
  await expect((await search(on, 'helpers')).first()).toHaveAttribute(
    'href',
    `/operator/network?workspace=${fixtureTenant}`,
  );
  // "Network" is the group word, not a page of its own: no row is called Open Network.
  await expect((await search(on, 'network')).filter({ hasText: 'Open Network' })).toHaveCount(0);
  await expect((await search(on, 'system status')).filter({ hasText: 'Open ' })).toHaveText([
    /Open Operations.*System Status/s,
    /Open Dashboard.*System Status/s,
    /Open Health.*System Status/s,
    /Open Readiness.*System Status/s,
  ]);
  await expect((await search(on, 'team and access')).filter({ hasText: 'Open ' })).toHaveText([
    /Open Team and Access.*Business/s,
    /Open Audit.*Team and Access/s,
  ]);
  await expect((await search(on, 'inbox')).filter({ hasText: 'Open Inbox' })).toHaveCount(1);
  // All Tools is not a page any more (ADR-099): the search finds no row for it.
  await expect((await search(on, 'all tools')).filter({ hasText: 'Open All Tools' })).toHaveCount(
    0,
  );
  await expect((await search(on, 'supply')).filter({ hasText: 'Open Supply' })).toHaveCount(1);
  await expect(
    (await search('role=operator', 'assistance')).filter({ hasText: 'Open Assistance' }),
  ).toHaveCount(1);
});

// Final walk W-3a (25 Nov 2026): below 480 px the team header gives back the shell's 24 px gutter. It took back a rem
// step instead, 48 px at 200% text, so at 390 px the page was 414 px wide and the account menu button ended at 406 px.
// Fails on the code before; at the normal size the row still reaches both edges of the screen.
// Final walk follow-up (26 Nov 2026): at 320 px (WCAG 1.4.10 reflow width) with 200% text the header was still 20 px
// wider than the screen. The same checks run at 320.
for (const width of [390, 320])
  for (const text of [100, 200])
    test(`the team header stays inside the window at ${width} px with ${text}% text`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`${fixture.origin}/operator?v41=on&role=owner`);
      const header = page.locator('header.ux-team-header');
      await expect(header).toBeVisible();
      await expect(page.locator('#workspace-navigation')).toHaveAttribute('data-menu', 'staff');
      if (text !== 100)
        await page.evaluate((percent) => {
          document.documentElement.style.fontSize = `${percent}%`;
        }, text);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
        'sideways scroll in px',
      ).toBeLessThanOrEqual(0);
      const box = (await header.boundingBox())!;
      expect(Math.round(box.x)).toBe(0);
      expect(Math.round(box.x + box.width)).toBe(width);
      const outside = await header.evaluate((element) =>
        Array.from(element.querySelectorAll('a, button'))
          .filter((control) => control.getBoundingClientRect().width > 1)
          .filter((control) => {
            const edge = control.getBoundingClientRect();
            return edge.left < -0.5 || edge.right > window.innerWidth + 0.5;
          })
          .map((control) => control.getAttribute('aria-label') ?? control.textContent?.trim()),
      );
      expect(outside).toEqual([]);
    });
