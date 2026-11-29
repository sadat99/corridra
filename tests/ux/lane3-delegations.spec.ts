import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';
import { fixtureTenant, startP5cFixture } from '../operator/p5c-desk-fixture';
import { answerReads } from '../operator/p5c-desk-world';

// Option D lane 3, PR 2 (S06, S07): the Delegations overview and both programme pages at every width the UX gate uses,
// drawn in the real team frame (the P5c fixture) with invented answers. No sideways page scroll, one h1, 44 px targets
// up to 768 px and axe clean. LANE3_SHOTS names a folder to write the 390, 768 and 1440 screenshots to.
let fixture: Awaited<ReturnType<typeof startP5cFixture>>;
test.beforeAll(async () => {
  fixture = await startP5cFixture();
});
test.afterAll(async () => {
  await fixture.close();
});

const managed = '00000000-0000-4000-8000-0000000000f1';
const independent = '00000000-0000-4000-8000-0000000000f2';
const row = {
  programmeId: independent,
  workspaceId: '00000000-0000-4000-8000-0000000000f3',
  title: 'Invented machinery delegation to Guangzhou and Foshan for farm equipment dealers',
  organiser: 'Invented Dhaka Agro Traders Association',
  address: 'invented-machinery-delegation-abcdefghij',
  pageState: 'OPEN',
  pageVersion: 2,
  publishedAt: '2026-11-10T09:00:00.000Z',
  closesAt: '2026-12-20T09:00:00.000Z',
  startsOn: '2027-04-12',
  endsOn: '2027-04-18',
  archived: false,
  counts: {
    applications: { SUBMITTED: 3, WAITLISTED: 1 },
    registrations: 2,
    places: 2,
    capacity: 10,
  },
};
const managedProgramme = {
  id: managed,
  name: 'Invented Canton Fair buying trip for Bangladesh garment buyers',
  reportingPurpose: 'Invented reporting for the chamber of commerce and its members',
  createdAt: '2026-11-01T09:00:00.000Z',
};
async function open(page: Page, path: string, width: number) {
  await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await answerReads(page, { role: 'owner' });
  await page.route('**/api/team-delegations/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/overview'))
      return route.fulfill({
        json:
          url.searchParams.get('view') === 'corridra'
            ? { view: 'corridra', role: 'owner', programmes: [managedProgramme], programmeTotal: 1 }
            : { view: 'independent', programmes: [row], total: 1, nextAfter: null },
      });
    return route.fulfill({
      json:
        url.searchParams.get('kind') === 'corridra'
          ? {
              kind: 'corridra',
              programme: managedProgramme,
              participants: [
                {
                  reference: 'P-001',
                  missionId: '00000000-0000-4000-8000-0000000000f4',
                  missionStatus: 'MEETINGS',
                },
              ],
              publications: [],
              links: [],
              capped: false,
            }
          : {
              kind: 'independent',
              ...row,
              history: [{ version: 2, publishedAt: row.publishedAt, closesAt: row.closesAt }],
            },
    });
  });
  await page.goto(`${fixture.origin}${path}?workspace=${fixtureTenant}&v41=on&role=owner`);
  await expect(page.locator('main [role="tab"]').first()).toBeVisible();
}
async function check(page: Page, width: number) {
  expect(await page.locator('h1').count()).toBe(1);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  if (width <= 768) {
    const small = await page.locator('main').evaluate((root) =>
      [...root.querySelectorAll<HTMLElement>('button, a[href], select, [role="tab"]')]
        .filter((el) => el.offsetParent !== null)
        .map((el) => ({ text: el.textContent?.trim() ?? '', box: el.getBoundingClientRect() }))
        .filter(({ box }) => box.height < 43.5)
        .map(({ text }) => text),
    );
    expect(small).toEqual([]);
  }
  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(axe.violations.map((violation) => violation.id)).toEqual([]);
}
const folder = process.env.LANE3_SHOTS;
const shoot = async (page: Page, name: string, width: number) => {
  if (!folder || ![390, 768, 1440].includes(width)) return;
  mkdirSync(folder, { recursive: true });
  await page.screenshot({ path: `${folder}/${name}-${width}.png`, fullPage: true });
};

for (const width of [320, 390, 768, 1024, 1440, 1920]) {
  test(`Delegations overview, both views, at ${width} px: no sideways scroll, one h1, axe clean`, async ({
    page,
  }) => {
    await open(page, '/operator/delegations', width);
    await expect(page.getByRole('link', { name: managedProgramme.name })).toBeVisible();
    await check(page, width);
    await shoot(page, 'delegations-managed', width);
    await page.getByRole('tab', { name: 'Independent organisers' }).click();
    await page.getByRole('button', { name: 'Load Independent Programmes' }).click();
    await expect(page.getByRole('link', { name: row.title })).toBeVisible();
    await check(page, width);
    await shoot(page, 'delegations-independent', width);
  });

  test(`both programme pages at ${width} px: no sideways scroll, one h1, axe clean`, async ({
    page,
  }) => {
    await open(page, `/operator/delegations/corridra/${managed}`, width);
    await expect(
      page.getByRole('heading', { level: 1, name: managedProgramme.name }),
    ).toBeVisible();
    await check(page, width);
    await shoot(page, 'programme-managed', width);
    await page.getByRole('tab', { name: 'People' }).click();
    await check(page, width);
    await open(page, `/operator/delegations/independent/${independent}`, width);
    await expect(page.getByRole('heading', { level: 1, name: row.title })).toBeVisible();
    await check(page, width);
    await shoot(page, 'programme-independent', width);
    await page.getByRole('tab', { name: 'People' }).click();
    await expect(page.getByText('2 of 10')).toBeVisible();
    await check(page, width);
  });
}
