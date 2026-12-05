import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/** The exact job sits behind "Know the Exact Job? Choose It" until a job is chosen; open it only if it is closed. */
async function openExactJob(page: import('@playwright/test').Page) {
  const toggle = page.getByRole('button', { name: 'Know the Exact Job? Choose It' });
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
}

async function openFineTune(page: Page) {
  const details = page.locator('.ux-fine-tune');
  if ((await details.getAttribute('open')) === null) await details.locator('summary').click();
}

test('UX-02 Atlas selects an actual direction and synthetic example without creating records', async ({
  page,
}) => {
  const writes: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET') writes.push(request.url());
  });
  await page.goto('/corridors');
  await openFineTune(page);
  await page.getByRole('combobox', { name: 'Your perspective' }).selectOption('institution');
  await expect(page.getByRole('combobox', { name: "I'm trying to" })).toHaveValue('delegations');
  await page.getByRole('combobox', { name: 'Route', exact: true }).selectOption('bangladesh-eu');
  const atlas = page.getByLabel('Route map', { exact: true });
  await expect(atlas).toContainText('The EU is a group of countries');
  await page.getByRole('button', { name: 'Open the Sample Mission' }).click();
  const example = page.getByRole('region', { name: 'Sample mission' });
  await expect(example).toContainText('Run a multi-company mission');
  await expect(example).toContainText('Give each participant their own goal');
  await example.getByRole('button', { name: '2. Inspect the evidence' }).focus();
  await page.keyboard.press('Enter');
  await expect(example).toContainText('Evidence not established');
  await expect(example).toContainText('Unknown terms stay unknown');
  // owner decision 17 Nov 2026, routes and markets: the reverse direction offered is EU to Bangladesh, case by case
  await page.getByRole('combobox', { name: 'Route', exact: true }).selectOption('eu-bangladesh');
  await expect(atlas).toContainText('For work from an EU country into Bangladesh');
  // owner decision 17 Nov 2026, routes and markets: the canonical ask-us sentence
  await expect(example).toContainText('No operating offer announced');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(writes).toEqual([]);
  // UI/UX.v4.1 (no repeated links): the sample mission does not repeat the request link; the route card holds it.
  await expect(example.getByRole('link', { name: /Start a request/i })).toHaveCount(0);
  await page.getByRole('link', { name: 'Plan a Mission on This Route', exact: true }).click();
  await expect(page).toHaveURL('/plan?marketCode=BD&job=delegations');
  await expect(page.getByRole('combobox', { name: 'Commercial job', exact: true })).toHaveValue(
    'delegations',
  );
});

