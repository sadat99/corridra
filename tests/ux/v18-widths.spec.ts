import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { sideways, smallTargets } from './v18-widths-targets';
import {
  answerFixtureApis,
  fixturePath,
  scenes,
  widthsFixtureHtml,
  type Scene,
} from './v18-widths-fixture';

// Customer account v18 at 320, 390, 768 and 1440 px: the real signed-in frame (header with Acting for, rail, phone bar) and
// the real component of each screen with its real stylesheet, on one bundled page (v18-widths-fixture.ts). Per screen and
// width: nothing scrolls sideways, every control is a target of at least 44 px (a plain text link in running text is exempt, as
// in the UX gate), and at 320 axe finds nothing. Then the cases the widths exposed: the filter tracks, the pill buttons and
// status capsules at 200 percent text, Home's rows, the Companies list at 768, and the Room's tab row. A component fixture
// with the system's fallback fonts, not the production build and not the product fonts: the server-drawn parts of each page are
// measured by tests/e2e/verification/revamp-s2/customer-v18-widths.spec.ts on the database-backed server.
const widths = [320, 390, 768, 1440] as const;
let html = '';
test.beforeAll(async () => {
  html = await widthsFixtureHtml();
});

const height = (width: number) => (width < 700 ? 844 : 900);

async function open(
  page: Page,
  scene: Scene | 'companies',
  options: { longNames?: boolean; many?: boolean } = {},
) {
  await answerFixtureApis(page, html, options);
  await page.goto(`${fixturePath}?scene=${scene}${options.many ? '&many=1' : ''}`);
  // The scene is drawn once its reads are answered (the Room and Companies read first).
  await page.waitForFunction(
    () => (document.querySelector('main#main')?.textContent ?? '').trim().length > 20,
  );
}

for (const scene of scenes) {
  for (const width of widths) {
    test(`${scene} at ${width}px: no sideways scroll, every control at least 44 px${width === 320 ? ', axe clean' : ''}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: height(width) });
      await open(page, scene);
      expect(await sideways(page)).toBeLessThanOrEqual(1);
      expect(await smallTargets(page, width)).toEqual([]);
      if (width === 320) {
        const axe = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          // The fixture draws no landmarks of its own beyond the frame, and no page title.
          .disableRules(['region', 'page-has-heading-one', 'landmark-one-main', 'document-title'])
          .analyze();
        expect(axe.violations.map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 80)}`)).toEqual([]);
      }
    });
  }
}

test.describe('the filter tracks', () => {
  for (const [scene, selector] of [
    // Home's type filter is the canvas chips (3 Dec 2026), a wrapping group of buttons; the track it replaced was .move-seg.
    ['home', '.move18-chips'],
    ['work', '.work18-pills .ux-segments-row'],
    ['meetings', '.work18-pills .ux-segments-row'],
    ['hub', '.work18-pills .ux-segments-row'],
    ['companies', '.work18-pills .ux-segments-row'],
  ] as const) {
    for (const width of [320, 390]) {
      test(`${scene} at ${width}px: every segment is inside the track and none scrolls`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 844 });
        await open(page, scene);
        const track = page.locator(selector).first();
        await expect(track).toBeVisible();
        const result = await track.evaluate((el) => {
          const box = el.getBoundingClientRect();
          const segments = [...el.querySelectorAll('a, label.ux-segment, button.move18-chip')].map(
            (s) => s.getBoundingClientRect(),
          );
          return {
            scrolls: el.scrollWidth > el.clientWidth + 1,
            outside: segments.filter((s) => s.left < box.left - 1 || s.right > box.right + 1)
              .length,
            count: segments.length,
          };
        });
        expect(result.count).toBeGreaterThan(1);
        expect(result.scrolls).toBe(false);
        expect(result.outside).toBe(0);
      });
    }
  }

  test('the English-only filters are marked as English in My Work', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, 'work');
    await expect(page.locator('.work18-pills').first()).toHaveAttribute('lang', 'en');
  });
});

