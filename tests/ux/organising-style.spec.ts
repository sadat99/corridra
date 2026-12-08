import { expect, test, type Page } from '@playwright/test';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { answerFixtureApis, fixturePath, widthsFixtureHtml } from './v18-widths-fixture';

// The Organising style set (owner, 7 Dec 2026, StyleRules): 16 px cards, 8 px buttons and fields, one scale of type and one
// set of pills, all scoped to `[data-surface='organising']`. Three real screens on component fixtures, with their real
// stylesheets and the marker the page puts on them: the Organising tab (the widths fixture), the Library page and the
// programme room. Nothing here is a baseline of looks: each case reads the computed style of a live element.
//   01  inside the marker: cards 16 px, buttons 44 px with 8 px corners and 15 px 600 type, fields 48 px with 8 px corners
//       and 16 px type, pills 28 px, tags 22 px, titles in the serif, the hub's two tabs the same shared pill look, filter chips centred;
//   02  outside the marker the neighbours keep 24 px cards and 20 px rows, and the sidebar New Request stays round;
//   03  the length of each screen is recorded at 390 x 844 and 1440 x 900 (ORGANISING-LENGTH lines), and none scrolls sideways.
const roomPath = '/__organising-style-room';
const workspaceId = '00000000-0000-4000-8000-000000000001';
const programmeId = '00000000-0000-4000-8000-000000000002';
const issuer = 'https://ep-ui-fixture.neonauth.c-5.eu-central-1.aws.neon.tech/corridra/auth';
const programme = {
  id: programmeId,
  workspaceId,
  name: 'Synthetic commercial delegation',
  reportingPurpose: 'Fictional participant needs and commercial objectives',
  createdAt: '2026-10-18T00:00:00Z',
  synthetic: true,
  version: 1,
};

let widthsHtml = '';
let roomHtml = '';

