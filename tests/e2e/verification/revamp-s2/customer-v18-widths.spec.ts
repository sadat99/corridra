import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, signInCustomer } from '../fixtures';
import { sideways, smallTargets } from '../../../ux/v18-widths-targets';

// Customer account v18, every signed-in screen at 320, 390, 768 and 1440 px on the real pages (the database-backed server):
// nothing scrolls sideways, every button, segment, row link and summary is a target of at least 44 px (an inline link in running
// text is exempt, as in the UX gate; at 1440 a plain text link keeps the 24 px minimum), axe finds nothing at 320, and the Help
// menu opens and closes at 320 without the page scrolling sideways. The fixture-mounted twin with the real stylesheets, which
// also measures large text, the filter tracks and the Room tabs, is tests/ux/v18-widths.spec.ts. The widths are set in each case,
// so the work runs once, in the first project.
test.beforeEach(async ({ context }, info) => {
  test.skip(info.project.name !== 'w1280', 'sizes are set in each case');
  await signInCustomer(context);
});

const widths = [320, 390, 768, 1440] as const;
const screens = [
  ['Home', '/account'],
  ['My Work, Requests', '/account?view=work'],
  ['My Work, Results', '/account?view=results'],
  ['More', '/account?view=more'],
  ['My Work, Meetings', '/account/meetings'],
  ['Delegations hub', '/account/delegation-hub'],
  ['Join or continue', '/account/delegations'],
  ['Request assistance', '/account/delegations/assist'],
  ['Organise', '/account/delegations/organise'],
  ['My Businesses', '/account/businesses'],
  ['Plan and Invoices', '/account/billing'],
] as const;

const height = (width: number) => (width < 700 ? 844 : 900);

async function expectScreenFits(page: Page, path: string, width: number) {
  await page.setViewportSize({ width, height: height(width) });
  await page.goto(path);
  await expect(page.locator('main#main')).toBeVisible();
  expect(await sideways(page), `${path} at ${width} scrolls sideways`).toBeLessThanOrEqual(1);
  expect(await smallTargets(page, width), `${path} at ${width}: controls under 44 px`).toEqual([]);
}

async function expectAxeClean(page: Page, path: string) {
  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    axe.violations.map((violation) => `${violation.id}: ${violation.nodes[0]?.html.slice(0, 80)}`),
    `${path} at 320`,
  ).toEqual([]);
}

for (const [name, path] of screens) {
  test(`${name} (${path}): fits at 320, 390, 768 and 1440 px, every control at least 44 px, axe clean at 320`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    for (const width of widths) {
      await expectScreenFits(page, path, width);
      if (width === 320) await expectAxeClean(page, path);
    }
  });
}

test('Companies (/account/companies): fits at the four widths where the module is on', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/account/companies');
  const portfolio = page.locator("section[aria-label='Your approved company portfolio']");
  test.skip(
    (await portfolio.count()) === 0,
    'the companies module (CORRIDRA_CUSTOMER_COMPANIES_ENABLED) is off on this server, so the page draws its own switched-off words',
  );
  for (const width of widths) {
    await expectScreenFits(page, '/account/companies', width);
    if (width === 320) await expectAxeClean(page, '/account/companies');
  }
});

test('the Help menu opens and closes at 320 px without the page scrolling sideways', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto('/account');
  // Under 640 px the Help and accessibility items live inside the account menu.
  const trigger = page
    .locator('header.ux-app-header')
    .getByRole('button', { name: 'Account menu', exact: true });
  await trigger.click();
  const menu = page.getByRole('menu', { name: 'Account menu' });
  await expect(menu).toBeVisible();
  expect(await sideways(page)).toBeLessThanOrEqual(1);
  const box = (await menu.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  expect(await sideways(page)).toBeLessThanOrEqual(1);
});