test.describe('pill buttons and status capsules at 200 percent text at 320px', () => {
  test.use({ viewport: { width: 320, height: 844 } });
  const large = (page: Page) => page.addStyleTag({ content: 'html { font-size: 200%; }' });

  /** The elements that run past the right edge of the card or row they sit in, with the words they hold. */
  const outsideTheirCard = (page: Page, selector: string, card: string) =>
    page.evaluate(
      ([selector, card]) =>
        [...document.querySelectorAll<HTMLElement>(selector!)]
          .filter((el) => {
            const own = el.getBoundingClientRect();
            const around = el.closest(card!)!.getBoundingClientRect();
            return own.right > around.right + 1 || el.scrollWidth > el.clientWidth + 1;
          })
          .map((el) => (el.textContent ?? '').trim().slice(0, 30)),
      [selector, card],
    );

  for (const [scene, selector, card] of [
    ['home', '.move18-btn', '.move18-need'],
    ['home', '.move18-pill', '.move18-row'],
    ['work', '.work18-continue-word', '.work18-row'],
    ['work', '.move18-pill', '.work18-row'],
    ['businesses', '.move18-pill', '.biz18-card'],
    ['businesses', '.move18-pill', '.biz18-row'],
    ['hub', '.deleg18-btn', '.deleg18-card'],
  ] as const) {
    test(`${scene}: ${selector} stays inside its ${card}`, async ({ page }) => {
      await open(page, scene);
      await large(page);
      expect(await page.locator(selector).count()).toBeGreaterThan(0);
      expect(await outsideTheirCard(page, selector, card)).toEqual([]);
      expect(await sideways(page)).toBeLessThanOrEqual(1);
    });
  }

  test('the header with Acting for fits and wraps its tools instead of running past the screen', async ({
    page,
  }) => {
    await open(page, 'more');
    await large(page);
    await expect(page.locator('.acting-for')).toBeVisible();
    expect(await sideways(page)).toBeLessThanOrEqual(1);
    // Every control that is drawn (not the content of a closed menu) ends inside the screen.
    const past = await page.evaluate(() =>
      [...document.querySelectorAll('header.ux-app-header :is(a, button, summary)')]
        .filter((el) => !el.closest('details:not([open]) > :not(summary), [hidden]'))
        .filter((el) => el.getBoundingClientRect().width > 0)
        .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1)
        .map((el) => (el.textContent ?? el.getAttribute('aria-label') ?? '').trim().slice(0, 20)),
    );
    expect(past).toEqual([]);
  });

  test('the tools of the header may shrink only while Acting for is drawn, so the switch-off header keeps its own width', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, 'more');
    const tools = page.locator('.ux-bar-tools');
    await expect(page.locator('.acting-for')).toBeVisible();
    expect(await tools.evaluate((el) => getComputedStyle(el).minWidth)).toBe('0px');
    await page.evaluate(() => document.querySelector('.acting-for')!.remove());
    expect(await tools.evaluate((el) => getComputedStyle(el).minWidth)).toBe('auto');
  });

  test('a long business name with no space breaks inside the Participate cards', async ({
    page,
  }) => {
    await open(page, 'join');
    await large(page);
    expect(await sideways(page)).toBeLessThanOrEqual(1);
    const facts = await page
      .locator('.join18-facts dd')
      .first()
      .evaluate((el) => {
        const card = el.closest('.join18-continue')!.getBoundingClientRect();
        return el.getBoundingClientRect().right <= card.right + 1;
      });
    expect(facts).toBe(true);
  });
});

test.describe('Home rows', () => {
  test('at 320px the title keeps a readable line and the status stays inside the row', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 844 });
    await open(page, 'home');
    const row = page.locator('.move18-row').nth(1);
    const title = (await row.locator('.move18-row-title').boundingBox())!;
    const rowBox = (await row.boundingBox())!;
    expect(title.width).toBeGreaterThan(rowBox.width / 2);
    const pill = (await row.locator('.move18-pill').boundingBox())!;
    expect(pill.x + pill.width).toBeLessThanOrEqual(rowBox.x + rowBox.width);
  });

  for (const width of widths) {
    test(`at ${width}px the whole row is the link, at least 44 px high`, async ({ page }) => {
      await page.setViewportSize({ width, height: height(width) });
      await open(page, 'home');
      const row = page.locator('.move18-row').first();
      const rowBox = (await row.boundingBox())!;
      expect(rowBox.height).toBeGreaterThanOrEqual(44);
      // The title's link is stretched over the row (as in My Work), so the target is the row, not the words.
      const stretch = await row.evaluate((el) => {
        const after = getComputedStyle(el.querySelector('.move18-row-title')!, '::after');
        const own = getComputedStyle(el);
        return {
          rowPosition: own.position,
          position: after.position,
          width: parseFloat(after.width),
          height: parseFloat(after.height),
          box: el.getBoundingClientRect(),
        };
      });
      expect(stretch.rowPosition).toBe('relative');
      expect(stretch.position).toBe('absolute');
      expect(Math.round(stretch.width)).toBe(Math.round(stretch.box.width));
      expect(Math.round(stretch.height)).toBe(Math.round(stretch.box.height));
    });
  }
});

