import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';
import { fixtureTenant, startP5cFixture } from './p5c-desk-fixture';
import { answerReads } from './p5c-desk-world';

// Option D lane 3, PR 1: the Inbox gets Paid services and Company link requests after its four lists. Both are the
// panels the desk already has; here they are drawn in the real Inbox page body (the P5c fixture) with the two
// endpoints answered by this file, so every request that leaves the page is counted. Nothing may be requested or
// counted before the tab is open and a list has passed the fresh authenticator check, or Load is pressed.
let fixture: Awaited<ReturnType<typeof startP5cFixture>>;
test.beforeAll(async () => {
  fixture = await startP5cFixture();
});
test.afterAll(async () => {
  await fixture.close();
});

const claim = '00000000-0000-4000-8000-0000000000d1';
const serviceRequest = {
  id: '00000000-0000-4000-8000-0000000000d2',
  workspaceName: 'Invented Customer Workspace',
  serviceTitle: 'Invented buying trip help',
  contextKind: 'request',
  contextLabel: 'Invented request',
  status: 'submitted',
  region: 'CN',
  createdAt: '2026-11-20T09:00:00.000Z',
  updatedAt: '2026-11-20T09:00:00.000Z',
  claimed: false,
};
const linkQueue = {
  scope: 'open',
  synthetic: true,
  nextAfter: null,
  items: [
    {
      claimId: claim,
      workspaceId: '00000000-0000-4000-8000-0000000000d3',
      workspaceName: 'Invented Customer Workspace',
      kind: 'EXISTING',
      state: 'pending',
      version: 1,
      filedAt: '2026-11-20T09:00:00.000Z',
      legalName: 'Invented Machinery Co',
      country: 'DE',
      redacted: false,
      evidenceCount: 2,
      candidateCount: 1,
    },
  ],
};

type Options = {
  role?: string;
  width?: number;
  height?: number;
  tab?: string;
  services?: boolean;
  links?: boolean;
  /** The two endpoints refuse for the authenticator check until a code is accepted. */
  stale?: boolean;
};
async function open(page: Page, options: Options = {}) {
  const { role = 'owner', width = 1440, height = 900, services = true, links = true } = options;
  await page.setViewportSize({ width, height });
  await answerReads(page, { role });
  const requests = { services: 0, links: 0, serviceLists: 0 };
  let verified = !options.stale;
  // Registered after the shared answers, so these two endpoints are answered here.
  await page.route('**/verify-totp', (route) => {
    verified = true;
    return route.fulfill({ json: { token: 'invented', user: { id: 'invented' } } });
  });
  const answer =
    (name: 'services' | 'links', body: unknown) => (route: import('@playwright/test').Route) => {
      requests[name] += 1;
      if (name === 'services' && route.request().url().includes('scope=list'))
        requests.serviceLists += 1;
      return verified
        ? route.fulfill({ json: body })
        : route.fulfill({
            status: 401,
            json: { error: 'Confirm your authenticator code.', code: 'STEP_UP_REQUIRED' },
          });
    };
  await page.route(
    '**/api/workspace/customer-service-requests**',
    answer('services', { requests: [serviceRequest] }),
  );
  await page.route('**/api/workspace/customer-organisation-links**', answer('links', linkQueue));
  const words = new URLSearchParams({
    workspace: fixtureTenant,
    v41: 'on',
    role,
    reports: 'on',
    applications: 'on',
    services: services ? 'on' : 'off',
    links: links ? 'on' : 'off',
  });
  if (options.tab) words.set('tab', options.tab);
  await page.goto(`${fixture.origin}/operator/inbox?${words}`);
  return requests;
}
const tablist = (page: Page) => page.getByRole('tablist', { name: 'Inbox lists' });

