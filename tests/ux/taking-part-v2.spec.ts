import { expect, test, type Page } from '@playwright/test';
import { answerFixtureApis, fixturePath, widthsFixtureHtml } from './v18-widths-fixture';

// Taking part list and programme page (owner prototype, 6 Dec 2026), on the component fixture of v18-widths-fixture.ts: the
// real list and programme components with their real stylesheets, and the place and fee reads answered by the fixture. Ten
// registrations: three need the person, three wait, two are up to date, one has ended and one read fails.
let html = '';
test.beforeAll(async () => {
  html = await widthsFixtureHtml();
});

async function open(page: Page, scene: 'taking-part' | 'programme') {
  await page.setViewportSize({ width: 1440, height: 1400 });
  await answerFixtureApis(page, html, {});
  await page.goto(`${fixturePath}?scene=${scene}`);
  await page.waitForFunction(
    () => (document.querySelector('main#main')?.textContent ?? '').trim().length > 20,
  );
}
const group = (page: Page, name: string) => page.getByRole('region', { name });

test.describe('the Taking part list', () => {
  test('groups the registrations from their own reads, with the count in each heading', async ({
    page,
  }) => {
    await open(page, 'taking-part');
    await expect(group(page, 'Needs you').getByRole('heading', { level: 2 })).toHaveText(
      'Needs you · 3',
    );
    await expect(group(page, 'Waiting').getByRole('heading', { level: 2 })).toHaveText(
      'Waiting · 3',
    );
    await expect(group(page, 'Up to date').getByRole('heading', { level: 2 })).toHaveText(
      'Up to date · 2',
    );
    // The registration whose reads failed claims nothing: it sits under the neutral group with no step and no button but Open.
    const neutral = group(page, 'Not checked yet');
    await expect(neutral).toContainText('Hanoi Furniture Week');
    await expect(neutral).not.toContainText('Step ');
  });

  test('each card has one primary button in Title Case and the records-derived line', async ({
    page,
  }) => {
    await open(page, 'taking-part');
    const needs = group(page, 'Needs you');
    await expect(needs.getByRole('link', { name: 'Confirm Your Place' })).toHaveAttribute(
      'href',
      '/account/delegation-hub/dhaka',
    );
    await expect(needs.getByRole('link', { name: 'Review the Fee' })).toHaveAttribute(
      'href',
      '/account/delegation-hub/canton',
    );
    await expect(needs).toContainText('Step 5 of 6: Fee and payment');
    await expect(needs).toContainText('Outstanding as recorded by the organiser: 2400.00 USD');
    await expect(needs).toContainText('Task due 12 Dec 2026');
    await expect(group(page, 'Waiting')).toContainText('On the waiting list, number 3');
    await expect(group(page, 'Up to date')).toContainText('Place confirmed');
  });

  test('a group shows its top two and See All opens the rest, then Show Fewer folds it back', async ({
    page,
  }) => {
    await open(page, 'taking-part');
    const needs = group(page, 'Needs you');
    await expect(needs.getByRole('listitem')).toHaveCount(2);
    await needs.getByRole('button', { name: 'See All' }).click();
    await expect(needs.getByRole('listitem')).toHaveCount(3);
    await needs.getByRole('button', { name: 'Show Fewer' }).click();
    await expect(needs.getByRole('listitem')).toHaveCount(2);
    // Up to date has two cards, so it offers no See All.
    await expect(group(page, 'Up to date').getByRole('button')).toHaveCount(0);
  });

  test('ended registrations are one disclosure, not cards', async ({ page }) => {
    await open(page, 'taking-part');
    await expect(page.getByText('Yiwu Market Visit')).toHaveCount(0);
    await page.getByRole('button', { name: '1 ended registration' }).click();
    await expect(page.getByText('Yiwu Market Visit, September 2026')).toBeVisible();
    await expect(page.getByText('You gave up your place')).toBeVisible();
  });
});

test.describe('the programme page', () => {
  test('shows the tracker, the one next step and the sections in journey order', async ({
    page,
  }) => {
    await open(page, 'programme');
    await expect(page.getByText('Registered 19 Oct 2026 · Place confirmed').first()).toBeVisible();
    await expect(page.getByRole('list', { name: 'Your way through this programme' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Review the recorded fee' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Review the Fee' })).toHaveAttribute(
      'href',
      '#fee',
    );
    const order = await page
      .locator('main h2')
      .evaluateAll((nodes) => nodes.map((n) => (n.textContent ?? '').trim()));
    const wanted = [
      'Your place',
      'Fee and payment',
      'Tasks',
      'Objectives and results',
      'About this registration',
    ];
    expect(order.filter((name) => wanted.includes(name))).toEqual([
      ...wanted.slice(0, 4),
      wanted[4],
    ]);
  });

  test('keeps the terms disclosure, the outstanding amount per currency, the tasks and Change Label', async ({
    page,
  }) => {
    await open(page, 'programme');
    await expect(page.getByText('Programme Terms, Version 3')).toBeVisible();
    await expect(page.getByText('2400.00 USD').first()).toBeVisible();
    await expect(page.getByText('Upload your passport copy')).toBeVisible();
    await expect(page.getByText('Due 12 Dec 2026')).toBeVisible();
    await expect(page.getByText('Registered, self-declared')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Change Label' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Withdraw From Programme' })).toBeVisible();
  });
});
