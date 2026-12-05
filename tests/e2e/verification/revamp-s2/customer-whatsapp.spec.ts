import AxeBuilder from '@axe-core/playwright';
import { test, expect, signInCustomer, signInOwner } from '../fixtures';
import type { BrowserContext, Locator, Page } from '@playwright/test';

// Chat on WhatsApp in the signed-in customer menus and rail (docs/revamp/specs/workflow-intelligence.md, W9).
// Port 3302 is the same app with a made-up support number (scripts/qa/verification-server.ts); port 3300 has none.
// The wa.me address is never contacted: every request to it is aborted. At 640 px and wider the link is in the
// Help and accessibility menu; below, it is in the Get Help group of the Account menu. At 1024 px and wider the
// rail foot has Help on WhatsApp too.
const href = 'https://wa.me/6500000000';
const width = (page: Page) => page.viewportSize()!.width;

async function blockWhatsapp(context: BrowserContext) {
  const requested: string[] = [];
  await context.route('https://wa.me/**', (route) => {
    requested.push(route.request().url());
    return route.abort();
  });
  return requested;
}

/**
 * Customer account v18 (canvas, owner, 3 Dec 2026): the signed-in header no longer has a Help menu, a bell or a language
 * menu; everything they offered is on More. The Help card holds the WhatsApp row, and Account holds the reading controls.
 */
const goMore = async (page: Page) => {
  await page.goto('/account?view=more');
  await expect(page.locator('main h1').first()).toBeVisible();
};
function helpCard(page: Page) {
  const card = page.locator('section[aria-labelledby="more18-help"]');
  const row = card.getByRole('link', { name: /^Help on WhatsApp/ });
  return { card, row };
}

/** The words of a foot row in the collapsed rail, and whether they are shown beside the icon (W6-A). */
async function collapseRail(page: Page) {
  await page.locator('.ux-leftnav-collapse').click();
  await expect(page.locator('.ux-leftnav-frame')).toHaveAttribute('data-collapsed', 'true');
}
const railLabel = (row: Locator) => row.locator(':scope > .ux-rail-label');
async function expectNameShown(row: Locator, words: string[]) {
  const label = railLabel(row);
  await expect(label).toBeInViewport({ ratio: 1 });
  for (const word of words) await expect(label).toContainText(word);
  const rail = (await row.page().locator('.ux-leftnav-rail').boundingBox())!;
  const box = (await label.boundingBox())!;
  expect(box.x, 'the name sits beside the rail, not inside it').toBeGreaterThanOrEqual(
    rail.x + rail.width - 1,
  );
  expect(box.x + box.width, 'and inside the window').toBeLessThanOrEqual(
    row.page().viewportSize()!.width,
  );
  const colours = await label.evaluate((el) => {
    const style = getComputedStyle(el);
    return { text: style.color, back: style.backgroundColor };
  });
  expect(colours.text, 'the words have a fill of their own to read against').not.toBe(colours.back);
}
const expectNameHidden = (row: Locator) =>
  expect(railLabel(row)).not.toBeInViewport({ ratio: 0.01 });

