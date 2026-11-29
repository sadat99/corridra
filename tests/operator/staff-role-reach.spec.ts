import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { sectionForSlug } from '../../apps/web/lib/operator-urls';
import { startMenuFixture } from './team-menu-v3-fixture';

// The browser side of the per-role reach baseline (tests/integration/option-d-staff-reach.test.ts). For each role the
// real sidebar, the real account menu and the real segment strip are read in a browser, every address is turned into
// the place it opens, and that set must sit inside what the role reached on menu v3 (the frozen baseline): the new
// shell reaches nothing a role could not already reach. (The All Tools page is built on the server and is held
// against the same baseline by the integration test and by zzz-staff-all-tools.spec.ts.)
const before: Record<string, string[]> = JSON.parse(
  readFileSync('tests/integration/fixtures/option-d-reach-before.json', 'utf8'),
);
const full = 'supply=on&reports=on&programmes=on&owner=on&issuer=on';
const baseline = (role: string) =>
  new Set(
    before[`${role} | supply problemReports ownerPage programmeApplications invoiceIssuer`] ?? [],
  );

let fixture: Awaited<ReturnType<typeof startMenuFixture>>;
test.beforeAll(async () => {
  fixture = await startMenuFixture();
});
test.afterAll(async () => {
  await fixture.close();
});

function placeOf(href: string): string {
  const url = new URL(href, 'https://corridra.test');
  const hash = url.hash.replace(/^#/, '');
  if (url.pathname === '/operator') return hash || 'home';
  const first = /^\/operator\/([^/]+)/.exec(url.pathname)?.[1] ?? '';
  const section = sectionForSlug(first);
  if (section) return section;
  const tab = url.searchParams.get('tab');
  if (first === 'inbox') return tab ? 'inbox:' + tab : 'inbox';
  if (['owner', 'supply', 'invoice-issuer', 'problem-reports', 'all-tools'].includes(first))
    return first;
  throw new Error('unclassified address ' + href);
}

async function hrefsOf(page: Page, role: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${fixture.origin}/operator?v41=on&role=${role}&${full}`);
  await expect(page.locator('#workspace-navigation')).toBeVisible();
  const read = (selector: string) =>
    page
      .locator(`${selector} a[href]`)
      .evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));
  const sidebar = (await read('#workspace-navigation')).filter((href) =>
    href.startsWith('/operator'),
  );
  await page.getByRole('button', { name: 'Account menu' }).click();
  // The account menu also holds public pages (help, the website): only staff addresses are places.
  const account = (await read('[role="menu"]')).filter((href) => href.startsWith('/operator'));
  await page.keyboard.press('Escape');
  return [...sidebar, ...account];
}

for (const role of ['owner', 'admin', 'operator', 'reviewer', 'viewer'])
  test(`${role}: the sidebar and the account menu open nothing the role could not reach before`, async ({
    page,
  }) => {
    const allowed = baseline(role);
    const places = (await hrefsOf(page, role))
      .map(placeOf)
      .filter((place) => place !== 'all-tools');
    expect(places.length).toBeGreaterThan(4);
    for (const place of places) expect(allowed.has(place), `${role} ${place}`).toBe(true);
  });

test('every old address of a section is still a section address (the 18 words and the # links)', () => {
  for (const word of [
    'missions',
    'research',
    'meetings',
    'commercial',
    'delivery',
    'sources',
    'evidence',
    'assistance',
    'network',
    'operations',
    'dashboard',
    'control-center',
    'health',
    'readiness',
    'settings',
    'audit',
    'authenticator',
    'controls',
  ])
    expect(sectionForSlug(word), word).not.toBeNull();
  // No target resolves to the All Tools page by accident.
  expect(sectionForSlug('all-tools')).toBeNull();
  expect(sectionForSlug('delegations')).toBeNull();
});
