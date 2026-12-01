import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { build } from 'esbuild';
import { createServer, type Server } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Operator v3 Network pages (owner pack docs/revamp/specs/operator-v3, OV3-26, OV3-27, OV3-02 copy, OV3-32). The Supply and Helpers
// screens are bundled from the source with the real stylesheets; every request is answered here with invented rows, so no
// database is needed. Each test name carries its OV3 id.
const tenant = '00000000-0000-4000-8000-0000000000a1';
const supplyTenant = tenant;
const snapshot = (enabled = true) => ({
  purpose: 'SAMPLE',
  enabled,
  profiles: [],
  profilesTotal: 0,
  profilesNext: null,
  tasks: [],
  tasksTotal: 0,
  tasksNext: null,
  performance: [],
});
const invitations = (enabled = true) => ({
  installed: true,
  enabled,
  invitations: [],
  next: null,
  countries: [{ code: 'DE', name: 'Germany' }],
});

let helpers: Server;
let helpersOrigin = '';
test.beforeAll(async () => {
  const source = (path: string) => JSON.stringify(resolve('apps/web', path));
  const result = await build({
    stdin: {
      contents: `import{createRoot}from'react-dom/client';
      import{OperatorFlags}from ${source('app/operator/operator-flags.tsx')};
      import{ExecutionNetwork}from ${source('app/operator/network.tsx')};
      import{SupplyHub}from ${source('app/operator/supply/supply-hub.tsx')};
      import{DncPanel}from ${source('app/operator/supply/dnc-panel.tsx')};
      import ${source('app/operator/supply/supply.css')};
      const query=new URLSearchParams(location.search);
      const on=query.get('v41')==='on';
      const role=query.get('role')??'owner';
      const screen=query.get('screen');
      createRoot(document.getElementById('fixture')).render(
        screen==='hub'||screen==='dnc'
        ? <main id="main" className="operator-page ux-workspace ux-desk-frame"><h1>Supply</h1>
          <OperatorFlags replyReview={false} supplySources teamDeskV41={on}>{screen==='hub'?<SupplyHub tenant="${tenant}" role={role} desk={on}/>:<DncPanel tenant="${tenant}" role={role}/>}</OperatorFlags></main>
        : <main id="main" className="operator-page ux-workspace"><h1>Helpers</h1>
        <OperatorFlags replyReview={false} teamDeskV41={on}><ExecutionNetwork tenant="${tenant}" role={role} workspaceName="Invented workspace"/></OperatorFlags></main>);`,
      loader: 'tsx',
      resolveDir: resolve('apps/web'),
    },
    nodePaths: [resolve('apps/web/node_modules')],
    bundle: true,
    write: false,
    outdir: 'out',
    loader: { '.css': 'css', '.woff2': 'empty' },
    external: ['/flags/*'],
    format: 'esm',
    platform: 'browser',
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
    plugins: [
      {
        name: 'fixture-next',
        setup(b) {
          b.onResolve({ filter: /^next\/(link|navigation)$/ }, (args) => ({
            path: args.path,
            namespace: 'fixture',
          }));
          b.onLoad({ filter: /.*/, namespace: 'fixture' }, (args) => ({
            loader: 'tsx',
            resolveDir: resolve('apps/web'),
            contents:
              args.path === 'next/link'
                ? 'export default function Link({prefetch,...props}){return <a {...props}/>}'
                : 'export const useRouter=()=>({push(){},replace(){},refresh(){}});export const usePathname=()=>"/operator/network";export const useSearchParams=()=>new URLSearchParams();',
          }));
        },
      },
    ],
  });
  const bundle = result.outputFiles.find((file) => file.path.endsWith('.js'))!.text;
  const componentCss = result.outputFiles.find((file) => file.path.endsWith('.css'))?.text ?? '';
  const css = readFileSync(resolve('apps/web/app/globals.css'), 'utf8');
  helpers = createServer((req, res) => {
    const path = new URL(req.url!, 'http://fixture.invalid').pathname;
    if (path === '/fixture.js') {
      res.setHeader('Content-Type', 'text/javascript');
      res.end(bundle);
    } else if (path === '/fixture.css') {
      res.setHeader('Content-Type', 'text/css');
      res.end(css + '\n' + componentCss);
    } else {
      res.setHeader('Content-Type', 'text/html');
      res.end(
        '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Helpers</title><link rel="stylesheet" href="/fixture.css"></head><body><div id="fixture"></div><script type="module" src="/fixture.js"></script></body></html>',
      );
    }
  });
  await new Promise<void>((done) => helpers.listen(0, '127.0.0.1', done));
  helpersOrigin = 'http://127.0.0.1:' + (helpers.address() as { port: number }).port;
});
test.afterAll(async () => {
  await new Promise<void>((done) => helpers.close(() => done()));
});

