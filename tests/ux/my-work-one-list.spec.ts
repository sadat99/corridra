import { expect, test, type Page } from '@playwright/test';
import { answerFixtureApis, fixturePath, widthsFixtureHtml } from './v18-widths-fixture';

// My Work on customer account v18 is one list: a request row opens in place (when it was sent, its reference, the team's
// replies, Open Request Details, Withdraw Request) and the earlier Saved requests section is gone. The commands and payloads
// are the saved-request hook's, unchanged. Measured on the component fixture with the real stylesheets; every read is
// answered by this spec.
const id = (n: number) => `11111111-1111-4111-8111-00000000000${n}`;
const record = '22222222-2222-4222-8222-222222222222';
const base = { workspaceId: '33333333-3333-4333-8333-333333333333', synthetic: true };
const progress = (status: string, replies: string[] = []) => ({
  status,
  receivedAt: '2026-11-20T09:00:00.000Z',
  replies: replies.map((body, i) => ({ body, createdAt: `2026-11-2${i + 1}T10:00:00.000Z` })),
});
const saved = [
  {
    ...base,
    id: id(1),
    createdAt: '2026-11-20T09:00:00.000Z',
    available: true,
    withdrawn: false,
    progress: progress('MEETINGS', ['We have booked two visits.', 'Please confirm the address.']),
  },
  {
    ...base,
    id: id(2),
    createdAt: '2026-11-21T09:00:00.000Z',
    available: true,
    withdrawn: false,
    progress: progress('QUALIFICATION', ['One reply.']),
  },
  {
    ...base,
    id: id(3),
    createdAt: '2026-11-22T09:00:00.000Z',
    available: true,
    withdrawn: false,
    progress: progress('CLOSED'),
  },
  {
    ...base,
    id: id(4),
    createdAt: '2026-11-23T09:00:00.000Z',
    available: true,
    withdrawn: true,
    progress: progress('MEETINGS'),
  },
  {
    ...base,
    id: record,
    createdAt: '2026-10-01T09:00:00.000Z',
    available: false,
    withdrawn: false,
    progress: null,
  },
];

let html = '';
test.beforeAll(async () => {
  html = await widthsFixtureHtml();
});

async function open(
  page: Page,
  options: { read?: 'ok' | 'fails'; withdrawals?: boolean; query?: string } = {},
): Promise<{ posts: unknown[] }> {
  const posts: unknown[] = [];
  await answerFixtureApis(page, html, {});
  await page.route('**/api/customer-requests?*', (route) =>
    route.fulfill({ status: 404, json: {} }),
  );
  await page.route('**/api/customer-requests', (route) =>
    options.read === 'fails'
      ? route.fulfill({ status: 500, json: {} })
      : route.fulfill({ json: { synthetic: true, requests: saved, nextAfter: null } }),
  );
  await page.route('**/api/customer-request-withdrawals', async (route) => {
    if (route.request().method() === 'POST') {
      posts.push(route.request().postDataJSON());
      const withdraw = (posts.at(-1) as { action: string }).action === 'withdraw';
      return route.fulfill({ json: { withdrawn: withdraw } });
    }
    return route.fulfill({
      json: {
        open: options.withdrawals !== false,
        items: [
          { requestId: id(4), at: '2026-11-24T08:00:00.000Z', reason: 'We chose another route.' },
        ],
      },
    });
  });
  await page.goto(`${fixturePath}?scene=work&requests=1${options.query ?? ''}`);
  await page.waitForSelector('.work18-row, .work18-quiet');
  return { posts };
}

const row = (page: Page, text: string) => page.locator('.work18-row', { hasText: text });

test('one list: no Saved requests section, no Refresh, the records-only sentence once', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 1000 });
  await open(page);
  await expect(page.getByRole('heading', { name: 'Saved requests' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /refresh/i })).toHaveCount(0);
  await expect(page.getByText(/A saved request is not an accepted engagement/)).toHaveCount(1);
  await expect(page.getByText(/Only requests saved privately to this account/)).toHaveCount(1);
  await expect(page.getByText(/Request number \d/).first()).toBeVisible();
});

