import { expect, test, type Page, type Route } from '@playwright/test';
import { fixtureTenant, startP5cFixture } from './p5c-desk-fixture';
import { answerReads } from './p5c-desk-world';

// Option D lane 3, PR 2 (S06, S07; ADR-095 section 1): the Delegations page and its two programme pages, drawn as the
// server pages draw them (the P5c fixture) with the Delegations route answered by this file, so every read that leaves
// the page is counted. Corridra-managed is for every staff role; Independent organisers and Applications are for owners
// and admins only, and the independent list reads and counts nothing before Load and the fresh check.
let fixture: Awaited<ReturnType<typeof startP5cFixture>>;
test.beforeAll(async () => {
  fixture = await startP5cFixture();
});
test.afterAll(async () => {
  await fixture.close();
});

const managedId = '00000000-0000-4000-8000-0000000000e1';
const independentId = '00000000-0000-4000-8000-0000000000e2';
const missionId = '00000000-0000-4000-8000-0000000000e3';
const managedOverview = {
  view: 'corridra',
  role: 'owner',
  programmes: [
    {
      id: managedId,
      name: 'Invented Canton Fair buying trip',
      reportingPurpose: 'Invented reporting for the chamber of commerce',
      createdAt: '2026-11-01T09:00:00.000Z',
    },
  ],
  programmeTotal: 1,
};
const managedDetail = {
  kind: 'corridra',
  programme: managedOverview.programmes[0],
  participants: [
    { reference: 'P-001', missionId, missionStatus: 'MEETINGS' },
    {
      reference: 'P-002',
      missionId: '00000000-0000-4000-8000-0000000000e4',
      missionStatus: 'ACTIVE',
    },
  ],
  publications: [
    {
      id: '00000000-0000-4000-8000-0000000000e5',
      missionId,
      createdAt: '2026-11-05T09:00:00.000Z',
      revoked: false,
    },
  ],
  links: [
    {
      id: '00000000-0000-4000-8000-0000000000e6',
      audience: 'INSTITUTION_REPORT',
      expiresAt: '2099-12-01T09:00:00.000Z',
      revoked: false,
    },
  ],
  capped: false,
};
const independentRow = {
  programmeId: independentId,
  workspaceId: '00000000-0000-4000-8000-0000000000e7',
  title: 'Invented machinery delegation to Guangzhou',
  organiser: 'Invented Dhaka Agro Traders Association',
  address: 'invented-machinery-delegation-abcdefghij',
  pageState: 'OPEN',
  pageVersion: 2,
  publishedAt: '2026-11-10T09:00:00.000Z',
  closesAt: '2026-12-20T09:00:00.000Z',
  startsOn: '2027-04-12',
  endsOn: '2027-04-18',
  archived: false,
  counts: { applications: { SUBMITTED: 3, DECLINED: 1 }, registrations: 2 },
};
const withdrawnRow = {
  ...independentRow,
  programmeId: '00000000-0000-4000-8000-0000000000e8',
  title: 'Invented trade fair visit',
  pageState: 'WITHDRAWN',
  startsOn: undefined,
  endsOn: undefined,
  counts: { applications: {}, registrations: 0 },
};
const independentDetail = {
  kind: 'independent',
  ...independentRow,
  history: [
    { version: 2, publishedAt: '2026-11-10T09:00:00.000Z', closesAt: '2026-12-20T09:00:00.000Z' },
    {
      version: 1,
      publishedAt: '2026-11-01T09:00:00.000Z',
      closesAt: '2026-12-01T09:00:00.000Z',
      withdrawnAt: '2026-11-09T09:00:00.000Z',
    },
  ],
};