async function openHelpers(
  page: Page,
  options: { v41?: boolean; role?: string; enabled?: boolean; width?: number } = {},
) {
  const { v41 = true, role = 'owner', enabled = true, width = 1440 } = options;
  await page.setViewportSize({ width, height: 900 });
  await page.route('**/api/workspace/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/workspace/network') return route.fulfill({ json: snapshot(enabled) });
    if (path === '/api/workspace/network-invitations')
      return route.fulfill({ json: invitations(enabled) });
    return route.fulfill({ status: 404, json: {} });
  });
  await page.goto(`${helpersOrigin}/?v41=${v41 ? 'on' : 'off'}&role=${role}`);
  await expect(page.getByRole('tablist', { name: 'Network sections' })).toBeVisible();
  await expect(page.getByText('Loading reviewed workspace…')).toHaveCount(0);
}
async function openSupply(page: Page, screen: 'hub' | 'dnc', width = 1440, v41 = true) {
  await page.setViewportSize({ width, height: 900 });
  await page.route('**/api/supply/**', (route) =>
    route.fulfill({
      json: {
        moduleOpen: true,
        sources: [],
        missions: [],
        candidates: [],
        blocks: [],
        kinds: [],
        routeKinds: [],
      },
    }),
  );
  await page.goto(`${helpersOrigin}/?screen=${screen}&v41=${v41 ? 'on' : 'off'}`);
  await expect(page.locator('main#main h1')).toHaveText('Supply');
  await expect(page.locator('.supply-flow, .ux-subtabs').first()).toBeVisible();
}
const supplyRow = (page: Page) => page.locator('main#main');
const tabNames = (page: Page, name: string) => page.getByRole('tablist', { name }).getByRole('tab');
type Box = { x: number; y: number; width: number; height: number };
const box = async (locator: ReturnType<Page['locator']>) => (await locator.boundingBox()) as Box;
/** The four entries of the Supply row on either page, in order: Sources, Missions, Route Kinds, Do Not Contact. */
async function entries(page: Page, screen: 'hub' | 'dnc') {
  const scope =
    screen === 'hub'
      ? page.getByRole('tablist', { name: 'Supply sections' }).getByRole('tab')
      : page.getByRole('navigation', { name: 'Supply sections' }).getByRole('link');
  const [sources, missions, routeKinds] = await Promise.all(
    ['Sources', 'Missions', 'Route Kinds'].map((name) =>
      box(scope.getByText(name, { exact: true })),
    ),
  );
  const dnc = await box(page.getByRole('link', { name: 'Do Not Contact', exact: true }));
  return { sources: sources!, missions: missions!, routeKinds: routeKinds!, dnc };
}