test('a row opens in place with Sent, Reference, Copy Reference, replies and its actions', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 1000 });
  await open(page);
  const one = row(page, 'Request number 1 ');
  await expect(one.getByText('2 replies')).toBeVisible();
  const head = one.getByRole('button', { name: /Request number 1/ });
  await expect(head).toHaveAttribute('aria-expanded', 'false');
  // The room link is in the row from the start (first link, hidden with the panel); nothing is shown as a link until it opens.
  await expect(one.locator('a[href]').first()).toHaveAttribute('href', /^\/account\/rooms\//);
  await expect(one.getByRole('link')).toHaveCount(0);
  await head.click();
  await expect(head).toHaveAttribute('aria-expanded', 'true');
  await expect(one.getByText(/^Sent /)).toBeVisible();
  await expect(one.getByText(/^Reference RQ-/)).toBeVisible();
  await expect(one.getByRole('button', { name: 'Copy Reference' })).toBeVisible();
  await expect(one.getByRole('heading', { name: 'Replies from the Corridra team' })).toBeVisible();
  await expect(one.getByText('We have booked two visits.')).toBeVisible();
  const link = one.getByRole('link', { name: 'Open Request Details' });
  await expect(link).toHaveAttribute('href', '/account/requests/' + id(1));
  await expect(one.getByRole('link')).toHaveCount(2);
  await expect(one.getByRole('link', { name: 'Open the Request' })).toBeVisible();
  await expect(one.getByRole('button', { name: 'Withdraw Request' })).toBeVisible();
  // A request with no reply says so.
  const three = row(page, 'Request number 3 ');
  await three.getByRole('button', { name: /Request number 3/ }).click();
  await expect(three.getByText('No replies yet.')).toBeVisible();
  // Finished: nothing to withdraw.
  await expect(three.getByRole('button', { name: 'Withdraw Request' })).toHaveCount(0);
});

test('Withdraw Request sends the pinned payload, then Undo restores it', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 1000 });
  const { posts } = await open(page);
  const one = row(page, 'Request number 1 ');
  await one.getByRole('button', { name: /Request number 1/ }).click();
  await one.getByRole('button', { name: 'Withdraw Request' }).click();
  const dialog = page.getByRole('dialog', { name: 'Withdraw Request?' });
  const submit = dialog.getByRole('button', { name: 'Withdraw Request' });
  await dialog.getByLabel('Why are you withdrawing it?').fill('Too short');
  await expect(submit).toBeDisabled();
  await dialog.getByLabel('Why are you withdrawing it?').fill('We no longer need this');
  await submit.click();
  await expect(page.getByText(/was withdrawn\./)).toBeVisible();
  expect(posts).toHaveLength(1);
  expect(posts[0]).toEqual({
    action: 'withdraw',
    requestId: id(1),
    commandId: expect.stringMatching(/^[0-9a-f-]{36}$/),
    reason: 'We no longer need this',
  });
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => posts.length).toBe(2);
  expect(posts[1]).toEqual({
    action: 'restore',
    requestId: id(1),
    commandId: expect.stringMatching(/^[0-9a-f-]{36}$/),
  });
});

test('a withdrawn request shows its reason and offers Restore Request', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 1000 });
  const { posts } = await open(page);
  const four = row(page, 'Request number 4 ');
  await expect(four.getByText('Withdrawn', { exact: true }).first()).toBeVisible();
  await four.getByRole('button', { name: /Request number 4/ }).click();
  await expect(four.getByText(/You withdrew this request on/)).toContainText(
    'Only you can see your reason: We chose another route.',
  );
  await four.getByRole('button', { name: 'Restore Request' }).click();
  await expect(four.getByText('Request restored.')).toBeVisible();
  expect(posts[0]).toMatchObject({ action: 'restore', requestId: id(4) });
});