test('UX-02 saved draft choices survive reload and take precedence over entry suggestions', async ({
  page,
}) => {
  await page.goto('/plan?job=sourcing&companyCountry=BD&marketCode=CN');
  await page
    .getByRole('combobox', { name: 'Commercial job', exact: true })
    .selectOption('machinery_procurement');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Where is the company based? (required)', exact: true })
    .fill('JP');
  await page.locator('[role="option"][data-value="JP"]').click();
  await page
    .getByRole('combobox', { name: 'Which market is involved? (required)', exact: true })
    .fill('KE');
  await page.locator('[role="option"][data-value="KE"]').click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page
    .getByLabel('Your offer or requirement')
    .fill('原始机器要求。 কাল্পনিক পরীক্ষামূলক তথ্য।');
  await page.getByText('Budget context (optional)', { exact: true }).click();
  await page.getByLabel('Budget in original currency (optional)', { exact: true }).fill('1.234');
  await page.getByRole('combobox', { name: 'Original currency', exact: true }).selectOption('BHD');
  await page.reload();
  await expect(page.getByLabel('Your offer or requirement')).toHaveValue(
    '原始机器要求。 কাল্পনিক পরীক্ষামূলক তথ্য।',
  );
  // The left pane of the request window (owner canvas board v10) follows the answers kept in this tab.
  const summary = page.getByRole('complementary', { name: 'Your request so far' });
  await expect(summary).toContainText('Procure machinery');
  await expect(summary).toContainText('Japan');
  await expect(summary).toContainText('Kenya');
  await expect(summary).toContainText('1.234 BHD');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(
    page.getByRole('combobox', { name: 'Where is the company based? (required)', exact: true }),
  ).toHaveValue('Japan');
  await expect(page.locator('form.intake-form input[name="companyCountry"]')).toHaveValue('JP');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Commercial job', exact: true })).toHaveValue(
    'machinery_procurement',
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('UX-02 expired and corrupt drafts recover to a usable form without claiming admission', async ({
  page,
}) => {
  await page.goto('/plan');
  await page.getByLabel('Sell in a new market', { exact: true }).check();
  await page.evaluate(() => {
    const saved = JSON.parse(sessionStorage.getItem('corridra-mission-draft')!);
    saved.at = Date.now() - 86400001;
    sessionStorage.setItem('corridra-mission-draft', JSON.stringify(saved));
  });
  await page.reload();
  await openExactJob(page);
  await expect(page.getByRole('combobox', { name: 'Commercial job', exact: true })).toHaveValue('');
  await expect(
    page.getByText('Answers are kept in this tab for 24 hours.', { exact: false }),
  ).toBeVisible();
  await page.evaluate(() => sessionStorage.setItem('corridra-mission-draft', '{broken'));
  await page.reload();
  await expect(
    page.getByText('Your saved answers could not be brought back.', { exact: false }),
  ).toBeVisible();
  // UI/UX.v4: before a choice the button says why it waits; it is still a real submit and shows the same error.
  await page.getByRole('button', { name: 'Pick One to Continue', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Check this step.' })).toBeFocused();
  await page.getByLabel('Source suppliers', { exact: true }).check();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Where?', exact: true })).toBeFocused();
  await expect(
    page.getByText('Real customer mission admission is unavailable.', { exact: false }).first(),
  ).toBeVisible();
});

test('UX-02 route pages show their sections in full and account recovery keeps its real destinations', async ({
  page,
}) => {
  await page.goto('/machinery');
  await expect(page.locator('.ux-public-disclosure')).toHaveCount(0);
  await expect(page.locator('.guide-page-steps li p').first()).toBeVisible();
  await page.locator('details.guide-more > summary').click(); // the closing sections sit behind Show more
  await page.locator('#page-next').scrollIntoViewIfNeeded();
  await expect(page.locator('#page-next')).toBeInViewport();
  for (const route of [
    '/signup',
    '/signin',
    '/verify-email',
    '/forgot-password',
    '/reset-password',
  ]) {
    await page.goto(route);
    await expect(page.getByRole('main')).toContainText(
      route === '/signin'
        ? 'Team members sign in separately'
        : route === '/signup'
          ? 'To send and follow requests.'
          : ['/forgot-password', '/reset-password'].includes(route)
            ? 'It does not change a team password.'
            : 'missions shared with you.',
    );
    await expect(
      page.getByRole('main').getByRole('link', {
        name: ['/signin', '/signup'].includes(route)
          ? 'Start a request without an account'
          : 'Prepare an example request without an account',
      }),
    ).toHaveAttribute('href', '/plan');
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
});

test('UX-02 blocked draft storage is visible and does not discard current form entries', async ({
  page,
}) => {
  await page.goto('/plan?job=machinery_procurement&companyCountry=BD&marketCode=CN');
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Synthetic storage denial', 'QuotaExceededError');
    };
  });
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(
    page.getByText('This browser could not save your answers.', { exact: false }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page
    .getByLabel('Your offer or requirement')
    .fill('Invented requirement retained while storage is denied.');
  await expect(page.getByLabel('Your offer or requirement')).toHaveValue(
    'Invented requirement retained while storage is denied.',
  );
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByLabel('Your offer or requirement')).toHaveValue(
    'Invented requirement retained while storage is denied.',
  );
});

test('UX-02 situation cards preset the role, job and route and prefill the example request', async ({
  page,
}) => {
  const writes: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET') writes.push(request.url());
  });
  await page.goto('/corridors');
  await openFineTune(page);
  const group = page.getByRole('group', { name: 'Choose your situation' });
  await expect(group.getByRole('button', { name: /Source From Suppliers/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await group.getByRole('button', { name: /Run a Trade Mission/ }).click();
  await expect(group.getByRole('button', { name: /Run a Trade Mission/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('link', { name: 'Plan a Mission on This Route' })).toHaveAttribute(
    'href',
    '/plan?companyCountry=BD&marketCode=CN&job=delegations',
  );
  await group.getByRole('button', { name: /Enter Bangladesh/ }).click();
  await expect(page.getByRole('link', { name: 'Plan a Mission on This Route' })).toHaveAttribute(
    'href',
    '/plan?marketCode=BD&job=market_entry',
  );
  await openFineTune(page);
  await expect(page.getByRole('combobox', { name: 'Route', exact: true })).toHaveValue(
    'eu-bangladesh',
  );
  await expect(group.getByRole('link', { name: /Help locally/ })).toHaveAttribute(
    'href',
    '/network',
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(writes).toEqual([]);
});

test('saved request receipt uses the shared cards, copies safely, checks replies and starts a new request', async ({
  page,
  context,
}, testInfo) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const code = 'a'.repeat(64);
  await page.addInitScript((receipt) => {
    if (!sessionStorage.getItem('receipt-ui-initialised')) {
      sessionStorage.setItem('corridra-mission-receipt', receipt);
      sessionStorage.setItem('receipt-ui-initialised', 'yes');
    }
  }, code);
  await page.route('**/api/intake/receipt', async (route) => {
    expect(route.request().postDataJSON()).toEqual({ receipt: code });
    await route.fulfill({
      json: {
        status: 'REVIEW_PENDING',
        replies: [{ body: 'We are reviewing your request.', createdAt: '2026-10-21T00:00:00Z' }],
      },
    });
  });
  await page.goto('/plan');
  const saved = page.getByRole('region', { name: 'Keep your private receipt.', exact: true });
  await expect(saved).toBeVisible();
  await expect(saved.getByLabel('Private receipt code', { exact: true })).toHaveValue(code);
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    // Owner 5 Dec 2026: the receipt is a flat block under a top divider, not a boxed card: 24 px above, nothing at the sides.
    await expect(saved).toHaveCSS('padding', '24px 0px 0px');
    await expect(saved).toHaveCSS('border-top-width', '1px');
    await expect(saved).toHaveCSS('border-bottom-width', '0px');
    // A card title is 18 px on the UI/UX.v3 type scale (the retired 20 px step is gone).
    await expect(saved.getByRole('heading', { level: 2 })).toHaveCSS('font-size', '18px');
    const input = (await saved.getByLabel('Private receipt code', { exact: true }).boundingBox())!;
    expect(input.height).toBeGreaterThanOrEqual(48);
    const savedBox = (await saved.boundingBox())!;
    const restart = (await page
      .getByRole('button', { name: 'Start Another Request (Save Your Receipt First)', exact: true })
      .boundingBox())!;
    const lookup = (await page.locator('#receipt-check').boundingBox())!;
    expect(restart.y).toBeGreaterThanOrEqual(savedBox.y + savedBox.height);
    expect(lookup.y).toBeGreaterThanOrEqual(restart.y + restart.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.screenshot({
      path: testInfo.outputPath(`receipt-${width}.png`),
      fullPage: true,
    });
  }
  await saved.getByRole('button', { name: 'Copy Receipt Code', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Private receipt code copied.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(code);
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async () => {
          throw new Error('Clipboard unavailable');
        },
      },
    }),
  );
  await saved.getByRole('button', { name: 'Copy Receipt Code', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText(
    'Could not copy the code. Select it and copy it before leaving this page.',
  );
  await saved.getByLabel('Private receipt code', { exact: true }).focus();
  expect(
    await saved
      .getByLabel('Private receipt code', { exact: true })
      .evaluate((input: HTMLInputElement) => [input.selectionStart, input.selectionEnd]),
  ).toEqual([0, 64]);
  await page.getByRole('button', { name: 'Check Status and Replies', exact: true }).click();
  await expect(page.getByText('We are reviewing your request.', { exact: true })).toBeVisible();
  await page
    .getByRole('button', { name: 'Start Another Request (Save Your Receipt First)', exact: true })
    .click();
  await expect(saved).toHaveCount(0);
  await openExactJob(page);
  await expect(page.getByRole('combobox', { name: 'Commercial job', exact: true })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('corridra-mission-receipt'))).toBeNull();
});
