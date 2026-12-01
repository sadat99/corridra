import { test, expect, type Page } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { clearSignInLimits, totp } from './operator-signin';
import { ensureRoleScope } from './role-scope';

// Direct-link denial in the real app (Operator OS Option D: navigation grants nothing). A person whose role may not open
// a page, and who types its address, is refused exactly as before the new shell: the same server redirect or the same
// note, first in the page, with a way back to Today. The menu, the Business landing, the family rows and All Tools never offered the page; this proves the
// server still turns the address away. Needs the team shell and section addresses on, so it runs in the
// production-switch step (it skips elsewhere). It adds one workspace per role, so it runs after the page budget spec.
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

const sectionNote = /This section is unavailable for your current workspace role/;
// Two passes in CI. Without these switches the Inbox and the Invoice Issuer pages do not exist (404); with both on
// (second pass) the pages exist and the role refusal itself is what is asserted.
const pagesExist =
  process.env.CORRIDRA_UX_TEAM_DESK_V41 === 'true' &&
  process.env.CORRIDRA_INVOICE_ISSUER === 'true';

async function scopes(page: Page) {
  await signIn(page);
  const seed = JSON.parse(await readFile('.cache/part03-browser.json', 'utf8'));
  const local = JSON.parse(await readFile('.cache/part03-local.json', 'utf8'));
  const make = (role: 'admin' | 'operator' | 'reviewer' | 'viewer') =>
    ensureRoleScope(seed.principalId, local.ownerPassword, role);
  return {
    admin: await make('admin'),
    operator: await make('operator'),
    reviewer: await make('reviewer'),
    viewer: await make('viewer'),
  };
}

test('sections: a role that may not open one lands on Today with the refusal note, and no row, landing line or tab offered it', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const scope = await scopes(page);
  // The place that would have offered it: the Business landing (Routes and Settings, System Status) or the Network
  // family row (Helpers).
  for (const [role, path, row, offeredOn] of [
    ['operator', '/operator/settings', 'Routes and Settings', '/operator/business'],
    ['viewer', '/operator/network', 'Helpers', '/operator/research'],
    ['reviewer', '/operator/health', 'System Status', '/operator/business'],
  ] as const) {
    await page.goto(`${path}?workspace=${scope[role]}`, { waitUntil: 'domcontentloaded' });
    // The address stays; the workspace shows Today with the refusal note first in the page.
    await expect(page.getByRole('alert').first(), `${role} ${path}`).toContainText(sectionNote);
    const menu = page.locator('#workspace-navigation');
    await expect(menu.getByRole('link', { name: 'Today', exact: true })).toBeVisible();
    // The row that leads to the refused section is not in the menu, and nothing offered it on the page that would.
    await expect(menu.getByRole('link', { name: row, exact: true }), `${role} ${row}`).toHaveCount(
      0,
    );
    await page.goto(`${offeredOn}?workspace=${scope[role]}`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main#main')).toBeVisible();
    await expect(
      page.locator('main#main').getByRole('link', { name: row, exact: true }),
      `${role} ${row} on ${offeredOn}`,
    ).toHaveCount(0);
  }
});