test('withdrawing closed: no Withdraw Request is offered anywhere', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 1000 });
  await open(page, { withdrawals: false });
  const one = row(page, 'Request number 1 ');
  await one.getByRole('button', { name: /Request number 1/ }).click();
  await expect(one.getByRole('heading', { name: 'Replies from the Corridra team' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Withdraw Request' })).toHaveCount(0);
});

test('a saved record with no original progress is a row of its own', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 1000 });
  await open(page);
  const gone = page.locator('.work18-row', { hasText: 'Saved record' });
  await expect(gone).toHaveCount(1);
  await expect(gone.getByText(/^Request sent /)).toBeVisible();
  await expect(gone.getByText(/no longer available/)).toBeVisible();
});

test('a failed read says so and Try Again reads it again', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 1000 });
  await open(page, { read: 'fails' });
  await expect(page.getByText('Your saved requests could not be loaded.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try Again' })).toBeVisible();
  await expect(page.getByRole('button', { name: /refresh/i })).toHaveCount(0);
  // The work rows are still there: the failed read takes nothing from the list.
  await expect(page.locator('.work18-row').first()).toBeVisible();
});

for (const width of [360, 768, 1440]) {
  test(`an open row stays inside the page at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await open(page);
    const one = row(page, 'Request number 1 ');
    await one.getByRole('button', { name: /Request number 1/ }).click();
    await expect(one.getByRole('button', { name: 'Copy Reference' })).toBeVisible();
    const box = await one.boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
    for (const control of [
      one.getByRole('button', { name: 'Copy Reference' }),
      one.getByRole('link', { name: 'Open Request Details' }),
      one.getByRole('button', { name: 'Withdraw Request' }),
    ]) {
      const b = await control.boundingBox();
      expect(b!.height).toBeGreaterThanOrEqual(44);
      expect(b!.x + b!.width).toBeLessThanOrEqual(width + 1);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
    ).toBe(true);
  });
}

test('with no work rows at all, a withdrawn saved request is still a row and can be restored', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 1000 });
  const { posts } = await open(page, { query: '&empty=1' });
  await expect(page.getByText('No requests yet')).toBeVisible();
  const four = row(page, 'Withdrawn').first();
  await expect(four).toBeVisible();
  await four.getByRole('button').first().click();
  await expect(
    four.getByText(/Only you can see your reason: We chose another route./),
  ).toBeVisible();
  await four.getByRole('button', { name: 'Restore Request' }).click();
  await expect(page.getByText('Request restored.')).toBeVisible();
  expect(posts[0]).toMatchObject({ action: 'restore', requestId: id(4) });
  await expect(page.getByText(/A saved request is not an accepted engagement/)).toHaveCount(1);
});

test('with workspaces off the saved requests are the list: rows, replies, details, withdraw and restore', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 1000 });
  const { posts } = await open(page, { query: '&only=1' });
  await expect(page.getByRole('heading', { name: 'Saved requests' })).toHaveCount(0);
  await expect(page.getByText(/A saved request is not an accepted engagement/)).toHaveCount(1);
  const rows = page.locator('.work18-row');
  await expect(rows).toHaveCount(5);
  const first = rows.first();
  await first.getByRole('button').first().click();
  await expect(first.getByRole('link', { name: 'Open Request Details' })).toBeVisible();
  const withdrawable = rows.filter({ hasText: 'Received' }).first();
  await expect(withdrawable).toBeVisible();
  const withdrawn = rows.filter({ hasText: 'Withdrawn' }).first();
  await withdrawn.getByRole('button').first().click();
  await withdrawn.getByRole('button', { name: 'Restore Request' }).click();
  await expect.poll(() => posts.length).toBe(1);
  expect(posts[0]).toMatchObject({ action: 'restore', requestId: id(4) });
});
