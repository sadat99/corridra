import { writeFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { startPagePatternFixture } from './d4-page-pattern-fixture';

// Option D Lane 4, PR B: Reports, Assistance and Health words. Presentation only. Every word comes from a
// value the page already reads (report status) or from a fixed rule, and no request or payload changes.
// LANE4_RECORD=<file> writes the sorted list of every API request the three pages make, so the same run
// on the old and the new code can be compared byte for byte.
let fixture: Awaited<ReturnType<typeof startPagePatternFixture>>;
test.beforeAll(async () => {
  fixture = await startPagePatternFixture();
});
test.afterAll(async () => {
  await fixture.close();
});

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const publication = (n: number, title: string, revoked: boolean) => ({
  id: id(800 + n),
  mission_id: id(700 + n),
  copy: { title, company: 'Dhaka Knit Co' },
  revoked,
});
const delivery = (publications: ReturnType<typeof publication>[]) => ({
  role: 'owner',
  programmes: [],
  programmeTotal: 0,
  participants: [],
  publications,
  links: [],
  requests: [],
  owners: [],
});

type Seen = string[];
async function open(
  page: Page,
  path: string,
  publications: ReturnType<typeof publication>[],
  role = 'owner',
) {
  const seen: Seen = [];
  page.on('pageerror', (error) => {
    throw error;
  });
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/'))
      seen.push(
        `${request.method()} ${url.pathname}${url.search} ${request.postData() ?? ''}`.trim(),
      );
  });
  await page.route('**/api/**', (route) =>
    route.fulfill({ status: 404, json: { error: 'Not part of this fixture' } }),
  );
  await page.route('**/api/team-work/flags', (route) =>
    route.fulfill({ json: { missionsV2: true } }),
  );
  await page.route('**/api/workspace/workspace?*', (route) =>
    route.fulfill({
      json: {
        purpose: 'synthetic_validation',
        uploadsConfigured: false,
        scanMode: 'bypass',
        role,
        sources: [],
        claims: [],
        evidence: [],
        facts: [],
      },
    }),
  );
  await page.route('**/api/workspace/config?*', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/notifications?*', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/workspace/missions?*', (route) =>
    route.fulfill({ json: { total: 0, missions: [] } }),
  );
  await page.route('**/api/workspace/delivery?*', (route) =>
    route.fulfill({
      json: route.request().url().includes('action=options')
        ? { meetings: [], opportunities: [] }
        : route.request().url().includes('action=experience')
          ? {
              organisations: [],
              contexts: [],
              agenda: [],
              requirements: [],
              targets: [],
              quotations: [],
              links: [],
              rfqs: [],
              disclosures: [],
              responses: [],
            }
          : { ...delivery(publications), role },
    }),
  );
  await page.goto(`${fixture.origin}${path}?v41=on&role=${role}`);
  await expect(page.getByLabel('Workspace status')).toBeAttached();
  await expect(page.getByText('Loading workspace…')).toHaveCount(0);
  return seen;
}

const threeReports = [
  publication(1, 'Progress report', false),
  publication(2, 'First report', true),
  publication(3, 'Market report', false),
];

test('Reports says what the list holds, counted from the reports it read', async ({ page }) => {
  await open(page, '/operator/delivery', threeReports);
  const section = page.locator('#workspace-delivery');
  const count = section.locator('[data-report-count]');
  await expect(count).toHaveText('3 reports: 2 approved, 1 withdrawn');
  await expect(count).toHaveAttribute('lang', 'en');
  await expect(section.locator('.ux-status')).toHaveText(['Approved', 'Withdrawn', 'Approved']);
  await expect(section).toContainText('A withdrawn report stays listed.');
});

test('at the 1000 cap the count says first 1000 and never a total', async ({ page }) => {
  const many = Array.from({ length: 1000 }, (_, n) => publication(n, `Report ${n}`, n % 4 === 0));
  await open(page, '/operator/delivery', many);
  const count = page.locator('#workspace-delivery').locator('[data-report-count]');
  await expect(count).toHaveText('First 1000 reports: 750 approved, 250 withdrawn');
});

test('Reports with no report says nothing is counted and does not invent a status', async ({
  page,
}) => {
  await open(page, '/operator/delivery', []);
  const section = page.locator('#workspace-delivery');
  await expect(section.locator('[data-report-count]')).toHaveText('0 reports');
  await expect(section.locator('.ux-status')).toHaveCount(0);
  await expect(section.getByText('No report has been approved yet.')).toBeVisible();
});

test('a viewer reads the same list with no share request sent', async ({ page }) => {
  const seen = await open(page, '/operator/delivery', threeReports, 'viewer');
  await expect(page.locator('#workspace-delivery').locator('[data-report-count]')).toBeVisible();
  expect(seen.filter((line) => line.startsWith('POST'))).toEqual([]);
});

test('Assistance says connecting does not turn on AI', async ({ page }) => {
  await open(page, '/operator/assistance', []);
  const note = page
    .locator('#workspace-ai')
    .getByText(
      'Connecting a provider does not turn on AI. An owner turns it on separately, and every answer is reviewed.',
    );
  await expect(note).toBeVisible();
  await expect(note).toHaveAttribute('lang', 'en');
});

test('Health says a mark comes from a recorded reading and names what is not available yet', async ({
  page,
}) => {
  await open(page, '/operator/health', []);
  const health = page.locator('#ops-health');
  await expect(health).toContainText(
    'A mark here comes from a recorded reading. A deployment alone never makes anything look healthy.',
  );
  await expect(health).toContainText(
    'Not available yet: file scanning; real payments and payouts.',
  );
});

test('the three pages send the requests recorded for them', async ({ page }) => {
  const lines: string[] = [];
  for (const [path, publications] of [
    ['/operator/delivery', threeReports],
    ['/operator/assistance', []],
    ['/operator/health', []],
  ] as const) {
    const seen = await open(page, path, [...publications]);
    await page.waitForTimeout(500);
    lines.push(`# ${path}`, ...[...seen].sort());
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    page.removeAllListeners('request');
  }
  if (process.env.LANE4_RECORD) writeFileSync(process.env.LANE4_RECORD, `${lines.join('\n')}\n`);
  expect(lines.some((line) => line.startsWith('POST'))).toBe(false);
});

// Evidence only: LANE4_SHOTS=<folder> saves each changed page at 390, 768 and 1440. Nothing is asserted.
test('page pictures for review (only when LANE4_SHOTS is set)', async ({ page }) => {
  test.skip(!process.env.LANE4_SHOTS, 'LANE4_SHOTS not set');
  for (const [name, path, publications] of [
    ['reports', '/operator/delivery', threeReports],
    ['assistance', '/operator/assistance', []],
    ['health', '/operator/health', []],
  ] as const) {
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await open(page, path, [...publications]);
      await page.waitForTimeout(500);
      await page.screenshot({
        path: `${process.env.LANE4_SHOTS}/${name}-${width}.png`,
        fullPage: true,
      });
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      page.removeAllListeners('request');
    }
  }
});
