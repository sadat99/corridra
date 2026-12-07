import { expect, test, type Page } from '@playwright/test';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// New Programme on a phone (owner, 7 Dec 2026): under 640 px the button is no longer hidden. It shows its words, is at least
// 44 px high and, below 640 px, as wide as the column; the page never scrolls sideways at 390, 375 or 320. At 1280 it keeps
// its own width beside the Library link. The real PageFrameLead and the real hub stylesheet, on a small bundled page (no
// server, no sign-in).
const fixturePath = '/__new-programme-fixture';
let html = '';

test.beforeAll(async () => {
  const from = (file: string) => JSON.stringify(resolve('apps/web', file));
  const bundle = await build({
    stdin: {
      contents: `import { createRoot } from 'react-dom/client';
        import { WorkspaceShell } from ${from('components/workspace-shell.tsx')};
        import { PageFrameLead } from ${from('components/ux/page-frame.tsx')};
        import ${from('app/account/delegation-hub/delegation-hub.css')};
        createRoot(document.getElementById('app')).render(
          <WorkspaceShell title="Delegations" customer>
            <div className="deleg18">
              <PageFrameLead
                helper="Programmes you organise."
                primary={<>
                  <a className="button button-secondary deleg18-library" href="/account/delegation-hub/library">Library</a>
                  <a className="button button-secondary deleg18-organise deleg18-organise--phone" href="/account/delegations/organise">New Programme</a>
                </>} />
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
  html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>New Programme fixture</title><style>${css}</style></head><body><div id="app"></div><script type="module">${js.replace(/<\/script>/g, '<\\/script>')}</script></body></html>`;
});

async function open(page: Page, width: number) {
  await page.setViewportSize({ width, height: width >= 1280 ? 900 : 844 });
  await page.route('**' + fixturePath + '*', (route) =>
    route.fulfill({ contentType: 'text/html', body: html }),
  );
  await page.goto(fixturePath);
  await expect(page.getByRole('main')).toBeVisible();
  return page.getByRole('link', { name: 'New Programme', exact: true });
}

test.describe('New Programme on a phone', () => {
  for (const width of [390, 375, 320]) {
    test(`is visible, named and at least 44 px high at ${width} px, with no sideways scroll`, async ({
      page,
    }) => {
      const button = await open(page, width);
      await expect(button).toBeVisible();
      await expect(button).toHaveText('New Programme');
      const box = (await button.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(await button.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe('8px');
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    });
  }

  test('is as wide as the column at 390 px', async ({ page }) => {
    const button = await open(page, 390);
    const column = (await page.locator('.ux-frame-primary').boundingBox())!;
    expect((await button.boundingBox())!.width).toBeGreaterThanOrEqual(column.width - 1);
  });

  test('stays hidden on a phone where the page does not draw the Organising tab list (switch at "false", Taking part)', async ({
    page,
  }) => {
    const button = await open(page, 390);
    await button.evaluate((el) => el.classList.remove('deleg18-organise--phone'));
    await expect(button).toBeHidden();
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(button).toBeVisible();
  });

  test('keeps its own width at 1280 px', async ({ page }) => {
    const button = await open(page, 1280);
    await expect(button).toBeVisible();
    // A button's own width (words and padding), not the column.
    expect((await button.boundingBox())!.width).toBeLessThan(240);
  });
});