type Options = {
  role?: string;
  width?: number;
  height?: number;
  flags?: Record<string, string>;
  /** The independent reads refuse for the authenticator check until a code is accepted. */
  stale?: boolean;
};
async function open(page: Page, path: string, options: Options = {}) {
  const { role = 'owner', width = 1440, height = 900 } = options;
  await page.setViewportSize({ width, height });
  await answerReads(page, { role });
  const reads = { managed: 0, independent: 0, independentAnswered: 0, detail: 0 };
  let verified = !options.stale;
  await page.route('**/verify-totp', (route) => {
    verified = true;
    return route.fulfill({ json: { token: 'invented', user: { id: 'invented' } } });
  });
  const refuse = (route: Route) =>
    route.fulfill({
      status: 401,
      json: { error: 'Verify your authenticator again to continue', code: 'STEP_UP_REQUIRED' },
    });
  await page.route('**/api/team-delegations/**', (route) => {
    const url = new URL(route.request().url());
    const action = url.pathname.split('/').pop();
    if (action === 'overview' && url.searchParams.get('view') === 'corridra') {
      reads.managed += 1;
      return route.fulfill({ json: managedOverview });
    }
    if (action === 'overview') {
      reads.independent += 1;
      if (!verified) return refuse(route);
      reads.independentAnswered += 1;
      return route.fulfill({
        json: {
          view: 'independent',
          programmes: [independentRow, withdrawnRow],
          total: 2,
          nextAfter: null,
        },
      });
    }
    reads.detail += 1;
    if (url.searchParams.get('kind') === 'corridra') return route.fulfill({ json: managedDetail });
    if (!verified) return refuse(route);
    return route.fulfill({ json: independentDetail });
  });
  const words = new URLSearchParams({
    workspace: fixtureTenant,
    v41: 'on',
    role,
    ...options.flags,
  });
  await page.goto(`${fixture.origin}${path}?${words}`);
  return reads;
}
const tabs = (page: Page) =>
  page.getByRole('tablist', { name: 'Delegations views' }).getByRole('tab');
const main = (page: Page) => page.locator('main');