async function bundleHtml(entry: string): Promise<string> {
  const bundle = await build({
    stdin: { contents: entry, loader: 'tsx', resolveDir: resolve('apps/web') },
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
                : 'const router={replace:()=>{},refresh:()=>{},push:()=>{}};export function useRouter(){return router}',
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
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Organising style fixture</title><style>${css}</style></head><body><div id="app"></div><script type="module">${js.replace(/<\/script>/g, '<\\/script>')}</script></body></html>`;
}

test.beforeAll(async () => {
  widthsHtml = await widthsFixtureHtml();
  const from = (file: string) => JSON.stringify(resolve('apps/web', file));
  roomHtml = await bundleHtml(`import { createRoot } from 'react-dom/client';
    import { WorkspaceShell } from ${from('components/workspace-shell.tsx')};
    import { SegmentLinks } from ${from('components/ux/sub-tabs.tsx')};
    import { CustomerProgrammes } from ${from('app/account/delegations/customer-programmes.tsx')};
    import { ProgrammeRoomStyles } from ${from('app/account/delegations/programme-room-styles.tsx')};
    import { LibraryClient } from ${from('app/account/delegation-hub/library/library-client.tsx')};
    import { libraryHref, libraryViews, parseLibraryView } from ${from('app/account/delegation-hub/library/library-views.ts')};
    import { v18LibraryWords as words } from ${from('lib/ux/account-v18-words.ts')};
    import ${from('app/account/delegations/programme-frame.css')};
    import ${from('app/account/delegation-hub/delegation-hub.css')};
    import ${from('app/account/delegation-hub/organising-list.css')};
    import ${from('app/account/delegation-hub/library/library.css')};
    import ${from('app/account/delegation-hub/organising-style.css')};
    import ${from('components/ux/customer-rail.css')};
    import ${from('components/ux/customer-sidebar-v18.css')};
    const q = new URLSearchParams(location.search);
    const library = q.get('page') === 'library';
    const view = parseLibraryView(q.get('view') ?? undefined);
    createRoot(document.getElementById('app')).render(
      <WorkspaceShell title="Delegations" customer>
        {q.get('page') === 'side' ? (
          <>
            <div className="ux-leftnav-panel"><a className="ux-rail-new" data-account="v18" href="/account">New Request</a></div>
            <div data-surface="organising"><a className="button" href="/account">Open</a></div>
          </>
        ) : library ? (
          <div className="deleg18" data-surface="organising">
            <div className="deleg18-seg">
              <SegmentLinks label={words.viewsLabel} segments={libraryViews.map((id) => ({
                id, label: words.views[id], href: libraryHref(id, ${JSON.stringify(workspaceId)}), current: id === view }))} />
            </div>
            <LibraryClient subject="synthetic-alice" issuer=${JSON.stringify(issuer)}
              workspaces={[{ id: ${JSON.stringify(workspaceId)}, name: 'First Co' }]}
              workspaceId=${JSON.stringify(workspaceId)} view={view} buyingTrip={false}
              programmes={[{ id: ${JSON.stringify(programmeId)}, name: 'Synthetic spring trip' }]} />
          </div>
        ) : (
          <>
            <ProgrammeRoomStyles />
            <CustomerProgrammes subject="synthetic-alice" issuer=${JSON.stringify(issuer)}
              workspaceId=${JSON.stringify(workspaceId)} participantsEnabled coordinationEnabled termsEnabled
              economicsEnabled templatesEnabled pricingEnabled projectionsEnabled pagesEnabled serviceRequestsEnabled contextEnabled
              roomEnabled framed v18 roomV2 libraryEnabled />
          </>
        )}
      </WorkspaceShell>);`);
});

async function openHub(page: Page, size: { width: number; height: number }) {
  await page.setViewportSize(size);
  await answerFixtureApis(page, widthsHtml, {});
  await page.goto(`${fixturePath}?scene=organising`);
  await page.waitForFunction(
    () => (document.querySelector('main#main')?.textContent ?? '').trim().length > 20,
  );
  await expect(page.getByRole('region', { name: 'Checking' }).getByRole('listitem')).toHaveCount(1);
  // The hub page puts the marker on the tab wrapper; the component fixture stands in for that page.
  await page.evaluate(() =>
    document.querySelector('.deleg18')?.setAttribute('data-surface', 'organising'),
  );
}

async function openRoom(page: Page, size: { width: number; height: number }) {
  await page.setViewportSize(size);
  await page.route('**/api/customer-programme-*', (route) =>
    route.fulfill({ status: 503, json: { error: 'unavailable' } }),
  );
  await page.route('**/api/customer-programmes*', (route) =>
    route.fulfill({
      json: { workspaceId, programmes: [programme], nextAfter: null, synthetic: true },
    }),
  );
  await page.route('**' + roomPath + '*', (route) =>
    route.fulfill({ contentType: 'text/html', body: roomHtml }),
  );
  await page.goto(roomPath);
  await expect(page.getByRole('navigation', { name: /^Stages of / })).toBeVisible();
}

async function openLibrary(page: Page, size: { width: number; height: number }, view: string) {
  await page.setViewportSize(size);
  await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'x' } }));
  await page.route('**' + roomPath + '*', (route) =>
    route.fulfill({ contentType: 'text/html', body: roomHtml }),
  );
  await page.goto(`${roomPath}?page=library&view=${view}`);
  await expect(page.getByRole('navigation', { name: 'Library views' })).toBeVisible();
  await page.waitForLoadState('networkidle');
}

const sizes = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
] as const;

const lengthOf = (page: Page) =>
  page.evaluate(() => ({
    wide: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    tall: document.documentElement.scrollHeight,
  }));

function record(label: string, size: { width: number; height: number }, tall: number) {
  console.log(`ORGANISING-LENGTH ${label} ${size.width}x${size.height} ${tall}`);
}

for (const size of sizes) {
  test(`03, ${size.width} px: the Organising tab does not scroll sideways, and its length is recorded`, async ({
    page,
  }) => {
    await openHub(page, size);
    const measured = await lengthOf(page);
    expect(measured.wide).toBeLessThanOrEqual(0);
    record('hub-organising', size, measured.tall);
  });

  test(`03, ${size.width} px: each room stage does not scroll sideways, and its length is recorded`, async ({
    page,
  }) => {
    await openRoom(page, size);
    const names = ['Set up', 'Invite', 'Register', 'Plan the days', 'Run', 'Report'];
    for (const name of names) {
      await page
        .getByRole('navigation', { name: /^Stages of / })
        .getByRole('button', { name: new RegExp(`^${name},`) })
        .click();
      const measured = await lengthOf(page);
      expect(measured.wide).toBeLessThanOrEqual(0);
      record(`room-${name.replace(/ /g, '-')}`, size, measured.tall);
    }
  });

  for (const view of ['templates', 'fee-schedules', 'series', 'exports'])
    test(`03, ${size.width} px, Library ${view}: no sideways scroll, and the length is recorded`, async ({
      page,
    }) => {
      await openLibrary(page, size, view);
      const measured = await lengthOf(page);
      expect(measured.wide).toBeLessThanOrEqual(0);
      record(`library-${view}`, size, measured.tall);
    });
}

// The account frame as production draws it: the v18 class on the page and the calm type scale on the document.
async function asProduction(page: Page) {
  await page.evaluate(() => {
    document.documentElement.dataset.typeScale = 'v1';
    document.querySelector('main#main')?.classList.add('ux-account-v18');
  });
}

const style = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const css = getComputedStyle(el);
      const box = el.getBoundingClientRect();
      return {
        radius: css.borderTopLeftRadius,
        shadow: css.boxShadow,
        size: css.fontSize,
        weight: css.fontWeight,
        family: css.fontFamily,
        height: Math.round(box.height * 10) / 10,
        transform: css.transform,
      };
    });

test.describe('01: inside the marker', () => {
  test('the Organising tab: cards 16 px, buttons 44 px and 8 px, fields 48 px, both hub tabs the same', async ({
    page,
  }) => {
    await openHub(page, sizes[0]);
    await asProduction(page);
    expect(await style(page, '[data-surface] .deleg18-card')).toMatchObject({
      radius: '16px',
      shadow: 'none',
    });
    const button = await style(page, '[data-surface] a.deleg18-btn');
    expect(button).toMatchObject({ radius: '8px', size: '15px', weight: '600' });
    expect(button.height).toBeGreaterThanOrEqual(44);
    expect(await style(page, '[data-surface] .deleg18-name')).toMatchObject({
      size: '18px',
      weight: '600',
    });
    const field = await style(page, '[data-surface] .deleg18-filter select');
    expect(field).toMatchObject({ radius: '8px', size: '16px', height: 48 });
    // Both hub tabs look the same as on Taking part: the shared pill form, not an underline.
    const current = await style(page, '[data-surface] .deleg18-seg a[aria-current="page"]');
    const other = await style(page, '[data-surface] .deleg18-seg a:not([aria-current])');
    expect(current.radius).toBe(other.radius);
    expect(current.radius).not.toBe('0px');
  });

  test('a filter chip is 36 px and sits in the middle of its 44 px track', async ({ page }) => {
    await openHub(page, sizes[0]);
    await page.evaluate(() => {
      const holder = document.querySelector('[data-surface]')!;
      holder.insertAdjacentHTML(
        'beforeend',
        '<fieldset class="ux-segments"><legend>Filter</legend><div class="ux-segments-row">' +
          ['All', 'All 16', 'Delegations 1']
            .map(
              (word) =>
                `<label class="ux-segment"><input type="radio" name="f"><span>${word}</span></label>`,
            )
            .join('') +
          '</div></fieldset>',
      );
    });
    const found = await page.evaluate(() => {
      const track = document.querySelector('.ux-segments-row')!.getBoundingClientRect();
      return Array.from(document.querySelectorAll('.ux-segment')).map((chip) => {
        const box = chip.getBoundingClientRect();
        const words = chip.querySelector('span')!.getBoundingClientRect();
        return {
          chip: Math.round(box.height),
          track: Math.round(track.height),
          off: Math.abs(box.top + box.height / 2 - (track.top + track.height / 2)),
          wordsOff: Math.abs(words.top + words.height / 2 - (box.top + box.height / 2)),
        };
      });
    });
    for (const one of found) {
      expect(one.chip).toBe(36);
      expect(one.track).toBeGreaterThanOrEqual(44);
      expect(one.off).toBeLessThanOrEqual(1);
      expect(one.wordsOff).toBeLessThanOrEqual(1);
    }
  });

  test('the room: serif title, 16 px cards, 28 px pill, 22 px tag, buttons 44 px and 8 px', async ({
    page,
  }) => {
    await openRoom(page, sizes[0]);
    // The people read answers (empty), so the Invite stage draws its cards; the other reads fail as in the other tests.
    await page.route('**/api/customer-programme-participants*', (route) =>
      route.fulfill({
        json: {
          synthetic: true,
          workspaceId,
          programmeId: programme.id,
          invitations: [],
          registrations: [],
          nextInvitationAfter: null,
          nextRegistrationAfter: null,
          expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
        },
      }),
    );
    await page
      .getByRole('navigation', { name: /^Stages of / })
      .getByRole('button', { name: /^Invite,/ })
      .click();
    await expect(page.locator('[data-surface] .programme-card').first()).toBeVisible();
    await asProduction(page);
    const title = await style(page, '.ux-page-heading h1');
    expect(title).toMatchObject({ size: '36px', weight: '500' });
    expect(title.family).toBe((await style(page, '.room-head > h3')).family);
    expect(await style(page, '[data-surface] .programme-card')).toMatchObject({
      radius: '16px',
      shadow: 'none',
    });
    expect(await style(page, '[data-surface] > .room-next')).toMatchObject({
      radius: '16px',
      shadow: 'none',
    });
    const pill = await style(page, '.room-head .programme-notes > p');
    expect(pill).toMatchObject({ size: '13px', weight: '500', height: 28 });
    expect(parseFloat(pill.radius)).toBeGreaterThanOrEqual(14);
    const tag = await style(page, '.room-tag');
    expect(tag).toMatchObject({ size: '12px', weight: '600', height: 22 });
    expect(parseFloat(tag.radius)).toBeGreaterThanOrEqual(11);
    const button = await style(page, '[data-surface] a.button, [data-surface] button.button');
    expect(button).toMatchObject({ radius: '8px', size: '15px', weight: '600', shadow: 'none' });
    expect(button.height).toBeGreaterThanOrEqual(44);
  });

  test('the Library: its views use the same pill tab bar as the hub', async ({ page }) => {
    await openLibrary(page, sizes[0], 'templates');
    const current = await style(page, '[data-surface] .deleg18-seg a[aria-current="page"]');
    expect(current.radius).not.toBe('0px');
  });
});

test.describe('02: outside the marker', () => {
  const neighbours = [
    ['home', '.move18-need', '24px'],
    ['home', '.move18-row', '20px'],
    ['work', '.work18-row', '20px'],
    ['businesses', '.biz18-card', '24px'],
    ['more', '.more18-rows', '24px'],
    ['taking-part', '.deleg18-card', '24px'],
  ] as const;
  for (const [scene, selector, radius] of neighbours)
    test(`${scene} keeps ${radius} on ${selector}`, async ({ page }) => {
      await page.setViewportSize(sizes[0]);
      await answerFixtureApis(page, widthsHtml, {});
      await page.goto(`${fixturePath}?scene=${scene}`);
      await page.waitForFunction(
        () => (document.querySelector('main#main')?.textContent ?? '').trim().length > 20,
      );
      await asProduction(page);
      await expect(page.locator('[data-surface]')).toHaveCount(0);
      expect((await style(page, selector)).radius).toBe(radius);
    });

  test('the sidebar New Request stays round beside the marker, and the marker block is the only one that changes', async ({
    page,
  }) => {
    await page.setViewportSize(sizes[0]);
    await page.route('**' + roomPath + '*', (route) =>
      route.fulfill({ contentType: 'text/html', body: roomHtml }),
    );
    await page.goto(`${roomPath}?page=side`);
    await expect(page.getByRole('link', { name: 'New Request' })).toBeVisible();
    const sidebar = await style(page, '.ux-rail-new');
    expect(parseFloat(sidebar.radius)).toBeGreaterThanOrEqual(sidebar.height / 2);
    expect((await style(page, '[data-surface] .button')).radius).toBe('8px');
  });
});
