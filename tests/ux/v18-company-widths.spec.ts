import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  company,
  companyFixtureHtml,
  companyId,
  companyPage,
  context,
  fixturePath,
} from './v18-company-fixture';

// Customer account v18, Companies: the list and the company page at 320, 390, 768 and 1440 px with their real
// stylesheets. No horizontal scroll, every control a target of at least 44 px (an inline link in running text is exempt, as
// in the UX gate), and no axe violation. Component fixture, not the production build.
const widths = [320, 390, 768, 1440];
let html = '';
test.beforeAll(async () => {
  html = await companyFixtureHtml();
});

const long =
  'Foshan Shunde Longname Textile Manufacturing and Trading Company Limited Unbroken'.repeat(2);
const sample = [
  company(1, [
    context(1, {
      company: long,
      missionTitle: 'Source suppliers in Guangdong for the autumn range',
    }),
    context(2, { company: long, missionTitle: 'A second report about the same company' }),
  ]),
  company(2, [
    context(3, {
      company: 'Dubai Retail',
      objective: 'Sell in a new market',
      country: 'Bangladesh',
      verification: 'Verified',
    }),
  ]),
  company(3, [
    context(4, {
      company: 'Unclear Ltd',
      objective: 'Make an upcoming business trip more productive',
      verification: 'Reviewed by someone',
    }),
  ]),
];

async function answer(page: Page) {
  await page.route('**/api/customer-companies*', (route) =>
    route.fulfill({ json: companyPage(sample, null) }),
  );
  await page.route('**' + fixturePath + '*', (route) =>
    route.fulfill({ contentType: 'text/html', body: html }),
  );
}

/** Controls drawn on the page that are smaller than 44 px either way; inline links in running text are exempt. */
async function smallTargets(page: Page, controls: string) {
  return await page.evaluate((controls) => {
    const inline = (el: Element) =>
      el.tagName === 'A' &&
      !!el.parentElement &&
      ['P', 'LI', 'DD', 'SPAN', 'SMALL'].includes(el.parentElement.tagName) &&
      (el.parentElement.textContent ?? '').trim().length > (el.textContent ?? '').trim().length + 1;
    return [...document.querySelectorAll(controls)]
      .map((el) => ({ el, box: el.getBoundingClientRect() }))
      .filter(({ el, box }) => box.width > 0 && box.height > 0 && !inline(el))
      .filter(({ box }) => box.width < 44 || box.height < 44)
      .map(
        ({ el, box }) =>
          `${(el.textContent ?? '').trim()} ${Math.round(box.width)}x${Math.round(box.height)}`,
      );
  }, controls);
}

async function holds(page: Page, controls: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
  expect(await smallTargets(page, controls)).toEqual([]);
}

for (const width of widths) {
  test.describe(`at ${width}px`, () => {
    test.use({ viewport: { width, height: width < 700 ? 844 : 900 } });

    test('the Companies list: each name is a 44 px link to its page, nothing scrolls sideways', async ({
      page,
    }) => {
      await answer(page);
      await page.goto(`${fixturePath}?view=list`);
      const names = page.locator('.ux-co-table-v18 tbody th a');
      await expect(names).toHaveCount(3);
      for (const [index, n] of [1, 2, 3].entries()) {
        await expect(names.nth(index)).toHaveAttribute(
          'href',
          '/account/companies/' + companyId(n),
        );
        const box = (await names.nth(index).boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
      // The report disclosures' summaries are the list's own and are not part of this step (reported, not restyled).
      await holds(page, 'main a[href], main button');
    });

    test('the company page: the name wraps, the facts stack or sit in two columns, nothing scrolls sideways', async ({
      page,
    }) => {
      await answer(page);
      await page.goto(`${fixturePath}?view=detail&id=${companyId(1)}`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(long);
      await expect(page.locator('.co18-card')).toBeVisible();
      const columns = await page
        .locator('.co18-fact')
        .first()
        .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
      // Two columns once the content is 40rem wide (the card inside the page padding), one below.
      expect(columns).toBe(width >= 768 ? 2 : 1);
      const card = (await page.locator('.co18-card').boundingBox())!;
      expect(card.x).toBeGreaterThanOrEqual(0);
      expect(card.x + card.width).toBeLessThanOrEqual(width);
      const back = (await page.locator('.ctx18 a').boundingBox())!;
      if (width <= 768) expect(back.height).toBeGreaterThanOrEqual(44);
      await holds(page, 'main a[href], main button, main summary');
    });

    test('a company with one report fits one screen', async ({ page }) => {
      await page.route('**/api/customer-companies*', (route) =>
        route.fulfill({ json: companyPage([company(2)], null) }),
      );
      await page.route('**' + fixturePath + '*', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      await page.goto(`${fixturePath}?view=detail&id=${companyId(2)}`);
      await expect(page.locator('.co18-card')).toBeVisible();
      const bottom = await page.evaluate(() => document.documentElement.scrollHeight);
      expect(bottom).toBeLessThanOrEqual(page.viewportSize()!.height);
    });
  });
}