test.describe('Delegations overview (S06)', () => {
  test('an owner sees three views in order; the Applications view links to the Inbox applications tab', async ({
    page,
  }) => {
    const reads = await open(page, '/operator/delegations');
    await expect(page.getByRole('heading', { level: 1, name: 'Delegations' })).toBeVisible();
    await expect(tabs(page)).toHaveText([
      'Corridra-managed',
      'Independent organisers',
      'Applications',
    ]);
    await expect(
      page.getByRole('link', { name: 'Invented Canton Fair buying trip' }),
    ).toBeVisible();
    expect(reads.managed).toBe(1);
    await tabs(page).nth(2).click();
    const link = page.getByRole('link', { name: 'Open Programme Applications' });
    await expect(link).toHaveAttribute(
      'href',
      `/operator/inbox?workspace=${fixtureTenant}&tab=applications`,
    );
    expect(reads.independent).toBe(0);
  });

  test('ADR-099: the three views are underlined tabs, not a second pill track, and the row scrolls inside itself on a phone', async ({
    page,
  }) => {
    await open(page, '/operator/delegations', { width: 390, height: 844 });
    await expect(tabs(page)).toHaveCount(3);
    const list = page.getByRole('tablist', { name: 'Delegations views' });
    const fit = await list.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        page: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        underline: style.borderBottomWidth,
        wrap: style.flexWrap,
        scrolls: style.overflowX,
        track: style.backgroundColor === 'rgba(0, 0, 0, 0)',
      };
    });
    expect(fit).toEqual({
      page: true,
      underline: '1px',
      wrap: 'nowrap',
      scrolls: 'auto',
      track: true,
    });
    for (const tab of await tabs(page).all())
      expect((await tab.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });

  for (const role of ['admin'])
    test(`an ${role} sees the same three views`, async ({ page }) => {
      await open(page, '/operator/delegations', { role });
      await expect(tabs(page)).toHaveText([
        'Corridra-managed',
        'Independent organisers',
        'Applications',
      ]);
    });

  for (const role of ['operator', 'reviewer', 'viewer'])
    test(`a ${role} sees Corridra-managed only; the other views and their reads do not exist`, async ({
      page,
    }) => {
      const reads = await open(page, '/operator/delegations', {
        role,
        flags: { tab: 'independent' },
      });
      await expect(tabs(page)).toHaveText(['Corridra-managed']);
      await expect(
        page.getByRole('link', { name: 'Invented Canton Fair buying trip' }),
      ).toBeVisible();
      await expect(page.getByRole('button', { name: 'Load Independent Programmes' })).toHaveCount(
        0,
      );
      await expect(page.getByRole('link', { name: 'Open Programme Applications' })).toHaveCount(0);
      expect(reads.independent).toBe(0);
    });

  for (const role of ['contributor', 'customer'])
    test(`a ${role} session gets the plain denial and no read is sent`, async ({ page }) => {
      const reads = await open(page, '/operator/delegations', { role });
      await expect(main(page).getByRole('alert')).toHaveText('Your role cannot open Delegations.');
      await expect(page.getByRole('tab')).toHaveCount(0);
      expect(reads).toEqual({ managed: 0, independent: 0, independentAnswered: 0, detail: 0 });
    });

  test('Independent organisers shows no number until the fresh check passes, then reads once', async ({
    page,
  }) => {
    const reads = await open(page, '/operator/delegations', {
      stale: true,
      flags: { tab: 'independent' },
    });
    const panel = page.getByRole('tabpanel', { name: 'Independent organisers' });
    await expect(panel).toBeVisible();
    await expect(panel.getByRole('status')).toHaveText(
      'Choose Load to read the independent programmes. Nothing is read or counted until then.',
    );
    expect(await panel.innerText()).not.toMatch(/\d/);
    expect(reads.independent).toBe(0);
    await panel.getByRole('button', { name: 'Load Independent Programmes' }).click();
    const check = page.getByRole('dialog', { name: 'Confirm it is you' });
    await expect(check).toBeVisible();
    expect(await panel.innerText()).not.toMatch(/\d/);
    expect(reads.independentAnswered).toBe(0);
    await check.getByLabel('Six-digit code').fill('123456');
    await check.getByRole('button', { name: 'Confirm and continue' }).click();
    await expect(
      panel.getByRole('link', { name: 'Invented machinery delegation to Guangzhou' }),
    ).toBeVisible();
    await expect(panel.getByText('Showing 2 of 2 loaded, 2 in all.')).toBeVisible();
    // The counts leave out applications made before staff could read them; the list says so once, under the summary.
    await expect(
      panel.getByText('Applications made before staff could read applications are not counted.'),
    ).toHaveCount(1);
    await expect(panel.getByText('Applications: 4')).toBeVisible();
    await expect(panel.getByText('Registrations: 2')).toBeVisible();
    expect(reads.independent).toBe(2);
    expect(reads.independentAnswered).toBe(1);
  });

  test('closing the check reads nothing and says nothing was changed', async ({ page }) => {
    const reads = await open(page, '/operator/delegations', {
      stale: true,
      flags: { tab: 'independent' },
    });
    const panel = page.getByRole('tabpanel', { name: 'Independent organisers' });
    await panel.getByRole('button', { name: 'Load Independent Programmes' }).click();
    const check = page.getByRole('dialog', { name: 'Confirm it is you' });
    await expect(check).toBeVisible();
    await check.getByRole('button', { name: 'Not now' }).click();
    await expect(panel.getByRole('alert')).toHaveText(
      'Confirm your authenticator code to see this. Nothing was changed.',
    );
    expect(await panel.innerText()).not.toMatch(/\d/);
    expect(reads.independentAnswered).toBe(0);
  });

  test('the filters use stored states and the organiser’s dates only: no Cancelled choice and no Coming soon', async ({
    page,
  }) => {
    await open(page, '/operator/delegations', { flags: { tab: 'independent' } });
    const panel = page.getByRole('tabpanel', { name: 'Independent organisers' });
    await panel.getByRole('button', { name: 'Load Independent Programmes' }).click();
    await expect(panel.getByRole('link', { name: 'Invented trade fair visit' })).toBeVisible();
    const state = panel.getByLabel('Page state');
    await expect(state.locator('option')).toHaveText([
      'All',
      'Published and taking applications',
      'Published, applications closed',
      'Closed for more than 30 days: the page is no longer shown',
      'Not shown while the programme or workspace is archived',
      'Taken down',
    ]);
    await state.selectOption('WITHDRAWN');
    await expect(
      panel.getByRole('link', { name: 'Invented machinery delegation to Guangzhou' }),
    ).toHaveCount(0);
    await expect(panel.getByText('Showing 1 of 2 loaded, 2 in all.')).toBeVisible();
    await state.selectOption('');
    await panel.getByLabel("By the organiser's dates").selectOption('upcoming');
    await expect(panel.getByRole('link', { name: 'Invented trade fair visit' })).toHaveCount(0);
    const text = await main(page).innerText();
    expect(text).not.toMatch(/cancel/i);
    expect(text).not.toMatch(/coming soon/i);
  });

  test('a module that is not installed and lists that are not offered say so, with no control', async ({
    page,
  }) => {
    const reads = await open(page, '/operator/delegations', {
      flags: { desk: 'off', applications: 'off', delivery: 'off', tab: 'independent' },
    });
    await expect(
      page.getByText('Independent programmes are unavailable until the desk module is installed.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Load Independent Programmes' })).toHaveCount(0);
    await tabs(page).nth(2).click();
    await expect(
      page.getByText('Programme applications are not available in this environment.'),
    ).toBeVisible();
    await tabs(page).nth(0).click();
    await expect(
      page.getByText('Client and programme delivery is unavailable in this environment.'),
    ).toBeVisible();
    expect(reads).toEqual({ managed: 0, independent: 0, independentAnswered: 0, detail: 0 });
  });
});

