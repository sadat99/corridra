import { expect, test, type Page, type Route } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';
import { fixtureTenant, startP5cFixture } from './p5c-desk-fixture';
import { answerReads } from './p5c-desk-world';

// Option D lane 3, PR 1: the Inbox gets Paid services and Company link requests after its four lists. Both are the
// panels the desk already has; here they are drawn in the real Inbox page body (the P5c fixture) with the two
// endpoints answered by this file, so every request that leaves the page is counted. Nothing may be requested or
// counted before the tab is open and a list has passed the fresh authenticator check, or Load is pressed. With all
// six queues offered the layout budget shows five tabs in all: the first four and More, which holds Paid services and
// Company link requests behind a chooser.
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
  status: 'requested',
  region: 'CN',
  createdAt: '2026-11-20T09:00:00.000Z',
  updatedAt: '2026-11-20T09:00:00.000Z',
  claimed: false,
};
const serviceDetail = {
  request: { ...serviceRequest, claimedByThisTeam: false },
  service: { title: 'Invented buying trip help' },
  need: { text: 'Synthetic need text', preferredFrom: null, preferredTo: null, region: 'CN' },
  quotes: [],
  orderIntent: null,
  events: [],
  lastSeq: 1,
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
  // `serviceLists` counts every list request, `servicesRead` only the ones the server answered.
  const requests = { services: 0, links: 0, serviceLists: 0, servicesRead: 0 };
  let verified = !options.stale;
  // Registered after the shared answers, so these two endpoints are answered here.
  await page.route('**/verify-totp', (route) => {
    verified = true;
    return route.fulfill({ json: { token: 'invented', user: { id: 'invented' } } });
  });
  const refuse = (route: Route) =>
    route.fulfill({
      status: 401,
      json: { error: 'Confirm your authenticator code.', code: 'STEP_UP_REQUIRED' },
    });
  await page.route('**/api/workspace/customer-service-requests**', (route) => {
    const url = route.request().url();
    requests.services += 1;
    if (url.includes('scope=list')) requests.serviceLists += 1;
    if (!verified) return refuse(route);
    if (url.includes('scope=list')) requests.servicesRead += 1;
    return route.fulfill({
      json: url.includes('scope=detail') ? serviceDetail : { requests: [serviceRequest] },
    });
  });
  await page.route('**/api/workspace/customer-organisation-links**', (route) => {
    requests.links += 1;
    return verified ? route.fulfill({ json: linkQueue }) : refuse(route);
  });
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
  return {
    requests,
    /** The authenticator check lapses: the two endpoints refuse again until a code is accepted. */
    expire: () => {
      verified = false;
    },
  };
}
const tablist = (page: Page) => page.getByRole('tablist', { name: 'Inbox lists' });
const tab = (page: Page, name: string) => tablist(page).getByRole('tab', { name, exact: true });
const more = (page: Page, name: string) =>
  page.getByRole('group', { name: 'More Inbox lists' }).getByRole('button', { name, exact: true });
const loadServices = (page: Page) =>
  page.getByRole('button', { name: 'Load Paid Service Requests' });
const loadLinks = (page: Page) => page.getByRole('button', { name: 'Load Company Link Requests' });
const invented = (page: Page, text: string) => page.getByText(text, { exact: true });

