import { test, expect, signInCustomer } from '../fixtures';
import type { Page } from '@playwright/test';

// Account settings tabs (S28): All Tools has one home on a wide screen (the left bar foot) and one row below the
// rail breakpoint, the five tabs share one column and rhythm, and the closure block is grouped. Presentation only.
// The All Tools cases need CORRIDRA_UX_NAV=true on the server (serve with it set); the closure layout cases also need
// CORRIDRA_CUSTOMER_ACCOUNT_LIFECYCLE_ENABLED=true. Both skip themselves otherwise.
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'w1280', 'Runs once; it switches viewports itself.');
});

// Customer account v18 (owner, 5 Dec 2026): there are no tabs on More; the loops below find none and check the page once.
const tabs = ['Profile', 'Security', 'Privacy', 'Preferences', 'Workspaces'];
const allToolsLinks = (page: Page) => page.locator('a[href="/account/all-tools"]');

async function visibleCount(page: Page, selector: string) {
  return page
    .locator(selector)
    .evaluateAll(
      (nodes) => nodes.filter((node) => (node as HTMLElement).offsetParent !== null).length,
    );
}

async function openTab(page: Page, name: string) {
  const tab = page.getByRole('tab', { name, exact: true });
  if (await tab.count()) await tab.click();
  return tab.count();
}

test.describe('All Tools (navigation switch on)', () => {
  test.skip(process.env.CORRIDRA_UX_NAV !== 'true', 'Needs CORRIDRA_UX_NAV=true on the server.');

  for (const collapsed of [false, true])
    test(`the rail link All Tools is a 44 px target at 1440, ${collapsed ? 'collapsed' : 'expanded'}`, async ({
      page,
      context,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await signInCustomer(context);
      await page.goto('/account?view=more');
      if (collapsed) await page.locator('.ux-leftnav-collapse').click();
      const link = page.locator('a.ux-rail-tools');
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute('href', '/account/all-tools');
      await expect(page.getByRole('link', { name: 'All Tools', exact: true })).toHaveCount(1);
      const box = (await link.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
    });

  test('across the five tabs one All Tools link shows at 1440 and the phone row is hidden', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInCustomer(context);
    await page.goto('/account?view=more');
    expect(await visibleCount(page, 'a[href="/account/all-tools"]')).toBe(1);
    await expect(page.locator('.more18-railhidden')).toBeHidden();
    await expect(page.locator('a.ux-rail-tools')).toBeVisible();
  });

  test('at 390 the All Tools row of Help is the one visible link', async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInCustomer(context);
    await page.goto('/account?view=more');
    expect(await visibleCount(page, 'a[href="/account/all-tools"]')).toBe(1);
    const row = page.locator('.more18-railhidden a');
    await expect(row).toBeVisible();
    await expect(page.locator('a.ux-rail-tools')).toBeHidden();
    expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });

  for (const width of [1023, 1024])
    test(`at ${width} exactly one All Tools link is visible`, async ({ page, context }) => {
      await page.setViewportSize({ width, height: 900 });
      await signInCustomer(context);
      await page.goto('/account?view=more');
      expect(await visibleCount(page, 'a[href="/account/all-tools"]')).toBe(1);
    });
});

test.describe('All Tools (navigation switch off)', () => {
  test.skip(process.env.CORRIDRA_UX_NAV === 'true', 'Runs with the default switches.');

  test('Account has no All Tools link and Other ways in is an h3 in You', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInCustomer(context);
    await page.goto('/account?view=more');
    await expect(allToolsLinks(page)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Other ways in', level: 3 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Other ways in', level: 2 })).toHaveCount(0);
  });
});

