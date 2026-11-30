import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import {
  company,
  companyFixtureHtml,
  companyId,
  companyPage,
  context,
  cursor,
  fixturePath,
} from './v18-company-fixture';

// Customer account v18, the company page (read-only, from the approved company read only). The real CompanyDetail in the
// customer frame with its real stylesheet; every read is answered by the test, which counts them. Covers what a
// DOM-less run cannot: the page walk and its cap, the one no-leak state, recovery, expiry and hiding.
let html = '';
test.beforeAll(async () => {
  html = await companyFixtureHtml();
});

type Plan = (after: string | null, call: number) => { status?: number; body?: unknown } | 'hold';
/** Answers the read; returns the log of the cursors asked. */
async function serve(page: Page, plan: Plan) {
  const asked: (string | null)[] = [];
  await page.route('**/api/customer-companies*', async (route: Route) => {
    const after = new URL(route.request().url()).searchParams.get('after');
    asked.push(after);
    const answer = plan(after, asked.length);
    if (answer === 'hold') return;
    await route.fulfill({ status: answer.status ?? 200, json: answer.body ?? {} });
  });
  await page.route('**' + fixturePath + '*', (route) =>
    route.fulfill({ contentType: 'text/html', body: html }),
  );
  return asked;
}
const open = async (page: Page, id: string, extra = '') =>
  page.goto(`${fixturePath}?view=detail&id=${id}${extra}`);
/** Pages of one sample company each; the company n is on page n (page 0 asks without a cursor). */
const onePerPage =
  (last: number): Plan =>
  (after) => {
    const index = after === null ? 0 : Number(after.slice(-8));
    const n = index + 1;
    return { body: companyPage([company(n)], n < last ? cursor(n) : null) };
  };
const main = (page: Page) => page.locator('main');

test.describe('a company that is found', () => {
  test('is drawn with its name as the one h1, after every page has been read', async ({ page }) => {
    const asked = await serve(page, onePerPage(5));
    await open(page, companyId(3));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sample Company 3');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    // The company is on the third page, and the walk goes on to the end: one fetch per page walked.
    expect(asked).toEqual([null, cursor(1), cursor(2), cursor(3), cursor(4)]);
    await expect(page.locator('.ctx18')).toContainText('Companies · Sample Company 3');
    const backLink = page.locator('.ctx18 a');
    await expect(backLink).toHaveAttribute('href', '/account/companies');
    const facts = page.locator('.co18-facts');
    await expect(facts.locator('.co18-fact', { hasText: 'Role' }).locator('dd')).toHaveText(
      'Supplier',
    );
    await expect(facts.locator('.co18-fact', { hasText: 'Came from' }).locator('dd')).toContainText(
      'Sample mission 3',
    );
    await expect(
      facts.locator('.co18-fact', { hasText: 'How far checked' }).locator('.move18-pill'),
    ).toHaveText('Self-declared');
    await expect(facts.locator('.co18-fact', { hasText: 'Approved Reports' })).toContainText(
      '1 approved report context',
    );
    await expect(
      page.getByRole('link', { name: 'Request help with this company', exact: true }),
    ).toHaveAttribute('href', /\/account\/service-requests\/new\?kind=company&ref=/);
    await expect(main(page)).toContainText(
      'Only approved report information is shown. Company research and commercial authoring are not available here yet.',
    );
    await expect(main(page)).not.toContainText('Archived');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);
  });

  test('a company on pages 1 and 3 shows every context once the walk is complete, and not before', async ({
    page,
  }) => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const asked: (string | null)[] = [];
    await page.route('**/api/customer-companies*', async (route) => {
      const after = new URL(route.request().url()).searchParams.get('after');
      asked.push(after);
      const index = after === null ? 0 : Number(after.slice(-8));
      if (index === 3) await gate;
      const contexts = index === 0 ? [context(1)] : index === 2 ? [context(7)] : [];
      const companies = contexts.length ? [company(1, contexts)] : [company(10 + index)];
      await route.fulfill({ json: companyPage(companies, index < 4 ? cursor(index + 1) : null) });
    });
    await page.route('**' + fixturePath + '*', (route) =>
      route.fulfill({ contentType: 'text/html', body: html }),
    );
    await open(page, companyId(1));
    // The company was already seen on page 1, and still nothing of it is drawn while pages are left.
    await expect(page.getByRole('status')).toHaveText('Checking approved companies…');
    await expect(page.locator('body')).not.toContainText('Sample Company 1');
    release();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sample Company 1');
    await expect(page.locator('.co18-sources li')).toHaveText([
      'Sample mission 1',
      'Sample mission 7',
    ]);
    await expect(page.locator('.co18-fact', { hasText: 'Approved Reports' })).toContainText(
      '2 approved report contexts',
    );
    expect(asked).toHaveLength(5);
  });

  test('each report disclosure keeps its marker, is at least 44 px high and opens from the keyboard', async ({
    page,
  }) => {
    await serve(page, () => ({ body: companyPage([company(1, [context(1), context(2)])], null) }));
    await open(page, companyId(1));
    const summaries = page.locator('.co18-fact details > summary');
    await expect(summaries).toHaveCount(2);
    for (const summary of await summaries.all()) {
      // A list item draws the browser's marker; a flex summary draws none, so nothing would show that it opens.
      const style = await summary.evaluate((el) => {
        const own = getComputedStyle(el);
        return { display: own.display, marker: own.listStyleType };
      });
      expect(style.display).toBe('list-item');
      expect(style.marker).not.toBe('none');
      expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await summaries.first().focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.co18-fact details').first()).toHaveAttribute('open', '');
    await expect(
      page.getByRole('link', { name: 'Open approved commercial report' }).first(),
    ).toBeVisible();
  });

  test('says Not stated for a role and a trust word the record does not give, and lists each source once', async ({
    page,
  }) => {
    const odd = company(1, [
      context(1, {
        objective: 'Make an upcoming business trip more productive',
        verification: 'Reviewed by someone',
        missionTitle: 'A trip',
      }),
      context(2, {
        objective: 'Make an upcoming business trip more productive',
        verification: 'Reviewed by someone',
        missionTitle: 'A trip',
      }),
    ]);
    await serve(page, () => ({ body: companyPage([odd], null) }));
    await open(page, companyId(1));
    const facts = page.locator('.co18-facts');
    await expect(facts.locator('.co18-fact', { hasText: 'Role' }).locator('dd')).toHaveText(
      'Not stated',
    );
    await expect(
      facts.locator('.co18-fact', { hasText: 'How far checked' }).locator('.move18-pill'),
    ).toHaveText('Not stated');
    await expect(facts.locator('.co18-sources li')).toHaveCount(1);
  });

  test('draws no help link when service requests are off', async ({ page }) => {
    await serve(page, onePerPage(1));
    await open(page, companyId(1), '&help=0');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sample Company 1');
    await expect(page.getByRole('link', { name: /Request help with this company/ })).toHaveCount(0);
  });
});

