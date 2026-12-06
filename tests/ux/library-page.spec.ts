import { expect, test, type Page } from '@playwright/test';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// The Library page (owner, 6 Dec 2026): the real LibraryClient with its real panels and stylesheets, and the page's own
// segment links, inside the customer frame on a small bundled page (no server, no sign-in; the API is answered by the
// test and every name is invented). It proves:
//   01  the four views are links, the current one says so, and each shows its own panel under the same panel id as before;
//   02  with several workspaces a native select chooses the workspace and keeps the view;
//   03  a failed read offers Try Again and no Reload button;
//   04  a Save as Template address opens the capture of that programme (the capture read is the one that always existed);
//   05  no view scrolls sideways at 390 or 1440, and the length of each view is recorded against the layout budget.
const fixturePath = '/__library-fixture';
const workspaceId = '11111111-1111-4111-8111-111111111111';
const otherWorkspaceId = '22222222-2222-4222-8222-222222222222';
const programmeId = '33333333-3333-4333-8333-333333333333';
const issuer = 'https://ep-ui-fixture.neonauth.c-5.eu-central-1.aws.neon.tech/corridra/auth';
const later = () => new Date(Date.now() + 600_000).toISOString();
let html = '';

test.beforeAll(async () => {
  const from = (file: string) => JSON.stringify(resolve('apps/web', file));
  const bundle = await build({
    stdin: {
      contents: `import { createRoot } from 'react-dom/client';
        import { WorkspaceShell } from ${from('components/workspace-shell.tsx')};
        import { SegmentLinks } from ${from('components/ux/sub-tabs.tsx')};
        import { LibraryClient } from ${from('app/account/delegation-hub/library/library-client.tsx')};
        import { libraryHref, libraryViews, parseLibraryView } from ${from('app/account/delegation-hub/library/library-views.ts')};
        import { v18LibraryWords as words } from ${from('lib/ux/account-v18-words.ts')};
        import ${from('app/account/delegation-hub/delegation-hub.css')};
        import ${from('app/account/delegation-hub/organising-list.css')};
        import ${from('app/account/delegation-hub/library/library.css')};
        const q = new URLSearchParams(location.search);
        const view = parseLibraryView(q.get('view') ?? undefined);
        const workspaceId = q.get('workspace') ?? ${JSON.stringify(workspaceId)};
        const workspaces = [{ id: ${JSON.stringify(workspaceId)}, name: 'First Co' }, { id: ${JSON.stringify(otherWorkspaceId)}, name: 'Second Co' }]
          .slice(0, q.get('one') === '1' ? 1 : 2);
        createRoot(document.getElementById('app')).render(
          <WorkspaceShell title="Library" customer>
            <div className="deleg18">
              <div className="deleg18-seg">
                <SegmentLinks label={words.viewsLabel} segments={libraryViews.map((id) => ({
                  id, label: words.views[id], href: libraryHref(id, workspaceId), current: id === view }))} />
              </div>
              <LibraryClient subject="synthetic-alice" issuer=${JSON.stringify(issuer)} workspaces={workspaces}
                workspaceId={workspaceId} view={view} capture={q.get('capture') ?? undefined} buyingTrip={false}
                programmes={[{ id: ${JSON.stringify(programmeId)}, name: 'Synthetic spring trip' }]} />
            </div>
          </WorkspaceShell>);`,
      loader: 'tsx',
      resolveDir: resolve('apps/web'),
    },
    nodePaths: [resolve('apps/web/node_modules')],
    bundle: true,
    external: ['/flags/*'],
    outdir: 'out',
    loader: { '.css': 'css' },
    write: false,
    format: 'esm',
    platform: 'browser',
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
    plugins: [
      {
        name: 'next-fixture',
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
                : 'const router={replace:(p)=>location.assign(p),refresh:()=>{},push:(p)=>location.assign(p)};export function useRouter(){return router}',
          }));
        },
      },
    ],
  });
  const js = bundle.outputFiles.find((file) => file.path.endsWith('.js'))!.text;
  const bundled = bundle.outputFiles.find((file) => file.path.endsWith('.css'))?.text ?? '';
  const css = [
    readFileSync(resolve('apps/web/app/globals.css'), 'utf8'),
    readFileSync(resolve('apps/web/components/ux/shells.css'), 'utf8'),
    bundled,
  ].join('\n');
  html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Library fixture</title><style>${css}</style></head><body><div id="app"></div><script type="module">${js.replace(/<\/script>/g, '<\\/script>')}</script></body></html>`;
});

type Seen = { method: string; url: string }[];
async function open(page: Page, width: number, query = '', options: { fail?: boolean } = {}) {
  const seen: Seen = [];
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
  await page.route('**/api/customer-programme-*', (route) => {
    const request = route.request();
    seen.push({ method: request.method(), url: request.url() });
    if (options.fail) return route.fulfill({ status: 500, json: { error: 'down' } });
    return route.fulfill({
      json: {
        workspaceId,
        expiresAt: later(),
        templates: [],
        series: [],
        nextAfter: null,
        programme: null,
      },
    });
  });
  await page.route('**' + fixturePath + '*', (route) =>
    route.fulfill({ contentType: 'text/html', body: html }),
  );
  await page.goto(fixturePath + query);
  await expect(page.getByRole('main')).toBeVisible();
  return seen;
}

const names = ['Templates', 'Fee Schedules', 'Series', 'Exports'] as const;
test('01: the four views are links, the current one says so, and each draws its own panel', async ({
  page,
}) => {
  await open(page, 1440, '?view=fee-schedules');
  const nav = page.getByRole('navigation', { name: 'Library views' });
  await expect(nav.getByRole('link')).toHaveText([...names]);
  await expect(nav.locator('[aria-current="page"]')).toHaveText('Fee Schedules');
  await expect(page.locator('#pricing-panel-pricing')).toBeVisible();
  await expect(page.locator('#pricing-panel-series')).toHaveCount(0);
  await expect(page.getByRole('tablist')).toHaveCount(0);
  for (const [view, id] of [
    ['series', 'pricing-panel-series'],
    ['exports', 'pricing-panel-exports'],
  ] as const) {
    await page.goto(fixturePath + '?view=' + view);
    await expect(page.locator('#' + id)).toBeVisible();
  }
  await page.goto(fixturePath + '?view=templates');
  await expect(page.getByRole('region', { name: /templates/i })).toBeVisible();
});

test('02: with several workspaces a native select chooses the workspace and keeps the view', async ({
  page,
}) => {
  await open(page, 1440, '?view=series');
  const select = page.getByLabel('Workspace');
  await expect(select).toBeVisible();
  expect(await select.evaluate((node) => node.tagName)).toBe('SELECT');
  await select.selectOption(otherWorkspaceId);
  await page.waitForURL(/workspace=2222/);
  expect(new URL(page.url()).searchParams.get('view')).toBe('series');
  await page.goto(fixturePath + '?one=1');
  await expect(page.getByLabel('Workspace')).toHaveCount(0);
});

test('03: a failed read offers Try Again and no Reload button', async ({ page }) => {
  for (const view of ['templates', 'fee-schedules', 'series']) {
    await open(page, 390, '?view=' + view, { fail: true });
    await expect(page.getByRole('button', { name: 'Try Again' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^(Reload|Refresh)/ })).toHaveCount(0);
    await page.unrouteAll();
  }
});

test('04: a Save as Template address captures that programme through the capture read', async ({
  page,
}) => {
  const seen = await open(page, 1440, `?view=templates&capture=${programmeId}`);
  await expect.poll(() => seen.some((call) => call.url.includes('view=capture'))).toBe(true);
  expect(seen.some((call) => call.url.includes(`programmeId=${programmeId}`))).toBe(true);
  expect(seen.every((call) => call.method === 'GET')).toBe(true);
});

for (const [width, height] of [
  [1440, 900],
  [390, 844],
] as const)
  for (const view of ['templates', 'fee-schedules', 'series', 'exports'])
    test(`05, ${width} px, ${view}: nothing scrolls sideways, and the length is recorded`, async ({
      page,
    }) => {
      await open(page, width, '?view=' + view);
      await expect(page.getByRole('navigation', { name: 'Library views' })).toBeVisible();
      await page.waitForLoadState('networkidle');
      const sizes = await page.evaluate(() => ({
        wide: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        tall: document.documentElement.scrollHeight,
      }));
      expect(sizes.wide).toBeLessThanOrEqual(0);
      test.info().annotations.push({
        type: 'screens',
        description: `${view} ${width}x${height}: ${(sizes.tall / height).toFixed(2)} screens (${sizes.tall}px)`,
      });
      console.log(`LIBRARY-LENGTH ${view} ${width}x${height} ${(sizes.tall / height).toFixed(2)}`);
    });
