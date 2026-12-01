import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { fixtureTenant, startMenuFixture } from './team-menu-v3-fixture';

// Operator v3, lane A, in a browser with the real stylesheets (the menu fixture, no database): the five-row menu, no
// workspace control, the family rows, the Business landing, the one back link and the phone drawer. The case ids are in
// the test names. The (keep) cases that need no new code run in ov3-nav-keep.test.ts. The pages that need a server
// (the owner page, the Invoice Issuer, the customer preview) are checked in zzz-staff-direct-links.spec.ts.
let fixture: Awaited<ReturnType<typeof startMenuFixture>>;
test.beforeAll(async () => {
  fixture = await startMenuFixture();
});
test.afterAll(async () => {
  await fixture.close();
});

const all = 'supply=on&reports=on&programmes=on&owner=on&issuer=on&v41=on';
const w = `?workspace=${fixtureTenant}`;

async function open(
  page: Page,
  query: string,
  path: string,
  size: { width: number; height?: number } = { width: 1440, height: 900 },
) {
  await page.setViewportSize({ width: size.width, height: size.height ?? 900 });
  await page.goto(`${fixture.origin}${path}?${query}`);
  await expect(page.locator('#workspace-navigation')).toBeAttached();
  await page.mouse.move(Math.round(size.width * 0.7), 450);
}
const sidebar = (page: Page) => page.locator('#workspace-navigation');
const main = (page: Page) => page.locator('main#main');
const hrefsIn = (page: Page, scope: string) =>
  page.locator(`${scope} a[href]`).evaluateAll((links) => links.map((a) => a.getAttribute('href')));

test.describe('OV3-01 five rows', () => {
  for (const [role, rows] of [
    ['owner', ['Today', 'Commercial Work', 'Delegations', 'Network', 'Business']],
    ['admin', ['Today', 'Commercial Work', 'Delegations', 'Network', 'Business']],
    ['operator', ['Today', 'Commercial Work', 'Network', 'Business']],
    ['reviewer', ['Today', 'Commercial Work', 'Network', 'Business']],
    ['viewer', ['Today', 'Commercial Work', 'Network', 'Business']],
  ] as const)
    test(`OV3-01 ${role} sees exactly ${rows.length} rows, in order, and no foot row`, async ({
      page,
    }) => {
      await open(page, `${all}&role=${role}`, '/operator');
      expect(await sidebar(page).getByRole('link').allInnerTexts()).toEqual([...rows]);
      await expect(sidebar(page).getByRole('link', { name: 'All Tools' })).toHaveCount(0);
      await expect(sidebar(page).locator('.ux-team-menu-foot, .ux-team-menu-heading')).toHaveCount(
        0,
      );
    });
});

test.describe('OV3-02 no workspace control', () => {
  test('OV3-02 the menu, the drawer and the header carry no workspace select, line or All Workspaces link', async ({
    page,
  }) => {
    await open(page, `${all}&role=owner`, '/operator/missions');
    await expect(page.locator('select')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'All Workspaces' })).toHaveCount(0);
    expect(await sidebar(page).innerText()).not.toMatch(/workspace/i);
    await expect(page.getByRole('navigation', { name: 'You are in' })).not.toContainText(
      'Synthetic',
    );
    await open(page, `${all}&role=owner`, '/operator/missions', { width: 390, height: 844 });
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    const drawer = page.getByRole('dialog', { name: 'Team sections' });
    await expect(drawer.getByRole('link')).toHaveCount(5);
    await expect(drawer.locator('select, label')).toHaveCount(0);
    expect(await drawer.innerText()).not.toMatch(/workspace/i);
  });
});