for (const width of [320, 390, 768, 1024, 1440])
  test(`no sideways scroll on any Account tab at ${width}`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 900 });
    await signInCustomer(context);
    await page.goto('/account?view=more');
    for (const name of tabs) {
      if (!(await openTab(page, name))) continue;
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${name} at ${width}`).toBeLessThanOrEqual(0);
    }
  });

// Customer account v18 (canvas, owner, 3 Dec 2026): Sign Out is a card of its own at the end of More, below the three card
// groups, and the Security tab below no longer draws a second one. The row is at least 44 px high and has a gap above it.
test('Sign Out is its own card with a gap before it, and it is the only Sign Out button', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInCustomer(context);
  await page.goto('/account?view=more&tab=security');
  const signOut = page.getByRole('button', { name: 'Sign Out', exact: true });
  await expect(signOut).toHaveCount(1);
  await expect(signOut).toBeVisible();
  expect((await signOut.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const groups = page.locator('.more18 > nav');
  const a = (await groups.boundingBox())!;
  const b = (await signOut.boundingBox())!;
  expect(b.y - (a.y + a.height)).toBeGreaterThan(0);
});

test.describe('closure block layout (account module on)', () => {
  test.skip(
    process.env.CORRIDRA_CUSTOMER_ACCOUNT_LIFECYCLE_ENABLED !== 'true',
    'Needs CORRIDRA_CUSTOMER_ACCOUNT_LIFECYCLE_ENABLED=true on the server.',
  );
  const active = (erasure: unknown) => ({
    open: true,
    status: 'active',
    closedAt: null,
    undoUntil: null,
    canUndo: false,
    erasure,
    blockers: [],
  });
  const filed = {
    reference: 'ER-0001',
    filedAt: '2026-11-01T10:00:00.000Z',
    dueAt: '2026-12-01T10:00:00.000Z',
    status: 'received',
    note: null,
  };

  // Owner, 5 Dec 2026: closing the account and erasure sit in the "This device, close account, erasure" disclosure.
  async function openDeviceDisclosure(page: Page) {
    await page.getByText('This device, close account, erasure', { exact: true }).click();
  }

  async function mock(page: Page, state: unknown) {
    await page.route('**/api/customer-account-lifecycle', (route) =>
      route.fulfill({ contentType: 'application/json', body: JSON.stringify(state) }),
    );
  }

  test('at 1440 each row has its text on the start side and its button on the end side', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInCustomer(context);
    await mock(page, active(null));
    await page.goto('/account?view=more&tab=privacy');
    await openDeviceDisclosure(page);
    await expect(
      page.getByRole('heading', { name: 'Close Account or Ask for Erasure' }),
    ).toBeVisible();
    for (const name of ['Close Account', 'Ask for Erasure']) {
      const row = page.locator('.ux-account-row', {
        has: page.getByRole('heading', { name, level: 4 }),
      });
      const button = (await row.getByRole('button', { name, exact: true }).boundingBox())!;
      const text = (await row.locator('p').boundingBox())!;
      expect(button.x).toBeGreaterThanOrEqual(text.x + text.width - 1);
      expect(button.height).toBeGreaterThanOrEqual(44);
    }
    const rows = page.locator('.ux-account-zone .ux-account-row');
    const first = (await rows.nth(0).boundingBox())!;
    const second = (await rows.nth(1).boundingBox())!;
    expect(second.y).toBeGreaterThanOrEqual(first.y + first.height);
  });

  test('at 390 the button sits under its text, full width, 44 px tall, no sideways scroll', async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInCustomer(context);
    await mock(page, active(null));
    await page.goto('/account?view=more&tab=privacy');
    await openDeviceDisclosure(page);
    const row = page.locator('.ux-account-row', {
      has: page.getByRole('heading', { name: 'Close Account', level: 4 }),
    });
    const button = (await row
      .getByRole('button', { name: 'Close Account', exact: true })
      .boundingBox())!;
    const text = (await row.locator('p').boundingBox())!;
    expect(button.y).toBeGreaterThanOrEqual(text.y + text.height);
    expect(button.height).toBeGreaterThanOrEqual(44);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  for (const width of [320, 1440])
    test(`an open erasure request shows every field in order at ${width}`, async ({
      page,
      context,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await signInCustomer(context);
      await mock(page, active(filed));
      await page.goto('/account?view=more&tab=privacy');
      await openDeviceDisclosure(page);
      await expect(page.locator('dl')).toHaveCount(1);
      const terms = await page.locator('dl dt').allTextContents();
      expect(terms).toEqual(['Reference', 'Sent', 'Staff reply due by', 'Status']);
      await expect(page.locator('dl dd').first()).toHaveText('ER-0001');
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
});