for (const width of [768, 1440])
  test(`OV3-26: Do Not Contact is the fourth tab, adjacent after Route Kinds on one line, in the same place on both pages at ${width} px`, async ({
    page,
  }) => {
    await openSupply(page, 'hub', width);
    await expect(tabNames(page, 'Supply sections')).toHaveText([
      'Sources',
      'Missions',
      'Route Kinds',
    ]);
    const hub = await entries(page, 'hub');
    const link = page.getByRole('link', { name: 'Do Not Contact', exact: true });
    await expect(link).toHaveCount(1);
    await expect(link).toHaveAttribute(
      'href',
      `/operator/supply/do-not-contact?workspace=${supplyTenant}`,
    );
    // The same line as Route Kinds, after it, and next to it: the gap is one small step, never the width of the column.
    expect(Math.abs(hub.dnc.y - hub.routeKinds.y)).toBeLessThanOrEqual(1);
    expect(hub.dnc.x).toBeGreaterThanOrEqual(hub.routeKinds.x + hub.routeKinds.width - 1);
    expect(hub.dnc.x - (hub.routeKinds.x + hub.routeKinds.width)).toBeLessThanOrEqual(16);
    // The same shape as a tab: height, padding, tab radius and the bottom border it shares with the three tabs (type size is the
    // shared token; the fixture has no font files, so it is not compared here).
    expect(hub.dnc.height).toBeGreaterThanOrEqual(44);
    expect(Math.abs(hub.dnc.height - hub.routeKinds.height)).toBeLessThanOrEqual(1);
    const look = (locator: ReturnType<Page['locator']>) =>
      locator.evaluate((element) => {
        const style = getComputedStyle(element);
        return [style.paddingInlineStart, style.borderBottomWidth, style.borderTopLeftRadius];
      });
    expect(await look(link)).toEqual(await look(page.getByRole('tab', { name: 'Route Kinds' })));
    await openSupply(page, 'dnc', width);
    const own = await entries(page, 'dnc');
    // The same place on both pages: the same left edge, the same line for every entry, and on this page too Do Not Contact is
    // directly after Route Kinds. (Entry widths follow the font, so only the start and the lines are compared.)
    expect(Math.abs(own.sources.x - hub.sources.x)).toBeLessThanOrEqual(2);
    for (const key of ['sources', 'missions', 'routeKinds', 'dnc'] as const)
      expect(Math.abs(own[key].y - hub[key].y), key).toBeLessThanOrEqual(2);
    expect(own.dnc.x).toBeGreaterThanOrEqual(own.routeKinds.x + own.routeKinds.width - 1);
    expect(own.dnc.x - (own.routeKinds.x + own.routeKinds.width)).toBeLessThanOrEqual(16);
  });

for (const width of [320, 390])
  test(`OV3-26: the four Supply entries wrap together in order at ${width} px`, async ({
    page,
  }) => {
    for (const screen of ['hub', 'dnc'] as const) {
      await openSupply(page, screen, width);
      const { sources, missions, routeKinds, dnc } = await entries(page, screen);
      // Reading order: each entry starts on the same line as the one before or on a later one, and Do Not Contact
      // never sits beside Sources while Route Kinds is below it.
      expect(missions.y, screen).toBeGreaterThanOrEqual(sources.y - 1);
      expect(routeKinds.y, screen).toBeGreaterThanOrEqual(missions.y - 1);
      expect(dnc!.y, screen).toBeGreaterThanOrEqual(routeKinds.y - 1);
      if (Math.abs(dnc!.y - routeKinds.y) <= 1)
        expect(dnc!.x, screen).toBeGreaterThan(routeKinds.x);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        `${screen} sideways scroll`,
      ).toBe(false);
    }
  });