test.describe('a company that is not shown', () => {
  const same = 'Companies could not be loaded.';
  const cases: [string, string, Plan][] = [
    ['an unknown id', companyId(9), () => ({ body: companyPage([company(1)], null) })],
    ["another person's id (the read never lists it)", companyId(8), onePerPage(3)],
    [
      'a company whose approval has expired',
      companyId(1),
      () => ({
        body: companyPage(
          [company(1, [context(1, { expiresAt: new Date(Date.now() - 1000).toISOString() })])],
          null,
        ),
      }),
    ],
    [
      'a company that is listed but has more pages than the cap',
      companyId(1),
      (after) => ({
        body: companyPage([company(1)], cursor(after === null ? 1 : Number(after.slice(-8)) + 1)),
      }),
    ],
  ];
  test("an unknown id, another person's id, an expired approval and a company beyond the cap say exactly the same", async ({
    browser,
  }) => {
    const texts: string[] = [];
    for (const [name, id, plan] of cases) {
      const page = await browser.newPage();
      await serve(page, plan);
      await open(page, id);
      await expect(page.getByRole('alert'), name).toHaveText(same);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Companies.');
      await expect(page.getByRole('button', { name: 'Try Again', exact: true })).toBeEnabled();
      await expect(page.locator('.ctx18 a')).toHaveAttribute('href', '/account/companies');
      const text = (await main(page).innerText()).replace(/\s+/g, ' ');
      expect(text, name).not.toMatch(/exist|not found|no such|belongs|yours|Archived/i);
      texts.push(text);
      await page.close();
    }
    expect(new Set(texts).size).toBe(1);
  });

  test('the page cap bounds the reads: at most 20 pages, then the same state and no partial company', async ({
    page,
  }) => {
    const asked = await serve(page, cases[3]![2]);
    await open(page, companyId(1));
    await expect(page.getByRole('alert')).toHaveText(same);
    expect(asked).toHaveLength(20);
    await expect(page.locator('body')).not.toContainText('Sample Company 1');
    await expect(page.locator('.co18-card')).toHaveCount(0);
  });

  test("a read that the person may not make says so in the list's words, with a way back to the account", async ({
    browser,
  }) => {
    for (const status of [401, 403, 409]) {
      const page = await browser.newPage();
      await serve(page, () => ({ status, body: {} }));
      await open(page, companyId(1));
      await expect(page.getByRole('alert')).toHaveText(
        'Company access could not be confirmed. Return to your account and check your access.',
      );
      await expect(page.getByRole('link', { name: 'Return to your account' })).toHaveAttribute(
        'href',
        '/account',
      );
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Companies.');
      await page.close();
    }
  });

  test('a module that is off says it is unavailable', async ({ page }) => {
    await serve(page, () => ({ status: 503, body: {} }));
    await open(page, companyId(1));
    await expect(page.getByRole('status')).toHaveText('Approved companies are unavailable.');
  });
});