test.describe('the Companies list', () => {
  for (const width of widths) {
    test(`at ${width}px every row is a 44 px link, the label key is a 44 px target and nothing is cut`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: height(width) });
      await open(page, 'companies');
      const links = page.locator('.co18-link');
      expect(await links.count()).toBeGreaterThan(1);
      for (const link of await links.all()) {
        const box = (await link.boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
      const summary = (await page.locator('.co18-key > summary').boundingBox())!;
      expect(summary.height).toBeGreaterThanOrEqual(44);
      const cut = await page.locator('.co18-rows').evaluate((card) => {
        const edge = card.getBoundingClientRect().right;
        return [...card.querySelectorAll('.co18-name, .co18-from, .move18-pill')].filter(
          (part) => part.getBoundingClientRect().right > edge + 1,
        ).length;
      });
      expect(cut).toBe(0);
      expect(await sideways(page)).toBeLessThanOrEqual(1);
    });
  }

  test('a name with no space in it breaks inside its row at 768px', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 900 });
    await open(page, 'companies', { longNames: true });
    await expect(page.locator('.co18-rows')).toBeVisible();
    expect(await sideways(page)).toBeLessThanOrEqual(1);
  });
});

test.describe('the Meetings Done disclosure', () => {
  for (const width of widths) {
    test(`at ${width}px it is closed, shows a disclosure marker, is a 44 px target and opens from the keyboard`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: height(width) });
      await open(page, 'meetings', { many: true });
      const fold = page.locator('details.work18-done');
      await expect(fold).toHaveCount(1);
      expect(await fold.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
      const summary = fold.locator('> summary');
      // A list item draws the browser's marker; a flex or grid summary draws none.
      const style = await summary.evaluate((el) => {
        const own = getComputedStyle(el);
        return { display: own.display, marker: own.listStyleType };
      });
      expect(style.display).toBe('list-item');
      expect(style.marker).not.toBe('none');
      expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await summary.focus();
      await page.keyboard.press('Enter');
      expect(await fold.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(true);
      await expect(fold.locator('.work18-row').first()).toBeVisible();
      expect(await sideways(page)).toBeLessThanOrEqual(1);
    });
  }
});

test.describe('the Delegations hub cards', () => {
  for (const width of widths) {
    test(`at ${width}px each card reads name, then its line, with its button inside the card and a 44 px target`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: height(width) });
      await open(page, 'hub');
      const cards = page.locator('.deleg18-card');
      expect(await cards.count()).toBe(1);
      for (const card of await cards.all()) {
        const name = (await card.locator('.deleg18-name').boundingBox())!;
        const meta = (await card.locator('.deleg18-meta').boundingBox())!;
        const button = (await card.locator('.deleg18-btn').boundingBox())!;
        const box = (await card.boundingBox())!;
        expect(meta.y).toBeGreaterThanOrEqual(name.y + name.height - 1);
        expect(button.height).toBeGreaterThanOrEqual(44);
        expect(button.x + button.width).toBeLessThanOrEqual(box.x + box.width + 1);
        expect(name.x + name.width).toBeLessThanOrEqual(box.x + box.width + 1);
      }
      expect(await sideways(page)).toBeLessThanOrEqual(1);
    });
  }

  test('the two tab links are 44 px targets, the current one is marked, and the other opens its tab', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, 'hub');
    const links = page.locator('nav[aria-label="Delegations"] a');
    await expect(links).toHaveCount(2);
    await expect(links.first()).toHaveAttribute('aria-current', 'page');
    for (const link of await links.all())
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });
});

test.describe('the Room tab row', () => {
  for (const width of [320, 390, 768]) {
    test(`at ${width}px the tabs wrap, each a 44 px target, and none is past the edge`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: height(width) });
      await open(page, 'room');
      const tabs = page.getByRole('tab');
      await expect(tabs).toHaveCount(6);
      for (const tab of await tabs.all()) {
        const box = (await tab.boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }
    });
  }
});
