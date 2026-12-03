import { test, expect, signInCustomer } from '../fixtures';
import type { Page } from '@playwright/test';
import { customerTabs } from '../../../../apps/web/lib/ux/customer-navigation';
import { isTitleCase } from '../../../../apps/web/lib/ux/title-case';

// Phone navigation: the drawer only (owner, 14 November 2026, "B") until the v18 phone bar (owner, 29 November 2026, relayed
// via G77), which replaces it below 1024 px with the five places at the bottom edge. Every destination must be reached
// from the bar by the same name and the same address, at 390 and at 320, and the desktop sidebar (the same list) unchanged. The five destinations are read
// from the navigation model that fed the old tab bar (`customerTabs`), not copied here, so a destination dropped from the
// drawer fails this test. This server has the approved-companies module and Your Move off, so the model is asked
// with those two off, exactly as the shell asks it.
test.beforeEach(async ({ context }, info) => {
  test.skip(info.project.name !== 'w1280', 'Runs once; it switches viewports itself.');
  await signInCustomer(context);
});

const model = customerTabs({ companies: false, move: false });
const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Main', exact: true });
const destinations = (page: Page) =>
  sidebar(page)
    .locator(':scope > ul')
    .getByRole('link')
    .evaluateAll((all) =>
      all.map((a) => ({
        name: (a.textContent ?? '').replace(/\s+/g, ' ').trim(),
        href: a.getAttribute('href'),
      })),
    );

// Customer account v18 phone bottom bar (owner, 29 Nov 2026, relayed via G77): with v18 on and journey modes off, as on this
// server, the five places are the bar below 1024 px, so each is reached from the bar by the same name and address.
const bar = (page: Page) => page.getByRole('navigation', { name: 'Main', exact: true });
const barLinks = (page: Page) =>
  bar(page)
    .getByRole('link')
    .evaluateAll((all) =>
      all.map((a) => ({
        name: (a.textContent ?? '').replace(/\s+/g, ' ').trim(),
        href: a.getAttribute('href'),
      })),
    );

for (const width of [390, 320]) {
  test(`at ${width} every destination is in the bottom bar, by name and address, with no drawer and no Menu button`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/account');
    await expect(page.getByRole('navigation', { name: 'Customer tabs' })).toHaveCount(0);
    await expect(page.locator('.ux-customer-tabs')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Menu', exact: true })).toHaveCount(0);
    await expect(bar(page)).toBeVisible();
    const inBar = await barLinks(page);
    for (const tab of model) {
      const found = inBar.filter((link) => link.href === tab.href);
      expect(found, `${tab.label} (${tab.href}) is in the bar`).toHaveLength(1);
      expect(found[0]!.name).toContain(tab.label);
      expect(isTitleCase(tab.label), tab.label).toBe(true);
    }
    expect(inBar.map((link) => link.href)).toEqual(model.map((tab) => tab.href));
    // Each destination opens (a page the person can use, not an error).
    for (const tab of model) {
      const response = await page.request.get(tab.href);
      expect(response.status(), `${tab.href} answered ${response.status()}`).toBeLessThan(400);
    }
    // Home keeps its place: the bar is the way back to the start.
    await expect(bar(page).getByRole('link', { name: 'Home' })).toHaveAttribute(
      'href',
      model[0]!.href,
    );
  });
}

test('the desktop sidebar lists the same five places, in the same order, as the phone bar', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/account');
  await expect(sidebar(page)).toBeVisible();
  // From 1024 px the bar is hidden and the sidebar is the one landmark named Main.
  await expect(page.locator('nav.ux-phone-bar')).toBeHidden();
  const desktop = (await destinations(page)).map((link) => link.href);
  expect(desktop).toEqual(model.map((tab) => tab.href));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/account');
  await expect(bar(page)).toBeVisible();
  expect((await barLinks(page)).map((link) => link.href)).toEqual(desktop);
});