test.describe('OV3-03 family rows', () => {
  test('OV3-03 Commercial Work opens a row of Missions, Meetings and Inbox, with the open page current', async ({
    page,
  }) => {
    for (const [path, current] of [
      ['/operator/missions', 'Missions'],
      ['/operator/meetings', 'Meetings'],
      ['/operator/inbox', 'Inbox'],
    ] as const) {
      await open(page, `${all}&role=owner`, path);
      const row = main(page).getByRole('navigation', { name: 'Commercial Work pages' });
      await expect(row.getByRole('link')).toHaveText(['Missions', 'Meetings', 'Inbox']);
      await expect(row.locator('[aria-current="page"]')).toHaveText(current);
      await expect(row.locator('[aria-current]')).toHaveCount(1);
    }
  });
  test('OV3-03 Network opens a row of Companies, Supply and Helpers', async ({ page }) => {
    await open(page, `${all}&role=owner`, '/operator/network');
    const row = main(page).getByRole('navigation', { name: 'Network pages' });
    await expect(row.getByRole('link')).toHaveText(['Companies', 'Supply', 'Helpers']);
    await expect(row.locator('[aria-current="page"]')).toHaveText('Helpers');
  });
  test('OV3-03 Companies keeps Sources and Evidence in its own row, which omits Companies, so no address is linked twice', async ({
    page,
  }) => {
    for (const [path, companies] of [
      ['/operator/research', 'page'],
      ['/operator/sources', 'true'],
      ['/operator/evidence', 'true'],
    ] as const) {
      await open(page, `${all}&role=owner`, path);
      const family = main(page).getByRole('navigation', { name: 'Network pages' });
      await expect(family.getByRole('link', { name: 'Companies', exact: true })).toHaveAttribute(
        'aria-current',
        companies,
      );
      const row = main(page).getByRole('navigation', { name: 'Companies pages' });
      await expect(row.getByRole('link')).toHaveText(['Sources and Claims', 'Evidence Review']);
      const hrefs = await hrefsIn(page, 'main#main');
      expect(new Set(hrefs).size, path).toBe(hrefs.length);
    }
  });
  test('OV3-03 the family row is the first strip under the title, a viewer has Missions and Meetings, Companies alone has none', async ({
    page,
  }) => {
    await open(page, 'role=viewer', '/operator/missions');
    await expect(
      main(page).getByRole('navigation', { name: 'Commercial Work pages' }).getByRole('link'),
    ).toHaveText(['Missions', 'Meetings']);
    await open(page, 'role=viewer', '/operator/research');
    await expect(main(page).getByRole('navigation', { name: 'Network pages' })).toHaveCount(0);
  });
  test('OV3-03 a mission room (two levels deep) draws no family row', async ({ page }) => {
    await open(
      page,
      `${all}&role=owner`,
      '/operator/missions/123e4567-e89b-42d3-a456-426614174000',
    );
    await expect(main(page).getByRole('navigation', { name: 'Commercial Work pages' })).toHaveCount(
      0,
    );
  });
  test('OV3-03 the family row fits a phone: no sideways scroll of the page, 44 px tabs', async ({
    page,
  }) => {
    for (const width of [320, 390]) {
      await open(page, `${all}&role=owner`, '/operator/network', { width, height: 844 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0);
      for (const link of await main(page)
        .getByRole('navigation', { name: 'Network pages' })
        .getByRole('link')
        .all())
        expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
  });
});

test.describe('OV3-04 Business landing', () => {
  const six = [
    'Money',
    'Reports',
    'Routes and Settings',
    'Team and Access',
    'System Status',
    'All Tools',
  ];
  for (const [role, rows] of [
    ['owner', six],
    ['admin', six],
    ['operator', ['Money', 'Reports', 'System Status', 'All Tools']],
    ['reviewer', ['Money', 'Reports', 'All Tools']],
    ['viewer', ['Money', 'Reports', 'All Tools']],
  ] as const)
    test(`OV3-04 ${role} sees ${rows.length} rows whose link names are the titles, each with its line under it`, async ({
      page,
    }) => {
      await open(page, `${all}&role=${role}`, '/operator/business');
      await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('Business');
      const list = main(page).getByRole('list', { name: 'Business pages' });
      await expect(list.getByRole('link')).toHaveText([...rows]);
      await expect(list.locator('li > p')).toHaveCount(rows.length);
      // No heading repeats the page title inside the list, no count, no card per row.
      await expect(main(page).getByRole('heading', { level: 2 })).toHaveCount(0);
      expect(await list.innerText()).not.toMatch(/\d/);
      // Business is the one lit row, and it is the page itself.
      await expect(sidebar(page).locator('[aria-current]')).toHaveText('Business');
      await expect(sidebar(page).locator('[aria-current]')).toHaveAttribute('aria-current', 'page');
      // No back link on the landing: it is a top page.
      await expect(main(page).locator('a.ux-back')).toHaveCount(0);
    });
  test('OV3-04 each row opens the page it names, with the workspace kept', async ({ page }) => {
    await open(page, `${all}&role=owner`, '/operator/business');
    const list = main(page).getByRole('list', { name: 'Business pages' });
    const href = (name: string) =>
      list.getByRole('link', { name, exact: true }).getAttribute('href');
    expect(await href('Money')).toBe(`/operator/commercial${w}`);
    expect(await href('Reports')).toBe(`/operator/delivery${w}`);
    expect(await href('Routes and Settings')).toBe(`/operator/settings${w}`);
    expect(await href('Team and Access')).toBe(`/operator/controls${w}`);
    expect(await href('System Status')).toBe(`/operator/operations${w}`);
    expect(await href('All Tools')).toBe(`/operator/all-tools${w}`);
  });
  test('OV3-04 one column at every width: rows 56 px at least, no sideways scroll, axe clean', async ({
    page,
  }) => {
    for (const width of [320, 390, 768, 1024, 1440]) {
      await open(page, `${all}&role=owner`, '/operator/business', { width, height: 900 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
        `${width}`,
      ).toBeLessThanOrEqual(0);
      const links = await main(page)
        .getByRole('list', { name: 'Business pages' })
        .getByRole('link')
        .all();
      const left = (await links[0]!.boundingBox())!.x;
      for (const link of links) {
        const box = (await link.boundingBox())!;
        expect(box.height, `${width}`).toBeGreaterThanOrEqual(56);
        expect(box.x, `${width} one column`).toBe(left);
      }
      const results = await new AxeBuilder({ page }).include('main#main').analyze();
      expect(
        results.violations.map((v) => v.id),
        `${width}`,
      ).toEqual([]);
    }
  });
  for (const path of [
    '/operator/commercial',
    '/operator/delivery',
    '/operator/settings',
    '/operator/assistance',
    '/operator/control-center',
    '/operator/controls',
    '/operator/audit',
    '/operator/operations',
    '/operator/dashboard',
    '/operator/health',
    '/operator/readiness',
    '/operator/all-tools',
  ])
    test(`OV3-04 OV3-06 ${path} has exactly one back link, to Business, above the title`, async ({
      page,
    }) => {
      await open(page, `${all}&role=owner`, path);
      const back = main(page).locator('a.ux-back');
      await expect(back).toHaveCount(1);
      await expect(back).toHaveText('Back to Business');
      await expect(back).toHaveAttribute('href', `/operator/business${w}`);
      expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      // Before the title in the header, never in the primary slot, and no second link to the same address.
      expect(
        await page.evaluate(() => {
          const link = document.querySelector('main#main a.ux-back')!;
          const title = document.querySelector('main#main h1')!;
          return !!(link.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING);
        }),
      ).toBe(true);
      await expect(main(page).locator('.ux-frame-primary a.ux-back')).toHaveCount(0);
      const hrefs = await hrefsIn(page, 'main#main');
      expect(hrefs.filter((href) => href === `/operator/business${w}`)).toHaveLength(1);
    });
  test('OV3-06 a top page (Missions, Companies, Business, Today) has no back link', async ({
    page,
  }) => {
    for (const path of [
      '/operator',
      '/operator/missions',
      '/operator/research',
      '/operator/business',
    ]) {
      await open(page, `${all}&role=owner`, path);
      await expect(main(page).locator('a.ux-back'), path).toHaveCount(0);
    }
  });
  test('OV3-06 the back link is a quiet link: 14 px, no button fill, no sideways scroll at 320 px', async ({
    page,
  }) => {
    await open(page, `${all}&role=owner`, '/operator/commercial', { width: 320, height: 568 });
    const style = await main(page)
      .locator('a.ux-back')
      .evaluate((el) => {
        const s = getComputedStyle(el);
        return {
          size: s.fontSize,
          weight: s.fontWeight,
          bg: s.backgroundColor,
          deco: s.textDecorationLine,
        };
      });
    expect(style.size).toBe('14px');
    expect(style.weight).toBe('600');
    expect(style.bg).toBe('rgba(0, 0, 0, 0)');
    expect(style.deco).toBe('none');
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
  });
});

test.describe('OV3-08 phone drawer', () => {
  for (const [width, height] of [
    [390, 844],
    [320, 568],
  ] as const)
    for (const [role, count] of [
      ['owner', 5],
      ['operator', 4],
    ] as const)
      for (const text of [100, 200])
        test(`OV3-08 ${role} drawer lists ${count} rows without scrolling at ${width} x ${height}, ${text}% text`, async ({
          page,
        }) => {
          await open(page, `${all}&role=${role}`, '/operator', { width, height });
          if (text !== 100)
            await page.evaluate((percent) => {
              document.documentElement.style.fontSize = `${percent}%`;
            }, text);
          await page.getByRole('button', { name: 'Menu', exact: true }).click();
          const drawer = page.getByRole('dialog', { name: 'Team sections' });
          await expect(drawer.getByRole('link')).toHaveCount(count);
          const fits = await page.evaluate(() => {
            const nav = document.querySelector('#workspace-navigation') as HTMLElement;
            const panel = nav.closest('.ux-leftnav-panel') as HTMLElement;
            return {
              nav: nav.scrollHeight - nav.clientHeight,
              panel: panel.scrollHeight - panel.clientHeight,
            };
          });
          expect(fits.nav).toBeLessThanOrEqual(0);
          expect(fits.panel).toBeLessThanOrEqual(0);
          for (const link of await drawer.getByRole('link').all())
            expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
          await expect(page.getByRole('button', { name: 'Close menu' })).toBeVisible();
        });
});
