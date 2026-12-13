import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { sectionForSlug } from '../../apps/web/lib/operator-urls';
import { startMenuFixture } from './team-menu-v3-fixture';

// The browser side of the per-role reach baseline (tests/integration/option-d-staff-reach.test.ts). For each role the
// real sidebar (five rows), the family rows and strips of every page it reaches, the search palette (which replaced the
// All Tools page, ADR-099) and the account menu (operator v3, OV3-07: nothing becomes unreachable) are read in a
// browser (the menu fixture, with the real stylesheets and components, section addresses on, the team desk switch
// off so the shell draws the strips). Every address becomes the place it opens; together with the links inside the
// page bodies (a fixed table, the same before and after) the set must EQUAL what the role reached on menu v3. The
// pages themselves are not mounted here, so the direct-link refusals are asserted by workspace.spec.ts and
// zzz-staff-direct-links.spec.ts against the real server.
const before: Record<string, string[]> = JSON.parse(
  readFileSync('tests/integration/fixtures/option-d-reach-before.json', 'utf8'),
);
const full = 'supply=on&reports=on&programmes=on&owner=on&issuer=on';
const baseline = (role: string) =>
  [
    ...(before[`${role} | supply problemReports ownerPage programmeApplications invoiceIssuer`] ??
      []),
  ].sort();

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
  if (['owner', 'supply', 'invoice-issuer', 'problem-reports'].includes(first)) return first;
  // The Delegations overview (the Programmes row since Guardian G78, option B). The one place on it that menu v3
  // reached is the applications list its Applications view links to; the overview and programme pages themselves are
  // new work (inventory rows S06-01 and S07-01, still counted as missing), so they add no place to this baseline.
  if (url.pathname === '/operator/delegations') return 'inbox:applications';
  throw new Error('unclassified address ' + href);
}

/** Links inside the page bodies, which this phase does not touch: the same table as the integration test. */
function inPage(place: string, role: string): string[] {
  switch (place) {
    case 'workspace-missions':
      return ['mission-page'];
    case 'workspace-network':
      return ['network-tasks'];
    case 'supply':
      return ['supply-dnc', 'supply-mission', 'supply-candidate'];
    case 'inbox':
      return ['inbox:erasure', 'inbox:helpers', 'inbox:reports', 'inbox:applications'];
    case 'owner':
      return role === 'owner' ? ['invoice-issuer'] : [];
    default:
      return [];
  }
}

const hrefsIn = (page: Page, selector: string) =>
  page
    .locator(`${selector} a[href]`)
    .evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));

async function openPage(page: Page, role: string, path: string) {
  await page.goto(`${fixture.origin}${path}?role=${role}&urls=on&${full}`);
  await expect(page.locator('#workspace-navigation')).toBeVisible();
}

async function reach(page: Page, role: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  const found = new Set<string>(['home']);
  const hrefsOfPage = async (path: string) => {
    await openPage(page, role, path);
    const sidebar = (await hrefsIn(page, '#workspace-navigation')).filter((href) =>
      href.startsWith('/operator'),
    );
    const strip = await hrefsIn(page, '.ux-desk-segments');
    return [...sidebar, ...strip];
  };
  // The search palette lists every place the role may open, on every page (Ctrl K), as the pages of Business had.
  await openPage(page, role, '/operator');
  await page.keyboard.press('Control+K');
  const palette = page.locator('dialog.ux-palette[open]');
  await expect(palette).toBeVisible();
  // The Actions scope lists every place the role may open (ADR-099: the palette is the index All Tools was).
  await palette.getByRole('button', { name: 'Actions' }).click();
  const offered = (await hrefsIn(page, 'dialog.ux-palette[open]')).filter((href) =>
    href.startsWith('/operator'),
  );
  await page.keyboard.press('Escape');
  for (const href of offered) found.add(placeOf(href));
  const seen = new Set<string>();
  const queue = [
    '/operator',
    ...offered
      .map((href) => new URL(href, 'https://corridra.test').pathname)
      .filter((next) => /^\/operator\/[a-z-]+$/.test(next)),
  ];
  while (queue.length > 0) {
    const path = queue.shift()!;
    if (seen.has(path)) continue;
    seen.add(path);
    for (const href of await hrefsOfPage(path)) {
      const place = placeOf(href);
      found.add(place);
      const next = new URL(href, 'https://corridra.test').pathname;
      // Walk the pages the fixture can draw a strip for: the sections and the owner page.
      if (
        /^\/operator\/[a-z-]+$/.test(next) &&
        !['/operator/supply', '/operator/inbox'].includes(next)
      )
        queue.push(next);
    }
  }
  // The account menu (opened once; it is the same on every page).
  await openPage(page, role, '/operator');
  await page.getByRole('button', { name: 'Account menu' }).click();
  for (const href of (await hrefsIn(page, '[role="menu"]')).filter((entry) =>
    entry.startsWith('/operator'),
  ))
    found.add(placeOf(href));
  await page.keyboard.press('Escape');
  for (const place of [...found]) for (const more of inPage(place, role)) found.add(more);
  return [...found].sort();
}

for (const role of ['owner', 'admin', 'operator', 'reviewer', 'viewer'])
  test(`OV3-07 ${role}: the sidebar, the rows, Business, the search palette and the account menu reach exactly what the role reached before`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const reached = await reach(page, role);
    expect(reached.length).toBeGreaterThan(4);
    expect(reached).toEqual(baseline(role));
  });

test('every old address of a section is still a section address (the 18 words)', () => {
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
  // The retired pages are no section either: the proxy redirects them.
  expect(sectionForSlug('all-tools')).toBeNull();
  expect(sectionForSlug('business')).toBeNull();
  expect(sectionForSlug('delegations')).toBeNull();
});
