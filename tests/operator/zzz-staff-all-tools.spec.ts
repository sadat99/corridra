import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { clearSignInLimits, totp } from './operator-signin';
import { ensureOrdinaryOperatorScope } from './ordinary-operator-scope';

// All Tools (Operator OS Option D; named zzz so it runs after the page budget spec, because it makes the operator workspace a later spec would pick up): the index of every page a signed-in staff member may open, in the real app.
// Positive: the owner sees each permitted place once, with its line outside the link name, one h1 and section h2s.
// Denial: in a workspace where the person is an ordinary operator, no owner-only row is listed, and a signed-out
// visitor is sent to sign in and never returns here. Layout: one column at 390, two at 768, axe clean, keyboard.
// It needs the team shell and section addresses on, as in production, so it runs in the production-switch step.
const productionSwitches =
  process.env.CORRIDRA_UX_SHELLS_V2 === 'true' && process.env.CORRIDRA_UX_OPERATOR_URLS === 'true';
test.skip(
  !productionSwitches,
  'needs CORRIDRA_UX_SHELLS_V2 and CORRIDRA_UX_OPERATOR_URLS: it runs in the production-switch step',
);

async function signIn(page: Page) {
  const seed = JSON.parse(await readFile('.cache/part03-browser.json', 'utf8'));
  await clearSignInLimits(
    JSON.parse(await readFile('.cache/part03-local.json', 'utf8')).ownerPassword,
  );
  // A code from an earlier test in the same 30 second step could be refused as a replay.
  await page.waitForTimeout(30000 - (Date.now() % 30000) + 1000);
  await page.goto('/operator/signin');
  await page.getByLabel('Email', { exact: true }).fill('browser@example.invalid');
  await page.getByLabel('Password', { exact: true }).fill(seed.password);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page
    .getByRole('heading', { name: /Set up your authenticator|Verify your authenticator/ })
    .waitFor({ timeout: 30000 });
  const file = '.cache/part06-browser-authenticator.json';
  let secret = existsSync(file) ? JSON.parse(await readFile(file, 'utf8')).secret : '';
  if (await page.getByRole('heading', { name: 'Set up your authenticator' }).isVisible()) {
    await page.getByRole('button', { name: 'Set Up Authenticator', exact: true }).click();
    secret = await page.getByLabel('Authenticator setup key').inputValue();
    await writeFile(file, JSON.stringify({ secret }), { mode: 0o600 });
  }
  expect(secret, 'the staff identity has an authenticator key').toBeTruthy();
  await page.getByLabel('Six-digit code', { exact: true }).fill(totp(secret));
  await page.getByRole('button', { name: 'Verify and Open Workspace' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/operator/signin'), { timeout: 30000 });
}

const names = (page: Page) => page.locator('main .ux-all-tools li > a').allInnerTexts();

test('signed out: All Tools sends the visitor to sign in, and the return is the workspace, never All Tools', async ({
  page,
}) => {
  await page.goto('/operator/all-tools');
  await page.waitForURL(/\/operator\/signin/);
  expect(new URL(page.url()).searchParams.get('next')).toBe('/operator');
});

test('signed in: each place once, lines outside the link names, one h1 and section h2s; owner and operator differ', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await signIn(page);
  const seed = JSON.parse(await readFile('.cache/part03-browser.json', 'utf8'));
  const local = JSON.parse(await readFile('.cache/part03-local.json', 'utf8'));
  const operatorTenant = await ensureOrdinaryOperatorScope(seed.principalId, local.ownerPassword);

  await page.goto(`/operator/all-tools?workspace=${seed.tenantId}`);
  await expect(page.getByRole('heading', { level: 1, name: 'All Tools' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByText('Every page you can open in this workspace.')).toBeVisible();
  const owner = await names(page);
  expect(new Set(owner).size, 'each place once').toBe(owner.length);
  for (const word of ['Today', 'Missions', 'Meetings', 'Companies', 'Team and Access', 'Audit'])
    expect(owner, word).toContain(word);
  // The line is plain text under the link, never inside the link name.
  const first = page.locator('main .ux-all-tools li').first();
  await expect(first.locator('a')).toHaveText('Today');
  await expect(first.locator('p')).toHaveText('Your work and what needs action.');
  const headings = await page.locator('main .ux-all-tools h2').allInnerTexts();
  expect(headings.slice(0, 2)).toEqual(['Today', 'Commercial Work']);
  // All Tools is a page under Business (OV3-04): the Business row is lit and the one back link leads to its landing.
  await expect(
    page.locator('#workspace-navigation').getByRole('link', { name: 'Business', exact: true }),
  ).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('main a.ux-back')).toHaveCount(1);
  await expect(page.locator('main a.ux-back')).toHaveText('Back to Business');
  await expect(page.locator('main a.ux-back')).toHaveAttribute(
    'href',
    `/operator/business?workspace=${seed.tenantId}`,
  );

  // An ordinary operator: nothing owner or admin only is listed, and Assistance is.
  await page.goto(`/operator/all-tools?workspace=${operatorTenant}`);
  const operator = await names(page);
  for (const word of [
    'Team and Access',
    'Audit',
    'Routes and Settings',
    'Control Center',
    'Health',
  ])
    expect(operator, word).not.toContain(word);
  expect(operator).toContain('Assistance');
  expect(operator).not.toContain('Invoice Issuer');
});

for (const [width, columns] of [
  [320, 1],
  [390, 1],
  [768, 2],
  [1024, 2],
  [1440, 2],
  [1920, 2],
] as const)
  test(`${width} px: ${columns} column(s), no sideways scroll, 44 px rows, axe clean, Tab reaches the rows`, async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await signIn(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/operator/all-tools');
    await expect(page.getByRole('heading', { level: 1, name: 'All Tools' })).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    const lefts = await page
      .locator('main .ux-all-tools > section')
      .evaluateAll(
        (all) => new Set(all.map((el) => Math.round(el.getBoundingClientRect().left))).size,
      );
    expect(lefts).toBe(columns);
    for (const height of await page
      .locator('main .ux-all-tools li > a')
      .evaluateAll((links) => links.map((a) => a.getBoundingClientRect().height)))
      expect(height).toBeGreaterThanOrEqual(44);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
    // The Tab key walks the rows in order, each with a visible focus ring.
    const rows = page.locator('main .ux-all-tools li > a');
    await rows.first().focus();
    await page.keyboard.press('Tab');
    await expect(rows.nth(1)).toBeFocused();
    expect(await rows.nth(1).evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none');
    await page.keyboard.press('Shift+Tab');
    await expect(rows.first()).toBeFocused();
  });