test('OV3-04 the Business landing lists only what the role may open, and a signed-out visit goes to sign in', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const scope = await scopes(page);
  const seed = JSON.parse(await readFile('.cache/part03-browser.json', 'utf8'));
  const six = [
    'Money',
    'Reports',
    'Routes and Settings',
    'Team and Access',
    'System Status',
    'All Tools',
  ];
  for (const [role, tenant, rows] of [
    ['owner', seed.tenantId, six],
    ['admin', scope.admin, six],
    ['operator', scope.operator, ['Money', 'Reports', 'System Status', 'All Tools']],
    ['reviewer', scope.reviewer, ['Money', 'Reports', 'All Tools']],
    ['viewer', scope.viewer, ['Money', 'Reports', 'All Tools']],
  ] as const) {
    await page.goto(`/operator/business?workspace=${tenant}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: 'Business' }), role).toBeVisible();
    await expect(
      page.getByRole('list', { name: 'Business pages' }).getByRole('link'),
      role,
    ).toHaveText([...rows]);
    await expect(page.locator('main a.ux-back'), role).toHaveCount(0);
  }
  await page.context().clearCookies();
  await page.goto('/operator/business');
  await page.waitForURL(/\/operator\/signin/);
  // Business is a parent, never a sign-in return: signing in comes back to Today.
  expect(new URL(page.url()).searchParams.get('next')).toBe('/operator');
});

test('OV3-06 the pages under Business and the Invoice Issuer have exactly one back link, to their parent', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await signIn(page);
  const seed = JSON.parse(await readFile('.cache/part03-browser.json', 'utf8'));
  const w = `?workspace=${seed.tenantId}`;
  for (const path of [
    '/operator/commercial',
    '/operator/delivery',
    '/operator/settings',
    '/operator/audit',
    '/operator/operations',
    '/operator/all-tools',
  ]) {
    await page.goto(path + w, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main a.ux-back'), path).toHaveCount(1);
    await expect(page.locator('main a.ux-back'), path).toHaveText('Back to Business');
    await expect(page.locator('main a.ux-back'), path).toHaveAttribute(
      'href',
      `/operator/business${w}`,
    );
    expect(
      await page
        .locator('main a[href]')
        .evaluateAll(
          (links, target) => links.filter((a) => a.getAttribute('href') === target).length,
          `/operator/business${w}`,
        ),
      `${path} no second link to Business`,
    ).toBe(1);
  }
  // A top page has none.
  for (const path of ['/operator/missions', '/operator/research', '/operator/business']) {
    await page.goto(path + w, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main#main'), path).toBeVisible();
    await expect(page.locator('main a.ux-back'), path).toHaveCount(0);
  }
  // The Invoice Issuer goes back to All Tools (owner decision N6); it exists in the second pass only.
  if (pagesExist) {
    await page.goto(`/operator/invoice-issuer${w}`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main a.ux-back')).toHaveCount(1);
    await expect(page.locator('main a.ux-back')).toHaveText('Back to All Tools');
    await expect(page.locator('main a.ux-back')).toHaveAttribute('href', `/operator/all-tools${w}`);
    await expect(page.getByRole('link', { name: /Back to Your Workspace/i })).toHaveCount(0);
  }
});

test(
  pagesExist
    ? 'with the Inbox page on: an operator gets the Inbox note (the Invoice Issuer page opens only for a workspace the person owns)'
    : 'with the Inbox and Invoice Issuer pages off: both addresses are a 404, and the menu has no Inbox row for an operator',
  async ({ page }) => {
    test.setTimeout(300_000);
    const scope = await scopes(page);
    const inbox = await page.goto(`/operator/inbox?workspace=${scope.operator}`, {
      waitUntil: 'domcontentloaded',
    });
    if (pagesExist) {
      expect(inbox!.status()).toBe(200);
      await expect(page.getByRole('alert').first()).toContainText(
        'Only owners and admins can open the Inbox.',
      );
    } else {
      expect(inbox!.status()).toBe(404);
      await expect(page.getByText('This page isn’t here.')).toBeVisible();
    }
    // The Inbox is a tab of the Commercial Work family row, and an operator is not offered it.
    await page.goto(`/operator/missions?workspace=${scope.operator}`, {
      waitUntil: 'domcontentloaded',
    });
    await expect(
      page
        .getByRole('navigation', { name: 'Commercial Work pages' })
        .getByRole('link', { name: 'Inbox', exact: true }),
    ).toHaveCount(0);

    // The Invoice Issuer. Off: the page does not exist. On: the page opens the workspace the person OWNS whatever
    // workspace the address names (chooseIssuerTenant), so this identity, which owns one, is never refused here; the
    // refusal of a person with no owned workspace (the owner-only note, never the form) is held by
    // tests/integration/invoice-issuer-access.test.ts.
    const issuer = await page.goto(`/operator/invoice-issuer?workspace=${scope.admin}`, {
      waitUntil: 'domcontentloaded',
    });
    expect(issuer!.status()).toBe(pagesExist ? 200 : 404);
    if (!pagesExist) await expect(page.getByLabel(/Legal name|Company name/i)).toHaveCount(0);
  },
);