test.describe('Programme pages (S07)', () => {
  test('a Corridra-managed programme shows five tabs, references and mission status, and where money is recorded; no amount', async ({
    page,
  }) => {
    const reads = await open(page, `/operator/delegations/corridra/${managedId}`, {
      role: 'operator',
    });
    await expect(
      page.getByRole('heading', { level: 1, name: 'Invented Canton Fair buying trip' }),
    ).toBeVisible();
    await expect(
      page
        .getByRole('navigation', { name: 'Breadcrumb' })
        .getByRole('link', { name: 'Delegations' }),
    ).toHaveAttribute('href', `/operator/delegations?workspace=${fixtureTenant}`);
    await expect(
      page.getByRole('tablist', { name: 'Programme views' }).getByRole('tab'),
    ).toHaveText(['Overview', 'People', 'Schedule', 'Delivery and Results', 'History']);
    await expect(
      page.getByText(
        "Money for a Corridra-managed programme is recorded on each participant's mission quote. Delegations shows no amount.",
      ),
    ).toBeVisible();
    await expect(page.getByText('1 of 2')).toBeVisible();
    await page.getByRole('tab', { name: 'People' }).click();
    await expect(page.getByRole('cell', { name: 'P-001', exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Meetings' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open Mission P-001' })).toHaveAttribute(
      'href',
      `/operator/missions/${missionId}?workspace=${fixtureTenant}`,
    );
    await page.getByRole('tab', { name: 'Delivery and Results' }).click();
    await expect(page.getByText('Institution report')).toBeVisible();
    await page.getByRole('tab', { name: 'History' }).click();
    await expect(page.getByText('Report published: P-001')).toBeVisible();
    for (const tab of ['Overview', 'People', 'Schedule', 'Delivery and Results', 'History']) {
      await page.getByRole('tab', { name: tab }).click();
      expect(await main(page).innerText()).not.toMatch(/(?:USD|EUR|BDT|CNY|GBP|[$€£৳¥])\s?\d/);
    }
    expect(reads.detail).toBe(1);
  });

  test('an independent programme shows counts only, unknown as unknown, and the results line says it is not built', async ({
    page,
  }) => {
    await open(page, `/operator/delegations/independent/${independentId}`);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Invented machinery delegation to Guangzhou' }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "An independent programme's fees are the organiser's own records. They are not Corridra revenue, and Corridra staff do not read them.",
      ),
    ).toBeVisible();
    await page.getByRole('tab', { name: 'People' }).click();
    const people = page.getByRole('tabpanel', { name: 'People' });
    await expect(
      people.getByText('Not known: the module that holds it is not installed.'),
    ).toBeVisible();
    await expect(people.getByText('Waiting for the organiser')).toBeVisible();
    await page.getByRole('tab', { name: 'Delivery and Results' }).click();
    await expect(
      page.getByText(
        'A published results report for independent programmes is not built yet, so there is nothing to show here.',
      ),
    ).toBeVisible();
    await page.getByRole('tab', { name: 'History' }).click();
    await expect(page.getByText('Page version 1')).toBeVisible();
    const text = await main(page).innerText();
    expect(text).not.toMatch(/coming soon/i);
    expect(text).not.toMatch(/(?:USD|EUR|BDT|CNY|GBP|[$€£৳¥])\s?\d/);
  });

  for (const role of ['operator', 'reviewer', 'viewer', 'contributor', 'customer'])
    test(`a ${role} opening an independent programme address gets the plain denial, a way back to Delegations and no read`, async ({
      page,
    }) => {
      const reads = await open(page, `/operator/delegations/independent/${independentId}`, {
        role,
      });
      await expect(main(page).getByRole('alert')).toHaveText(
        'Only owners and admins can open an independent programme. Corridra-managed programmes stay open to you.',
      );
      await expect(
        page
          .getByRole('navigation', { name: 'Breadcrumb' })
          .getByRole('link', { name: 'Delegations' }),
      ).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: 'Programme' })).toBeVisible();
      expect(reads.detail).toBe(0);
    });

  test('no link appears twice inside main on any of the three pages', async ({ page }) => {
    for (const path of [
      '/operator/delegations',
      `/operator/delegations/corridra/${managedId}`,
      `/operator/delegations/independent/${independentId}`,
    ]) {
      await open(page, path);
      await expect(main(page).getByRole('tab').first()).toBeVisible();
      const hrefs = await main(page)
        .locator('a[href]')
        .evaluateAll((links) => links.map((a) => a.getAttribute('href')));
      expect(new Set(hrefs).size, path).toBe(hrefs.length);
    }
  });
});
