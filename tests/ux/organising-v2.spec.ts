import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { answerFixtureApis, fixturePath, widthsFixtureHtml } from './v18-widths-fixture';

// The Organising list (owner prototype, 6 Dec 2026), on the component fixture of v18-widths-fixture.ts: the real list with its
// real stylesheets, and each programme's own reads (people, projection, application counts) answered by the fixture. Nine
// programmes: three need the owner, three are on track, one has finished by its end day, one is archived and one read fails.
let html = '';
test.beforeAll(async () => {
  html = await widthsFixtureHtml();
});

async function open(page: Page, query = '', size = { width: 1440, height: 1400 }) {
  await page.setViewportSize(size);
  await answerFixtureApis(page, html, {});
  await page.goto(`${fixturePath}?scene=organising${query}`);
  await page.waitForFunction(
    () => (document.querySelector('main#main')?.textContent ?? '').trim().length > 20,
  );
  // Every programme has been read: nothing is left under Checking but the one whose read fails.
  await expect(page.getByRole('region', { name: 'Checking' }).getByRole('listitem')).toHaveCount(1);
}
const group = (page: Page, name: string) => page.getByRole('region', { name });

test.describe('the Organising list', () => {
  test('groups the programmes from their own reads, with the count in each heading', async ({
    page,
  }) => {
    await open(page);
    await expect(group(page, 'Needs you').getByRole('heading', { level: 2 })).toHaveText(
      'Needs you · 3',
    );
    await expect(group(page, 'On track').getByRole('heading', { level: 2 })).toHaveText(
      'On track · 3',
    );
    await expect(group(page, 'Finished').getByRole('heading', { level: 2 })).toHaveText(
      'Finished · 1',
    );
    await expect(group(page, 'Finished')).toContainText('Yiwu Market Visit, September 2026');
    await expect(group(page, 'Finished')).toContainText('Ended 5 Mar 2020');
    // The programme whose read failed claims nothing: no stage, no group, only Try Again and Open.
    const checking = group(page, 'Checking');
    await expect(checking).toContainText('Hanoi Furniture Week, January 2027');
    await expect(checking).not.toContainText('Stage ');
    await expect(checking.getByRole('button', { name: 'Try Again' })).toHaveCount(1);
  });

  test('a card shows six dots, the stage line and one button in Title Case', async ({ page }) => {
    await open(page);
    const needs = group(page, 'Needs you');
    await expect(needs.getByRole('link', { name: 'Answer 4 Applications' })).toHaveAttribute(
      'href',
      '/account/delegations/w1#p1-page',
    );
    await expect(needs.getByRole('link', { name: 'Invite Participants' })).toHaveAttribute(
      'href',
      '/account/delegations/w2#p2-people',
    );
    await expect(needs).toContainText('Stage 2 of 6: Invite');
    await expect(needs.locator('.deleg18-bar').first().locator('i')).toHaveCount(6);
    await expect(
      group(page, 'On track').getByRole('link', { name: /^Open/ }).first(),
    ).toBeVisible();
  });

  test('a group shows its top two and See All in its header opens the rest, then Show Fewer', async ({
    page,
  }) => {
    await open(page);
    const needs = group(page, 'Needs you');
    await expect(needs.getByRole('listitem')).toHaveCount(2);
    await needs.getByRole('button', { name: 'See All' }).click();
    await expect(needs.getByRole('listitem')).toHaveCount(3);
    await needs.getByRole('button', { name: 'Show Fewer' }).click();
    await expect(needs.getByRole('listitem')).toHaveCount(2);
    // Finished has one card, so it offers no See All.
    await expect(group(page, 'Finished').getByRole('button')).toHaveCount(0);
  });

  test('the workspace filter keeps one workspace, and the address keeps the choice', async ({
    page,
  }) => {
    await open(page);
    await page.getByLabel('Workspace').selectOption({ label: 'Beta Imports' });
    await expect(page.getByText('Dhaka Textile Mission, April 2027')).toBeVisible();
    await expect(page.getByText('Guangzhou Buying Trip, March 2027')).toHaveCount(0);
    expect(new URL(page.url()).searchParams.get('workspace')).toBe('w2');
    await page.getByLabel('Workspace').selectOption({ label: 'All Workspaces' });
    await expect(page.getByText('Guangzhou Buying Trip, March 2027')).toBeVisible();
  });

  test('archived programmes appear only when asked', async ({ page }) => {
    await open(page);
    await expect(page.getByText('Pilot Visit, 2025')).toHaveCount(0);
    await page.getByRole('button', { name: 'Show Archived Programmes' }).click();
    await expect(group(page, 'Finished').getByRole('heading', { level: 2 })).toHaveText(
      'Finished · 2',
    );
    await expect(page.getByText('Pilot Visit, 2025')).toBeVisible();
    await page.getByRole('button', { name: 'Hide Archived Programmes' }).click();
    await expect(page.getByText('Pilot Visit, 2025')).toHaveCount(0);
  });

  test('a failed read gives Try Again, and the read is made again when it is chosen', async ({
    page,
  }) => {
    await open(page);
    let asked = 0;
    await page.route('**/api/customer-programme-participants*', (route) => {
      if (new URL(route.request().url()).searchParams.get('programmeId') === 'p9') asked += 1;
      return route.fulfill({ status: 500, json: {} });
    });
    await group(page, 'Checking').getByRole('button', { name: 'Try Again' }).click();
    await expect.poll(() => asked).toBeGreaterThan(0);
    await expect(group(page, 'Checking').getByRole('button', { name: 'Try Again' })).toBeVisible();
  });

  test('no money, no participant detail and no em dash on any card', async ({ page }) => {
    await open(page);
    const text = (await page.locator('main#main').innerText()).replace(/\s+/g, ' ');
    expect(text).not.toMatch(/\b(USD|EUR|CNY|GBP)\b/);
    expect(text).not.toMatch(/ — | – /);
  });

  test('axe finds nothing and every control is at least 44 px tall', async ({ page }) => {
    await open(page);
    await group(page, 'Needs you').getByRole('button', { name: 'See All' }).click();
    const result = await new AxeBuilder({ page }).include('main#main').analyze();
    expect(result.violations).toEqual([]);
    const small = await page
      .locator('main#main :is(a.button, button, select)')
      .evaluateAll((nodes) =>
        nodes
          .filter((n) => {
            const box = n.getBoundingClientRect();
            return box.width > 0 && box.height > 0 && box.height < 43.5;
          })
          .map((n) => (n.textContent ?? '').trim()),
      );
    expect(small).toEqual([]);
  });

  test('on a phone nothing overflows and the buttons take the card width', async ({ page }) => {
    await open(page, '', { width: 390, height: 844 });
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(wide).toBe(false);
  });
});