test('OV3-26: Do Not Contact page marks itself, the other three are links to the hub tabs, each address once', async ({
  page,
}) => {
  await openSupply(page, 'dnc');
  const row = page.getByRole('navigation', { name: 'Supply sections' });
  await expect(row.getByRole('link')).toHaveText([
    'Sources',
    'Missions',
    'Route Kinds',
    'Do Not Contact',
  ]);
  await expect(row.getByRole('link', { name: 'Do Not Contact', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(row.locator('[aria-current]')).toHaveCount(1);
  await expect(row.getByRole('link', { name: 'Sources', exact: true })).toHaveAttribute(
    'href',
    `/operator/supply?tab=sources&workspace=${supplyTenant}`,
  );
  const hrefs = await supplyRow(page)
    .locator('a[href]')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')));
  expect(hrefs.filter((href, index) => hrefs.indexOf(href) !== index)).toEqual([]);
});

test('OV3-26: with the team desk off the Supply hub and Do Not Contact page keep their old markup', async ({
  page,
}) => {
  await openSupply(page, 'hub', 1440, false);
  await expect(
    page.locator('.supply-hub-desk, .supply-hub-tabs, .supply-tablink, .supply-tabrow'),
  ).toHaveCount(0);
  // The old intro line: the way to Do Not Contact is the plain text link at the end of it.
  await expect(page.locator('.supply-head > p.supply-head-end > a.text-link')).toHaveText(
    'Do Not Contact',
  );
  await expect(page.getByRole('navigation', { name: 'Supply sections' })).toHaveCount(0);
  await openSupply(page, 'dnc', 1440, false);
  await expect(page.locator('.supply-tablink, .supply-tabrow')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Supply sections' })).toHaveCount(0);
  await expect(page.getByRole('link')).toHaveCount(0);
});

for (const [tab, name] of [
  ['sources', 'Sources'],
  ['missions', 'Missions'],
  ['route-kinds', 'Route Kinds'],
] as const)
  test(`OV3-26: the ${name} link of the Do Not Contact row opens the ${name} tab of the hub`, async ({
    page,
  }) => {
    // The fixture serves one page for every address, so the hub address the link opens is answered with the hub fixture
    // carrying the same query; the tab is then chosen by the shared tabs from ?tab=, exactly as on the real hub.
    await page.route('**/operator/supply?**', (route) => {
      const target = new URL(route.request().url());
      return route.fulfill({
        status: 302,
        headers: {
          location: `${helpersOrigin}/?screen=hub&v41=on&tab=${target.searchParams.get('tab')}`,
        },
      });
    });
    await openSupply(page, 'dnc');
    await page
      .getByRole('navigation', { name: 'Supply sections' })
      .getByRole('link', { name, exact: true })
      .click();
    await expect(page.getByRole('tab', { name, exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(new URL(page.url()).searchParams.get('tab')).toBe(tab);
  });

test('OV3-27: Helpers shows Assigned Work, Quality, Rewards in order with Create a scoped task', async ({
  page,
}) => {
  await openHelpers(page, { role: 'operator' });
  await expect(tabNames(page, 'Network sections')).toHaveText([
    'Assigned Work',
    'Quality',
    'Rewards',
  ]);
  await expect(page.getByRole('tab', { name: 'Assigned Work', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('tab', { name: 'Tasks', exact: true })).toHaveCount(0);
  await expect(page.getByText('Create a scoped task', { exact: true })).toBeVisible();
});

for (const role of ['owner', 'admin'])
  test(`OV3-27: Invite a Helper is an extra tab after the three for an ${role}`, async ({
    page,
  }) => {
    await openHelpers(page, { role });
    await expect(tabNames(page, 'Network sections')).toHaveText([
      'Assigned Work',
      'Quality',
      'Rewards',
      'Invite a Helper',
    ]);
    await page.getByRole('tab', { name: 'Invite a Helper', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Send Helper Invitation' })).toBeVisible();
  });

test('OV3-27: Invite a Helper is not offered to an operator, who keeps the three tabs', async ({
  page,
}) => {
  await openHelpers(page, { role: 'operator' });
  await expect(page.getByRole('tab', { name: 'Invite a Helper' })).toHaveCount(0);
  await expect(tabNames(page, 'Network sections')).toHaveCount(3);
});

for (const v41 of [true, false])
  test(`OV3-02 copy: Helpers names no workspace selector or picker (team desk ${v41 ? 'on' : 'off'})`, async ({
    page,
  }) => {
    await openHelpers(page, { v41, enabled: false });
    await expect(page.getByRole('heading', { name: /paused in Invented workspace/ })).toBeVisible();
    await page.getByRole('tab', { name: 'Invite a Helper', exact: true }).click();
    await expect(page.getByText(/Invitations are paused in this workspace/)).toBeVisible();
    const words = await page.locator('#fixture').evaluate((root) => root.textContent ?? '');
    expect(words).not.toMatch(/selector|picker/i);
  });

for (const width of [390, 1440])
  test(`OV3-32: Helpers and Supply targets are 44 px and axe is clean at ${width} px`, async ({
    page,
  }) => {
    await openHelpers(page, { width });
    for (const tab of await page.getByRole('tab').all())
      expect((await tab.boundingBox())!.height, 'Helpers tab').toBeGreaterThanOrEqual(44);
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
    for (const screen of ['hub', 'dnc'] as const) {
      await openSupply(page, screen, width);
      const targets = page.locator(
        'main#main [role="tab"], main#main .supply-tablink, main#main .supply-hub-link a',
      );
      expect(await targets.count()).toBeGreaterThanOrEqual(4);
      for (const target of await targets.all())
        expect((await target.boundingBox())!.height, `${screen} entry`).toBeGreaterThanOrEqual(44);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        `${screen} sideways scroll`,
      ).toBe(false);
      expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
    }
  });
