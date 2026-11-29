import { test, expect, type Page } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { clearSignInLimits, totp } from './operator-signin';
import { ensureRoleScope } from './role-scope';

// Direct-link denial in the real app (Operator OS Option D: navigation grants nothing). A person whose role may not open
// a page, and who types its address, is refused exactly as before the new shell: the same server redirect or the same
// note, first in the page, with a way back to Today. The sidebar and All Tools never offered the page; this proves the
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

test('a role that may not open a page is refused exactly as before, whatever the new menu shows', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await signIn(page);
  const seed = JSON.parse(await readFile('.cache/part03-browser.json', 'utf8'));
  const local = JSON.parse(await readFile('.cache/part03-local.json', 'utf8'));
  const scope = {
    admin: await ensureRoleScope(seed.principalId, local.ownerPassword, 'admin'),
    operator: await ensureRoleScope(seed.principalId, local.ownerPassword, 'operator'),
    reviewer: await ensureRoleScope(seed.principalId, local.ownerPassword, 'reviewer'),
    viewer: await ensureRoleScope(seed.principalId, local.ownerPassword, 'viewer'),
  };

  // Sections: the server sends the person to Today with the unavailable flag and the note first in the page.
  for (const [role, path] of [
    ['operator', '/operator/settings'],
    ['viewer', '/operator/network'],
    ['reviewer', '/operator/health'],
  ] as const) {
    await page.goto(`${path}?workspace=${scope[role]}`);
    await page.waitForURL((url) => url.searchParams.get('unavailable') === '1');
    expect(new URL(page.url()).pathname, `${role} ${path}`).toBe('/operator');
    const alert = page.getByRole('alert').first();
    await expect(alert, `${role} ${path}`).toContainText(sectionNote);
    // The sidebar did not offer it, and All Tools offers the role a way back to Today.
    await expect(
      page.locator('#workspace-navigation').getByRole('link', { name: 'Today', exact: true }),
    ).toBeVisible();
  }

  // The Inbox page: the same refusal note, first in the page, for a role that does not triage.
  await page.goto(`/operator/inbox?workspace=${scope.operator}`);
  await expect(page.getByRole('alert').first()).toContainText(
    'Only owners and admins can open the Inbox.',
  );
  await expect(
    page.locator('#workspace-navigation').getByRole('link', { name: 'Inbox' }),
  ).toHaveCount(0);

  // The Invoice Issuer: an admin is never shown the form. With the issuer switch off the page does not exist (404);
  // with it on the page says it is for the owner. Either way no issuer field is drawn.
  const issuer = await page.goto(`/operator/invoice-issuer?workspace=${scope.admin}`);
  if (issuer!.status() !== 404)
    await expect(page.getByText(/This page is for the workspace owner/)).toBeVisible();
  await expect(page.getByLabel(/Legal name|Company name/i)).toHaveCount(0);
});
