import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { build } from 'esbuild';
import { createServer, type Server } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { startSupplyFixture, supplyTenant } from './supply-fixture';

// Operator v3 Network pages (owner pack docs/revamp/specs/operator-v3, OV3-26, OV3-27, OV3-02 copy, OV3-32). The Supply and Helpers
// screens are bundled from the source with the real stylesheets; every request is answered here with invented rows, so no
// database is needed. Each test name carries its OV3 id.
const tenant = '00000000-0000-4000-8000-0000000000a1';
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
let supply: Awaited<ReturnType<typeof startSupplyFixture>>;
test.beforeAll(async () => {
  supply = await startSupplyFixture();
  const source = (path: string) => JSON.stringify(resolve('apps/web', path));
  const result = await build({
    stdin: {
      contents: `import{createRoot}from'react-dom/client';
      import{OperatorFlags}from ${source('app/operator/operator-flags.tsx')};
      import{ExecutionNetwork}from ${source('app/operator/network.tsx')};
      const query=new URLSearchParams(location.search);
      const on=query.get('v41')==='on';
      createRoot(document.getElementById('fixture')).render(
        <main id="main" className="operator-page ux-workspace"><h1>Helpers</h1>
        <OperatorFlags replyReview={false} teamDeskV41={on}><ExecutionNetwork tenant="${tenant}" role={query.get('role')??'owner'} workspaceName="Invented workspace"/></OperatorFlags></main>);`,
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
  await supply.close();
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
async function openSupply(page: Page, screen: 'hub' | 'dnc', width = 1440) {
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
  await page.goto(`${supply.origin}/?screen=${screen}`);
  await expect(page.locator('main#main')).toBeVisible();
}
const supplyRow = (page: Page) => page.locator('main#main');
const tabNames = (page: Page, name: string) => page.getByRole('tablist', { name }).getByRole('tab');

test('OV3-26: Supply shows four tabs in order and Do Not Contact is the fourth entry of the row', async ({
  page,
}) => {
  await openSupply(page, 'hub');
  await expect(tabNames(page, 'Supply sections')).toHaveText([
    'Sources',
    'Missions',
    'Route Kinds',
  ]);
  const row = (await page.getByRole('tablist', { name: 'Supply sections' }).boundingBox())!;
  const link = page.getByRole('link', { name: 'Do Not Contact', exact: true });
  await expect(link).toHaveCount(1);
  await expect(link).toHaveAttribute(
    'href',
    `/operator/supply/do-not-contact?workspace=${supplyTenant}`,
  );
  const box = (await link.boundingBox())!;
  // The fourth entry sits after the three tabs on the row's own line.
  expect(box.x).toBeGreaterThanOrEqual(row.x + row.width - 1);
  expect(box.y + box.height / 2).toBeGreaterThan(row.y);
  expect(box.y + box.height / 2).toBeLessThan(row.y + row.height);
});

test('OV3-26: Do Not Contact shows the same four entries with the page in view marked once', async ({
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

test('OV3-27: Helpers keeps Invite a Helper for an owner only, after the three tabs', async ({
  page,
}) => {
  await openHelpers(page, { role: 'owner' });
  await expect(tabNames(page, 'Network sections')).toHaveText([
    'Assigned Work',
    'Quality',
    'Rewards',
    'Invite a Helper',
  ]);
  await page.getByRole('tab', { name: 'Invite a Helper', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Send Helper Invitation' })).toBeVisible();
  await openHelpers(page, { role: 'operator' });
  await expect(page.getByRole('tab', { name: 'Invite a Helper' })).toHaveCount(0);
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