test.describe('Inbox tabs five and six', () => {
  test('the Inbox lists Paid services and Company link requests after the four lists, with no number in any label', async ({
    page,
  }) => {
    await open(page);
    await expect(tablist(page).getByRole('tab')).toHaveText([
      'Problem reports',
      'Erasure requests',
      'Programme applications',
      'Helper interest',
      'Paid services',
      'Company link requests',
    ]);
    expect(await tablist(page).innerText()).not.toMatch(/\d/);
    expect(await page.locator('#workspace-navigation').innerText()).not.toMatch(/\d/);
  });

  test('a tab that is not offered is absent', async ({ page }) => {
    await open(page, { services: false, links: false });
    await expect(tablist(page).getByRole('tab', { name: 'Helper interest' })).toBeVisible();
    await expect(tablist(page).getByRole('tab', { name: 'Paid services' })).toHaveCount(0);
    await expect(tablist(page).getByRole('tab', { name: 'Company link requests' })).toHaveCount(0);
  });

  test('opening the Inbox sends no request to the paid services or link endpoints, even when their tab is the one in the address', async ({
    page,
  }) => {
    const requests = await open(page);
    await expect(tablist(page).getByRole('tab', { name: 'Paid services' })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await tablist(page).getByRole('tab', { name: 'Paid services' }).click();
    await expect(page.getByRole('button', { name: 'Load Paid Service Requests' })).toBeVisible();
    await tablist(page).getByRole('tab', { name: 'Company link requests' }).click();
    await expect(page.getByRole('button', { name: 'Load Company Link Requests' })).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(requests).toEqual({ services: 0, links: 0, serviceLists: 0 });
    // The same when the address names the tab.
    for (const tab of ['services', 'links']) {
      const again = await open(page, { tab });
      await expect(tablist(page).getByRole('tab', { selected: true })).toBeVisible();
      await page.waitForLoadState('networkidle');
      expect(again).toEqual({ services: 0, links: 0, serviceLists: 0 });
    }
  });

  test('Load reads Paid services once, and the check it passed loads the Company link requests tab when it opens', async ({
    page,
  }) => {
    const requests = await open(page);
    await tablist(page).getByRole('tab', { name: 'Paid services' }).click();
    await page.getByRole('button', { name: 'Load Paid Service Requests' }).click();
    await expect(page.getByText('Invented buying trip help', { exact: true })).toBeVisible();
    expect(requests).toMatchObject({ serviceLists: 1, links: 0 });
    expect(await tablist(page).innerText()).not.toMatch(/\d/);
    await tablist(page).getByRole('tab', { name: 'Company link requests' }).click();
    await expect(page.getByText('Invented Machinery Co', { exact: true })).toBeVisible();
    expect(requests).toMatchObject({ serviceLists: 1, links: 1 });
    expect(await tablist(page).innerText()).not.toMatch(/\d/);
  });

  test('a stale authenticator shows the re-verify line, no request list and no number; after the code is accepted the tab loads', async ({
    page,
  }) => {
    const requests = await open(page, { stale: true, tab: 'services' });
    await page.getByRole('button', { name: 'Load Paid Service Requests' }).click();
    await expect(page.getByTestId('reverify-line')).toBeVisible();
    await expect(page.getByText('Invented buying trip help', { exact: true })).toHaveCount(0);
    expect(await tablist(page).innerText()).not.toMatch(/\d/);
    expect(requests.links).toBe(0);
    await page.getByRole('button', { name: 'Confirm Code' }).click();
    const check = page.getByRole('dialog', { name: 'Confirm it is you' });
    await check.getByLabel('Six-digit code').fill('123456');
    await check.getByRole('button', { name: 'Confirm and continue' }).click();
    await expect(page.getByText('Invented buying trip help', { exact: true })).toBeVisible();
    await expect(page.getByTestId('reverify-line')).toHaveCount(0);
  });

  for (const role of ['operator', 'reviewer', 'viewer']) {
    test(`a ${role} sees the denied Inbox and no request is sent`, async ({ page }) => {
      const requests = await open(page, { role, tab: 'services' });
      await expect(page.getByText('Only owners and admins can open the Inbox.')).toBeVisible();
      await expect(page.locator('[role="tablist"]')).toHaveCount(0);
      await page.waitForLoadState('networkidle');
      expect(requests).toEqual({ services: 0, links: 0, serviceLists: 0 });
    });
  }

  test('both new tabs are axe clean with no sideways scroll at 390, 768 and 1440 (screenshots when LANE3_SHOTS names a folder)', async ({
    page,
  }) => {
    const folder = process.env.LANE3_SHOTS;
    if (folder) mkdirSync(folder, { recursive: true });
    for (const width of [390, 768, 1440]) {
      await open(page, { width, height: width < 700 ? 844 : 900 });
      for (const [name, load, text] of [
        ['services', 'Load Paid Service Requests', 'Invented buying trip help'],
        ['links', 'Load Company Link Requests', 'Invented Machinery Co'],
      ] as const) {
        await tablist(page)
          .getByRole('tab', {
            name: name === 'services' ? 'Paid services' : 'Company link requests',
          })
          .click();
        const button = page.getByRole('button', { name: load });
        if (await button.isVisible()) await button.click();
        await expect(page.getByText(text, { exact: true })).toBeVisible();
        const axe = await new AxeBuilder({ page })
          .include('main')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze();
        expect(axe.violations.map((v) => v.id)).toEqual([]);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        ).toBe(true);
        if (folder) await page.screenshot({ path: `${folder}/inbox-${name}-${width}.png` });
      }
    }
  });
});