test.describe('recovery and privacy', () => {
  test('a failed read, then Try Again reads again and finds the company', async ({ page }) => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    let calls = 0;
    await page.route('**/api/customer-companies*', async (route) => {
      calls += 1;
      if (calls === 1) return route.fulfill({ status: 500, json: { error: 'down' } });
      await gate;
      await route.fulfill({ json: companyPage([company(1)], null) });
    });
    await page.route('**' + fixturePath + '*', (route) =>
      route.fulfill({ contentType: 'text/html', body: html }),
    );
    await open(page, companyId(1));
    await expect(page.getByRole('alert')).toHaveText('Companies could not be loaded.');
    await page.getByRole('button', { name: 'Try Again', exact: true }).click();
    await expect(page.getByRole('status')).toHaveText('Checking approved companies…');
    release();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sample Company 1');
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(calls).toBe(2);
  });

  test('when the approval runs out the details are cleared, and Try Again reads again', async ({
    page,
  }) => {
    let calls = 0;
    await page.route('**/api/customer-companies*', (route) => {
      calls += 1;
      return route.fulfill({
        json: companyPage([company(1)], null, calls === 1 ? 1200 : 3_600_000),
      });
    });
    await page.route('**' + fixturePath + '*', (route) =>
      route.fulfill({ contentType: 'text/html', body: html }),
    );
    await open(page, companyId(1));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sample Company 1');
    await expect(page.getByRole('status')).toHaveText(
      'Refresh to check company access again. Earlier details have been cleared.',
      { timeout: 5000 },
    );
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Companies.');
    await expect(main(page)).not.toContainText('Sample Company 1');
    await page.getByRole('button', { name: 'Try Again', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sample Company 1');
    expect(calls).toBe(2);
  });

  test('pagehide clears the company and says so; showing the page again reads again', async ({
    page,
  }) => {
    const asked = await serve(page, onePerPage(1));
    await open(page, companyId(1));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sample Company 1');
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    await expect(page.getByRole('status')).toHaveText(
      'Company details are hidden. Access will be checked when you return.',
    );
    await expect(page.locator('body')).not.toContainText('Sample Company 1');
    await expect(page.locator('body')).not.toContainText('Sample mission 1');
    await page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sample Company 1');
    expect(asked).toHaveLength(2);
  });

  test('a first load makes exactly one request per page, even when pageshow and visibilitychange arrive during the walk', async ({
    page,
  }) => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const asked: (string | null)[] = [];
    await page.route('**/api/customer-companies*', async (route) => {
      const after = new URL(route.request().url()).searchParams.get('after');
      asked.push(after);
      const index = after === null ? 0 : Number(after.slice(-8));
      if (index === 1) await gate;
      await route.fulfill({
        json: companyPage([company(index + 1)], index < 2 ? cursor(index + 1) : null),
      });
    });
    await page.route('**' + fixturePath + '*', (route) =>
      route.fulfill({ contentType: 'text/html', body: html }),
    );
    await open(page, companyId(1));
    await expect.poll(() => asked.length).toBe(2);
    // The load event of a first visit fires pageshow, and a tab coming forward fires visibilitychange: neither is a return.
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false }));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    release();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sample Company 1');
    expect(asked).toEqual([null, cursor(1), cursor(2)]);
  });

  test('coming back to a hidden page starts one new walk, not one for pageshow and one for visibilitychange', async ({
    page,
  }) => {
    const asked = await serve(page, onePerPage(2));
    await open(page, companyId(1));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sample Company 1');
    expect(asked).toEqual([null, cursor(1)]);
    await page.evaluate(() => {
      window.dispatchEvent(new Event('pagehide'));
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.locator('body')).not.toContainText('Sample Company 1');
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sample Company 1');
    expect(asked).toEqual([null, cursor(1), null, cursor(1)]);
  });

  test('the page turning hidden clears the company', async ({ page }) => {
    await serve(page, onePerPage(1));
    await open(page, companyId(1));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sample Company 1');
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.getByRole('status')).toHaveText(
      'Company details are hidden. Access will be checked when you return.',
    );
    await expect(page.locator('body')).not.toContainText('Sample Company 1');
  });
});