test.describe('Inbox tabs five and six', () => {
  test('the Inbox shows four tabs and More, which holds Paid services and Company link requests, with no number in any label', async ({
    page,
  }) => {
    await open(page);
    await expect(tablist(page).getByRole('tab')).toHaveText([
      'Problem reports',
      'Erasure requests',
      'Programme applications',
      'Helper interest',
      'More',
    ]);
    expect(await tablist(page).innerText()).not.toMatch(/\d/);
    expect(await page.locator('#workspace-navigation').innerText()).not.toMatch(/\d/);
    await tab(page, 'More').click();
    await expect(
      page.getByRole('group', { name: 'More Inbox lists' }).getByRole('button'),
    ).toHaveText(['Paid services', 'Company link requests']);
    await expect(more(page, 'Paid services')).toHaveAttribute('aria-pressed', 'true');
    await expect(loadServices(page)).toBeVisible();
  });

  test('a tab that is not offered is absent, and with five queues or fewer there is no More', async ({
    page,
  }) => {
    await open(page, { services: false, links: false });
    await expect(tab(page, 'Helper interest')).toBeVisible();
    await expect(tab(page, 'Paid services')).toHaveCount(0);
    await expect(tab(page, 'More')).toHaveCount(0);
    // Five queues each keep a tab.
    await open(page, { links: false });
    await expect(tab(page, 'Paid services')).toBeVisible();
    await expect(tab(page, 'More')).toHaveCount(0);
  });

  test('opening the Inbox sends no request to the paid services or link endpoints, even when the address names their tab', async ({
    page,
  }) => {
    const { requests } = await open(page);
    // Helper interest gets its tab once its register answers, so until then there are five queues and Paid services
    // has a tab of its own. Wait for the settled six-queue row (Helper interest and More), not that first row.
    await expect(tab(page, 'Helper interest')).toBeVisible();
    await expect(tab(page, 'More')).toBeVisible();
    await page.waitForLoadState('networkidle');
    await tab(page, 'More').click();
    await expect(loadServices(page)).toBeVisible();
    await more(page, 'Company link requests').click();
    await expect(loadLinks(page)).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(requests).toMatchObject({ services: 0, links: 0 });
    // The same when the address names the queue.
    for (const named of ['services', 'links']) {
      const again = await open(page, { tab: named });
      await expect(tablist(page).getByRole('tab', { selected: true })).toBeVisible();
      await page.waitForLoadState('networkidle');
      expect(again.requests).toMatchObject({ services: 0, links: 0 });
    }
  });

  test('an address names its queue: ?tab=services and ?tab=links both select More, on the queue named', async ({
    page,
  }) => {
    await open(page, { tab: 'services' });
    await expect(tablist(page).getByRole('tab', { selected: true })).toHaveText('More');
    await expect(more(page, 'Paid services')).toHaveAttribute('aria-pressed', 'true');
    await expect(loadServices(page)).toBeVisible();
    await open(page, { tab: 'links' });
    await expect(tablist(page).getByRole('tab', { selected: true })).toHaveText('More');
    await expect(more(page, 'Company link requests')).toHaveAttribute('aria-pressed', 'true');
    await expect(loadLinks(page)).toBeVisible();
    await expect(loadServices(page)).toHaveCount(0);
    // With five queues, Paid services has its own tab and the address selects it.
    await open(page, { tab: 'services', links: false });
    await expect(tablist(page).getByRole('tab', { selected: true })).toHaveText('Paid services');
  });

  test('Load reads Paid services once, and the check it passed loads the Company link requests queue when it is chosen', async ({
    page,
  }) => {
    const { requests } = await open(page);
    await tab(page, 'More').click();
    await loadServices(page).click();
    await expect(invented(page, 'Invented buying trip help')).toBeVisible();
    expect(requests).toMatchObject({ serviceLists: 1, links: 0 });
    expect(await tablist(page).innerText()).not.toMatch(/\d/);
    await more(page, 'Company link requests').click();
    await expect(invented(page, 'Invented Machinery Co')).toBeVisible();
    expect(requests).toMatchObject({ serviceLists: 1, links: 1 });
    expect(await tablist(page).innerText()).not.toMatch(/\d/);
  });

  test('Load from the keyboard moves focus to the Paid services panel, and the heading stays at level two', async ({
    page,
  }) => {
    await open(page, { tab: 'services' });
    await loadServices(page).focus();
    await page.keyboard.press('Enter');
    await expect(invented(page, 'Invented buying trip help')).toBeVisible();
    await expect(page.locator('#inbox-service-requests')).toBeFocused();
    // No level is skipped from the page title: the panel's heading is an h2 like the other lists.
    await expect(
      page.locator('#inbox-service-requests').getByRole('heading', { level: 2 }),
    ).toHaveCount(1);
    await expect(page.locator('#inbox-service-requests h3')).toHaveCount(0);
  });

  test('a stale authenticator shows the re-verify line, no request list and no number; after the code is accepted the list is read once and a typed quote is kept', async ({
    page,
  }) => {
    const { requests, expire } = await open(page, { tab: 'services' });
    await loadServices(page).click();
    await page.getByRole('button', { name: 'Open Invented buying trip help for' }).click();
    const scope = page.getByLabel('Scope (start with Synthetic)');
    await scope.fill('Synthetic scope typed before the check');
    // The authenticator lapses while the form is open; reloading the list is refused for the check.
    expire();
    await page.getByRole('button', { name: 'Reload the List' }).click();
    await expect(page.getByTestId('reverify-line')).toBeVisible();
    expect(await tablist(page).innerText()).not.toMatch(/\d/);
    expect(requests.links).toBe(0);
    const before = requests.servicesRead;
    await page.getByRole('button', { name: 'Confirm Code' }).click();
    const check = page.getByRole('dialog', { name: 'Confirm it is you' });
    await check.getByLabel('Six-digit code').fill('123456');
    await check.getByRole('button', { name: 'Confirm and continue' }).click();
    await expect(page.getByTestId('reverify-line')).toHaveCount(0);
    await expect.poll(() => requests.servicesRead).toBe(before + 1);
    await page.waitForLoadState('networkidle');
    expect(requests.servicesRead).toBe(before + 1);
    await expect(scope).toHaveValue('Synthetic scope typed before the check');
  });

  test('a stale authenticator on the first Load shows only the line and no list; the code then loads the list exactly once', async ({
    page,
  }) => {
    const { requests } = await open(page, { stale: true, tab: 'services' });
    await loadServices(page).click();
    await expect(page.getByTestId('reverify-line')).toBeVisible();
    await expect(invented(page, 'Invented buying trip help')).toHaveCount(0);
    expect(await tablist(page).innerText()).not.toMatch(/\d/);
    expect(requests.links).toBe(0);
    await page.getByRole('button', { name: 'Confirm Code' }).click();
    const check = page.getByRole('dialog', { name: 'Confirm it is you' });
    await check.getByLabel('Six-digit code').fill('123456');
    await check.getByRole('button', { name: 'Confirm and continue' }).click();
    await expect(invented(page, 'Invented buying trip help')).toBeVisible();
    await expect(page.getByTestId('reverify-line')).toHaveCount(0);
    await page.waitForLoadState('networkidle');
    expect(requests.servicesRead).toBe(1);
  });

  test('after the check passed and then lapsed, choosing Company link requests from the keyboard shows the re-verify line, opens no dialog and keeps focus on the chooser', async ({
    page,
  }) => {
    const { requests, expire } = await open(page, { tab: 'services' });
    await loadServices(page).click();
    await expect(invented(page, 'Invented buying trip help')).toBeVisible();
    expire();
    await more(page, 'Company link requests').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('reverify-line')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(more(page, 'Company link requests')).toBeFocused();
    await expect(invented(page, 'Invented Machinery Co')).toHaveCount(0);
    // The queue waits: it asked once, and nothing more is sent until Load or the code.
    await page.waitForLoadState('networkidle');
    expect(requests.links).toBe(1);
    // Load is the person's own step: it may open the in-place check, and the code then loads the queue.
    await loadLinks(page).click();
    const check = page.getByRole('dialog', { name: 'Confirm it is you' });
    await check.getByLabel('Six-digit code').fill('123456');
    await check.getByRole('button', { name: 'Confirm and continue' }).click();
    await expect(invented(page, 'Invented Machinery Co')).toBeVisible();
  });

  for (const role of ['operator', 'reviewer', 'viewer']) {
    test(`a ${role} sees the denied Inbox and no request is sent`, async ({ page }) => {
      const { requests } = await open(page, { role, tab: 'services' });
      await expect(page.getByText('Only owners and admins can open the Inbox.')).toBeVisible();
      await expect(page.locator('[role="tablist"]')).toHaveCount(0);
      await page.waitForLoadState('networkidle');
      expect(requests).toMatchObject({ services: 0, links: 0 });
    });
  }

  test('the tab row works from the keyboard across four tabs and More', async ({ page }) => {
    await open(page);
    await tab(page, 'Problem reports').focus();
    await page.keyboard.press('End');
    await expect(tab(page, 'More')).toBeFocused();
    await expect(tab(page, 'More')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tabpanel', { name: 'More' })).toBeVisible();
    await page.keyboard.press('Home');
    await expect(tab(page, 'Problem reports')).toHaveAttribute('aria-selected', 'true');
  });

  test('six queues at 320, 1024 and 1920 have no sideways scroll and are axe clean, including More (screenshots when LANE3_SHOTS names a folder)', async ({
    page,
  }) => {
    const folder = process.env.LANE3_SHOTS;
    if (folder) mkdirSync(folder, { recursive: true });
    const clean = async () => {
      const axe = await new AxeBuilder({ page })
        .include('main')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(axe.violations.map((v) => v.id)).toEqual([]);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    };
    for (const width of [320, 390, 768, 1024, 1440, 1920]) {
      await open(page, { width, height: width < 700 ? 844 : 900 });
      await tab(page, 'More').click();
      await loadServices(page).click();
      await expect(invented(page, 'Invented buying trip help')).toBeVisible();
      await clean();
      if (folder) await page.screenshot({ path: `${folder}/inbox-services-${width}.png` });
      // The other queue under More.
      await more(page, 'Company link requests').click();
      await expect(invented(page, 'Invented Machinery Co')).toBeVisible();
      await clean();
      await expect(tab(page, 'More')).toHaveAttribute('aria-selected', 'true');
      if (folder) await page.screenshot({ path: `${folder}/inbox-more-${width}.png` });
    }
  });
});