test.describe('with a support number set (port 3302)', () => {
  test.use({ baseURL: 'http://127.0.0.1:3302' });
  let requested: string[] = [];

  test.beforeEach(async ({ context, page }) => {
    await signInCustomer(context);
    requested = await blockWhatsapp(context);
    await page.goto('/account');
    await expect(page.locator('main h1').first()).toBeVisible();
  });

  test('Help on WhatsApp is a safe external link in the Help card, and Report a Problem stays Coming soon', async ({
    page,
  }) => {
    await goMore(page);
    const { card, row } = helpCard(page);
    await expect(row).toBeVisible();
    await expect(row).toHaveAccessibleName(/^Help on WhatsApp.*opens outside Corridra/);
    await expect(row).toHaveAttribute('href', href);
    await expect(row).toHaveAttribute('target', '_blank');
    await expect(row).toHaveAttribute('rel', /noopener/);
    await expect(row).toHaveAttribute('rel', /noreferrer/);
    await expect(row).not.toContainText('Coming soon');
    expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    // No problem report module in this database, so the probe is off and Report a Problem is exactly Coming soon.
    await expect(card.locator('a[href*="problem-reports"]')).toHaveCount(0);
    const soon = card.locator('.more18-soon', { hasText: 'Report a Problem' });
    await expect(soon).toContainText('Coming soon');
    await expect(soon).not.toHaveAttribute('href', /.*/);
    // Text Size is a real control in the Preferences card (W7); Stronger Colours and Less Movement were removed (owner, 5 Dec 2026).
    const preferences = page.locator('section[aria-labelledby="more18-preferences"]');
    await expect(preferences.getByRole('radiogroup', { name: 'Text Size' })).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Stronger Colours' })).toHaveCount(0);
    await expect(page.getByRole('switch', { name: 'Less Movement' })).toHaveCount(0);
  });

  test('the keyboard reaches the row', async ({ page }) => {
    await goMore(page);
    const { row } = helpCard(page);
    await row.focus();
    await expect(row).toBeFocused();
    await expect(row).toHaveAttribute('href', href);
  });

  test('choosing it opens WhatsApp in a new tab at exactly the address and leaves this page where it was', async ({
    page,
  }) => {
    await goMore(page);
    const { row } = helpCard(page);
    const [popup] = await Promise.all([page.waitForEvent('popup'), row.click()]);
    // The new tab asks for exactly that address and nothing else (the request is aborted, so its own URL is an
    // error page).
    await expect.poll(() => requested).toContain(href);
    expect(requested.every((url) => url === href)).toBe(true);
    expect(popup).not.toBe(page);
    expect(new URL(page.url()).pathname).toBe('/account');
  });

  test('the More page with the Help card has no accessibility violations', async ({ page }) => {
    await goMore(page);
    await expect(helpCard(page).row).toBeVisible();
    const violations = (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
    expect(violations).toEqual([]);
  });

  test('from 1024 px the rail foot is a Help on WhatsApp link, and it survives the collapsed rail', async ({
    page,
  }) => {
    test.skip(width(page) < 1024, 'the rail is shown from 1024 px');
    const foot = page.locator('.ux-rail-foot');
    const link = foot.getByRole('link', { name: /^Help on WhatsApp/ });
    await expect(link).toBeVisible();
    await expect(link).toHaveAccessibleName(/opens WhatsApp outside Corridra/);
    await expect(link).toHaveAttribute('href', href);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', /noopener/);
    await expect(link).toHaveAttribute('rel', /noreferrer/);
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    await expect(page.locator('.ux-rail-soon')).toHaveCount(0);
    // It comes before the Collapse button in the page order, as it does on screen.
    expect(
      await page.evaluate(() => {
        const help = document.querySelector('.ux-rail-help')!;
        const collapse = document.querySelector('.ux-leftnav-collapse')!;
        return !!(help.compareDocumentPosition(collapse) & Node.DOCUMENT_POSITION_FOLLOWING);
      }),
    ).toBe(true);
    await page.locator('.ux-leftnav-collapse').click();
    await expect(page.locator('.ux-leftnav-frame')).toHaveAttribute('data-collapsed', 'true');
    const collapsed = page
      .locator('.ux-rail-foot')
      .getByRole('link', { name: /^Help on WhatsApp/ });
    await expect(collapsed).toHaveAttribute('href', href);
    const box = (await collapsed.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(43.5);
    expect(box.width).toBeGreaterThanOrEqual(43.5);
    await expect(
      collapsed.locator('span', { hasText: 'Help on WhatsApp' }).first(),
    ).not.toBeInViewport({
      ratio: 0.01,
    });
  });

  test('in the collapsed rail the name shows on hover and on keyboard focus, stays while the pointer is on it, and Esc and leaving close it', async ({
    page,
  }) => {
    test.skip(width(page) < 1024, 'the rail is shown from 1024 px');
    const link = page.locator('.ux-rail-foot a.ux-rail-help');
    // Expanded: the words are in the row already and nothing floats.
    await link.hover();
    expect(await railLabel(link).evaluate((el) => getComputedStyle(el).position)).not.toBe('fixed');
    await collapseRail(page);
    await page.mouse.move(5, 5);
    await expectNameHidden(link);
    // Hover shows it; the pointer can cross onto the words without them closing.
    await link.hover();
    await expectNameShown(link, ['Help on WhatsApp']);
    const words = (await railLabel(link).boundingBox())!;
    await page.mouse.move(words.x + words.width / 2, words.y + words.height / 2, { steps: 8 });
    await expectNameShown(link, ['Help on WhatsApp']);
    // Esc closes them without moving focus or the pointer, and they stay closed until the pointer comes back.
    await page.keyboard.press('Escape');
    await expectNameHidden(link);
    await page.mouse.move(5, 5);
    await link.hover();
    await expectNameShown(link, ['Help on WhatsApp']);
    await page.mouse.move(5, 5);
    await expectNameHidden(link);
    // Keyboard focus shows them too, and moving focus away closes them.
    await page.keyboard.press('Shift');
    await link.focus();
    await expect(link).toBeFocused();
    await expectNameShown(link, ['Help on WhatsApp']);
    await page.keyboard.press('Escape');
    await expectNameHidden(link);
    await expect(link).toBeFocused();
    await page.locator('.ux-leftnav-collapse').focus();
    await expectNameHidden(link);
    // The accessible name has the words once (the visible words and the new-tab note, nothing doubled).
    const name = await link.evaluate((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim());
    expect(name.match(/Help on WhatsApp/g)).toHaveLength(1);
    await expect(link).toHaveAccessibleName(/^Help on WhatsApp \(opens WhatsApp outside Corridra/);
  });

  test('with the rail expanded the name shows no tip', async ({ page }) => {
    test.skip(width(page) < 1024, 'the rail is shown from 1024 px');
    const link = page.locator('.ux-rail-foot a.ux-rail-help');
    await link.hover();
    await expect(link).not.toHaveAttribute('data-tip', /.*/);
  });

  test('the public header is unchanged: no WhatsApp text on a public page', async ({ page }) => {
    await page.goto('/how-it-works');
    await expect(page.locator('header').first()).toBeVisible();
    await expect(page.locator('header').first()).not.toContainText(/whatsapp/i);
    await expect(page.locator('header a[href*="wa.me"]')).toHaveCount(0);
  });
});

test.describe('without a support number (port 3300)', () => {
  test.beforeEach(async ({ context, page }) => {
    await signInCustomer(context);
    await page.goto('/account');
    await expect(page.locator('main h1').first()).toBeVisible();
  });

  test('every surface says Coming soon and nothing links to WhatsApp', async ({ page }) => {
    await expect(page.locator('a[href*="wa.me"]')).toHaveCount(0);
    await goMore(page);
    await expect(page.locator('a[href*="wa.me"]')).toHaveCount(0);
    const row = page
      .locator('section[aria-labelledby="more18-help"] .more18-soon')
      .filter({ hasText: 'Help on WhatsApp' });
    await expect(row).toContainText('Coming soon');
    await expect(row).not.toHaveAttribute('href', /.*/);
    if (width(page) >= 1024) {
      const soon = page.locator('.ux-rail-soon');
      await expect(soon).toContainText('Help on WhatsApp');
      await expect(soon).toContainText('Coming soon');
      await expect(soon.getByRole('link')).toHaveCount(0);
      await expect(soon.getByRole('button')).toHaveCount(0);
    }
  });

  test('in the collapsed rail the Coming soon row shows its words on hover only, and it is not a keyboard stop', async ({
    page,
  }) => {
    test.skip(width(page) < 1024, 'the rail is shown from 1024 px');
    const soon = page.locator('.ux-rail-foot p.ux-rail-soon');
    await expect(soon).not.toHaveAttribute('tabindex', /.*/);
    await collapseRail(page);
    await page.mouse.move(5, 5);
    await expectNameHidden(soon);
    await soon.hover();
    await expectNameShown(soon, ['Help on WhatsApp', 'Coming soon']);
    await page.keyboard.press('Escape');
    await expectNameHidden(soon);
    await page.mouse.move(5, 5);
    await soon.hover();
    await expectNameShown(soon, ['Help on WhatsApp', 'Coming soon']);
    await page.mouse.move(5, 5);
    await expectNameHidden(soon);
    // The words are in the page for assistive technology all the while.
    await expect(soon).toContainText('Help on WhatsApp');
    await expect(soon.getByRole('link')).toHaveCount(0);
  });

  test('the page carries no trace of a WhatsApp address', async ({ page }) => {
    const html = await page.content();
    expect(html).not.toContain('wa.me');
    expect(html).not.toContain('whatsappHref');
    const source = await (await page.request.get('/account')).text();
    expect(source).not.toContain('wa.me');
    expect(source).not.toContain('whatsappHref');
  });
});

test.describe('the team Help menu with a support number set (port 3302)', () => {
  test.use({ baseURL: 'http://127.0.0.1:3302' });

  test('Chat on WhatsApp is the same safe external link for the signed-in team', async ({
    page,
  }) => {
    test.skip(width(page) < 640, 'the team Help menu is in the header from 640 px');
    await signInOwner(page);
    await expect(page.locator('header.ux-team-header')).toBeVisible();
    const trigger = page
      .locator('header.ux-team-header')
      .getByRole('button', { name: 'Help and accessibility' });
    await trigger.click();
    const row = page
      .getByRole('menu', { name: 'Help and accessibility' })
      .getByRole('menuitem', { name: /^Chat on WhatsApp/ });
    await expect(row).toHaveAttribute('href', href);
    await expect(row).toHaveAttribute('target', '_blank');
    await expect(row).toHaveAttribute('rel', /noopener/);
    await expect(row).toHaveAccessibleName(/opens WhatsApp outside Corridra/);
    await expect(row).not.toContainText('Coming soon');
  });
});
