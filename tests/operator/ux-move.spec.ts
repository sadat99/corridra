import { test, expect, type Page } from '@playwright/test';
import { build } from 'esbuild';
import { createServer, type Server } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';

// Your Move (Lane 4 of the UX update), mounted the way the other operator specs mount their screens:
// the real component, the real provider and the real stylesheets in a small page. The page route
// itself reads the database and the sign-in provider, so what is proved here is what a person sees:
// the cards, the empty state, the words in each language, the device-only read mark and the layout
// on a phone. Every name, date and company is invented.
let server: Server, origin: string;
let bundle = '';
let componentCss = '';
const css = readFileSync(resolve('apps/web/app/globals.css'), 'utf8');

const owner = { id: '11111111-1111-4111-8111-111111111111', name: 'Atelier Rahman', role: 'owner' };
const member = { id: '22222222-2222-4222-8222-222222222222', name: 'Dhaka Knits', role: 'member' };
const request = (id: string, status: string, replies: string[] = []) => ({
  id,
  workspaceId: owner.id,
  createdAt: '2026-10-02T00:00:00Z',
  progress: {
    status,
    receivedAt: '2026-10-02T09:00:00Z',
    replies: replies.map((createdAt) => ({ createdAt })),
  },
});
const draft = (n: number) => ({
  id: `d${n}`,
  workspaceId: owner.id,
  title: `Fabric cutting machine ${n}`,
  updatedAt: `2026-10-0${n}T00:00:00Z`,
});
const cases = {
  full: {
    workspaces: [owner, member],
    drafts: [draft(1)],
    quotes: [
      { id: 'q2', workspaceId: member.id, title: 'Interpreter in Guangzhou', contextLabel: 'M' },
    ],
    companyLinks: [{ workspaceId: owner.id, organisationName: 'Atelier Rahman Ltd' }],
    requests: [request('r1', 'OUTREACH', ['2026-10-09T10:00:00Z'])],
  },
  quiet: {
    workspaces: [owner],
    drafts: [],
    quotes: [],
    companyLinks: [],
    requests: [request('r9', 'FOLLOW_UP')],
  },
  many: {
    workspaces: [owner],
    drafts: [1, 2, 3, 4, 5, 6, 7].map(draft),
    quotes: [],
    companyLinks: [],
    requests: [],
  },
  nothing: { workspaces: [], drafts: [], quotes: [], companyLinks: [], requests: [] },
  // One row for each holder under "Waiting on others": the team (the request), a workspace owner (the
  // member's quote) and a third party (the Move held by the supplier or buyer).
  lanes: {
    workspaces: [owner, member],
    drafts: [],
    quotes: [
      { id: 'q2', workspaceId: member.id, title: 'Interpreter in Guangzhou', contextLabel: 'M' },
    ],
    companyLinks: [],
    requests: [request('r1', 'MEETINGS')],
    moves: [
      {
        requestId: 'r1',
        moves: [{ id: 'm3', verb: 'Send', object: 'the quotation', holder: 'third', dueOn: null }],
      },
    ],
  },
  moves: {
    workspaces: [owner],
    drafts: [],
    quotes: [],
    companyLinks: [],
    requests: [request('r1', 'MEETINGS')],
    moves: [
      {
        requestId: 'r1',
        moves: [
          {
            id: 'm1',
            verb: 'Add',
            object: 'your import licence number',
            holder: 'customer',
            dueOn: '2026-11-05',
          },
          { id: 'm2', verb: 'Confirm', object: 'the visit dates', holder: 'team', dueOn: null },
          { id: 'm3', verb: 'Send', object: 'the quotation', holder: 'third', dueOn: null },
        ],
      },
    ],
  },
} as const;
type Case = keyof typeof cases;

test.beforeAll(async () => {
  const result = await build({
    stdin: {
      contents: `import{createRoot}from'react-dom/client';
      import{LanguageProvider}from ${JSON.stringify(resolve('apps/web/components/language-provider.tsx'))};
      import{WorkspaceShell}from ${JSON.stringify(resolve('apps/web/components/workspace-shell.tsx'))};
      import{CustomerNav}from ${JSON.stringify(resolve('apps/web/components/customer-nav.tsx'))};
      import{MoveView}from ${JSON.stringify(resolve('apps/web/app/account/move/move-view.tsx'))};
      import{buildMoveModel}from ${JSON.stringify(resolve('apps/web/lib/move-cards.ts'))};
      const q=new URLSearchParams(location.search);
      const input=JSON.parse(q.get('input'));
      const offered=(q.get('offered')||'en').split(',').map(code=>({code,draft:code!=='en'}));
      const skipped=Number(q.get('skipped')||0);
      const partial=q.get('partial')==='1';
      const journeys=JSON.parse(q.get('journeys')||'[]');
      createRoot(document.getElementById('fixture')).render(
        <LanguageProvider offered={offered}>
          <WorkspaceShell eyebrow="YOUR MOVE" title="Good morning, Asha" quietTitle
            nav={<CustomerNav current="move" plainNames move companies/>}>
            <MoveView model={buildMoveModel(input)} startHref="/plan" skippedWorkspaces={skipped} partial={partial} journeys={journeys}/>
          </WorkspaceShell>
        </LanguageProvider>);`,
      loader: 'tsx',
      resolveDir: resolve('apps/web'),
    },
    nodePaths: [resolve('apps/web/node_modules')],
    bundle: true,
    external: ['/flags/*'],
    write: false,
    outdir: 'out',
    loader: { '.css': 'css' },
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
                : 'const router={replace:()=>{},refresh:()=>{}};export function useRouter(){return router}export function usePathname(){return "/account"}',
          }));
        },
      },
    ],
  });
  bundle = result.outputFiles.find((file) => file.path.endsWith('.js'))!.text;
  componentCss = result.outputFiles.find((file) => file.path.endsWith('.css'))?.text ?? '';
  server = createServer((req, res) => {
    const path = new URL(req.url!, 'http://fixture.invalid').pathname;
    if (path === '/fixture.js') {
      res.setHeader('content-type', 'text/javascript');
      res.end(bundle);
      return;
    }
    if (path === '/app.css') {
      res.setHeader('content-type', 'text/css');
      res.end(`${css}\n${componentCss}`);
      return;
    }
    res.setHeader('content-type', 'text/html');
    res.end(
      '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Your Move fixture</title><link rel="stylesheet" href="/app.css"></head><body><div id="fixture"></div><script type="module" src="/fixture.js"></script></body></html>',
    );
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Fixture address missing');
  origin = `http://127.0.0.1:${address.port}`;
});
test.afterAll(async () => {
  await new Promise<void>((done) => server.close(() => done()));
});

const open = (page: Page, name: Case, extra = '') =>
  page.goto(`${origin}/?input=${encodeURIComponent(JSON.stringify(cases[name]))}${extra}`);

test('the cards show what is waiting for the person and who holds the rest', async ({ page }) => {
  await open(page, 'full');
  await expect(page.getByRole('heading', { name: 'Waiting for you', exact: true })).toBeVisible();
  await expect(page.getByText('Send your request')).toBeVisible();
  // TC1: the unread reply is the Today card and one row opens beside it; the company link waits behind Show More,
  // still reachable.
  await expect(page.getByTestId('today-card')).toHaveCount(1);
  await expect(page.getByText('Add Evidence for your company link')).toBeHidden();
  await page.getByText('Show 1 more').click();
  await expect(page.getByText('Add Evidence for your company link')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Finish and Send' })).toHaveAttribute(
    'href',
    `/account/drafts/${owner.id}`,
  );
  await expect(page.getByRole('heading', { name: 'Waiting on others' })).toBeVisible();
  // Each holder's rows sit behind a closed disclosure; open them to read and reach every row.
  await expect(
    page.getByText('The Corridra team is looking for suppliers or buyers.'),
  ).toBeHidden();
  for (const summary of await page.locator('.move-lane-more > summary').all())
    await summary.click();
  await expect(
    page.getByText('The Corridra team is looking for suppliers or buyers.'),
  ).toBeVisible();
  // A member's quote is never offered as an action.
  await expect(page.getByText('A quote is waiting for a workspace owner or admin')).toBeVisible();
  // The action link is exactly "Accept or Decline"; a waiting row's own sentence may contain the words.
  await expect(page.getByRole('link', { name: 'Accept or Decline', exact: true })).toHaveCount(0);
  // The navigation names the five places.
  const tabs = page.getByRole('navigation', { name: 'Customer navigation' });
  await expect(tabs.getByRole('link')).toHaveText([
    'Home',
    'Requests',
    'Companies',
    'Reports',
    'Account',
  ]);
  await expect(tabs.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
});

test('shows a Move the team set as a card with its real date, and folds the others under waiting', async ({
  page,
}) => {
  await open(page, 'moves');
  // TC1: the Move the person holds is the Today card: same words, same date, same address, one filled action.
  const card = page.getByTestId('today-card');
  await expect(card).toBeVisible();
  await expect(card.getByRole('heading', { name: 'Today' })).toBeVisible();
  await expect(card).toContainText('Add your import licence number');
  await expect(card).toContainText('Corridra team');
  await expect(card.locator('time')).toHaveText('5 November 2026');
  await expect(card.getByRole('link', { name: 'Open the Request' })).toHaveAttribute(
    'href',
    '/account/requests/r1',
  );
  await expect(card.locator('.today-action')).toHaveCount(1);
  const waiting = page.getByRole('heading', { name: 'Waiting on others' }).locator('..');
  await expect(waiting.getByText('Confirm the visit dates')).toBeHidden();
  for (const summary of await waiting.locator('.move-lane-more > summary').all())
    await summary.click();
  await expect(waiting.getByText('Confirm the visit dates')).toBeVisible();
  await expect(
    waiting.locator('.ux-row-value', { hasText: 'Corridra team' }).first(),
  ).toBeVisible();
  await expect(waiting.getByText('Send the quotation')).toBeVisible();
  // The word is also the lane head now, so the row's own "Held by" value is what this checks.
  await expect(waiting.locator('.ux-row-value', { hasText: 'Supplier or Buyer' })).toBeVisible();
  // The team's words are theirs: shown as written, marked as English in any language.
  await expect(card.locator('.today-move')).toHaveAttribute('lang', 'en');
});

test('a new reply is kept on this device only, and can be marked read and forgotten', async ({
  page,
}) => {
  await open(page, 'full');
  await expect(page.getByText('Read the new reply from the Corridra team')).toBeVisible();
  await page.getByRole('button', { name: 'Mark As Read' }).click();
  await expect(page.getByText('Read the new reply from the Corridra team')).toHaveCount(0);
  expect(await page.evaluate(() => window.localStorage.getItem('corridra.move.seen'))).toContain(
    '2026-10-09T10:00:00Z',
  );
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Waiting for you', exact: true })).toBeVisible();
  await expect(page.getByText('Read the new reply from the Corridra team')).toHaveCount(0);
  // Forgetting moved to Account, This device (tests/operator/this-device.spec.ts); Home has no such button.
  await expect(page.getByRole('button', { name: /Forget/i })).toHaveCount(0);
  await page.evaluate(() => window.localStorage.setItem('corridra.move.seen', '{}'));
  await page.reload();
  await expect(page.getByText('Read the new reply from the Corridra team')).toBeVisible();
});

test('Home has no shortcut tiles and no Forget button, empty or with work', async ({ page }) => {
  for (const name of ['nothing', 'full'] as const) {
    await open(page, name);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Shortcuts' })).toHaveCount(0);
    await expect(page.locator('.move-tile, .move-shortcuts, .move-foot')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Check a Request Receipt' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Open a Shared Mission' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'See All Requests' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Forget/i })).toHaveCount(0);
  }
});

const journeyCard = (journey: 'source' | 'sell', id: string) => ({
  journey,
  id,
  workspaceId: owner.id,
  count: '1',
  title: journey === 'sell' ? 'Knitwear buyers in Spain' : 'Spinning frames from China',
  kind: 'request',
  status: 'OUTREACH',
  statusWords: 'Finding companies',
  dateWords: '2 Oct 2026',
  at: '2026-10-02T00:00:00Z',
  href: `/account/rooms/${id}`,
});
// Owner-approved work rooms (5 Nov 2026): Home opens the journey last chosen in this browser, All is remembered
// too, and a single-journey Home has no switch at all.
test('opens the journey last chosen in this browser, and remembers All', async ({ page }) => {
  const two = `&journeys=${encodeURIComponent(JSON.stringify([journeyCard('source', 'r-src'), journeyCard('sell', 'r-sell')]))}`;
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('corridra.home.journey', 'sell');
      sessionStorage.setItem('seeded', '1');
    }
  });
  await open(page, 'full', two);
  const nav = page.getByRole('navigation', { name: 'Show work for' });
  await expect(nav.getByRole('link', { name: /^Selling/ })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('Knitwear buyers in Spain')).toBeVisible();
  await expect(page.getByText('Spinning frames from China')).toHaveCount(0);
  // All is a plain link to /account/move; choosing it is remembered before the page changes.
  await nav.getByRole('link', { name: /^All/ }).click();
  await page.waitForURL(/\/account\/move$/);
  expect(await page.evaluate(() => localStorage.getItem('corridra.home.journey'))).toBe('all');
  await open(page, 'full', two);
  await expect(nav.getByRole('link', { name: /^All/ })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('Spinning frames from China')).toBeVisible();
});

test('a single-journey Home has no journey switch, whatever was remembered', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('corridra.home.journey', 'source'));
  await open(
    page,
    'full',
    `&journeys=${encodeURIComponent(JSON.stringify([journeyCard('sell', 'r-sell')]))}`,
  );
  await expect(page.getByText('Knitwear buyers in Spain')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Show work for' })).toHaveCount(0);
});

test('blocked storage does not break the page', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('blocked');
      },
    });
  });
  await open(page, 'full');
  await expect(page.getByText('Read the new reply from the Corridra team')).toBeVisible();
  await page.getByRole('button', { name: 'Mark As Read' }).click();
  await expect(page.getByText('Read the new reply from the Corridra team')).toHaveCount(0);
});

test('when nothing waits it says so, shows where the latest request stands and offers Start a Request', async ({
  page,
}) => {
  await open(page, 'quiet');
  await expect(page.getByText('Nothing is waiting for you right now.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your most recent request' })).toBeVisible();
  await expect(page.locator('[aria-current="step"]')).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Start a Request' })).toHaveAttribute(
    'href',
    '/plan',
  );
  await open(page, 'nothing');
  await expect(page.getByText('Nothing is waiting for you right now.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your most recent request' })).toHaveCount(0);
});

// Three show first since the role-aware Home (owner rule: one desktop screen); the rest are one control away.
test('shows the Today card and one row, and the rest behind one control', async ({ page }) => {
  await open(page, 'many');
  // Seven drafts: one is the Today card (one filled action), six stay rows, one of them open.
  await expect(page.getByTestId('today-card')).toHaveCount(1);
  await expect(page.locator('.today-action')).toHaveCount(1);
  await expect(page.locator('.mr-move')).toHaveCount(6);
  await expect(page.locator('.mr-move').filter({ visible: true })).toHaveCount(1);
  await expect(page.locator('.move-more')).toHaveJSProperty('open', false);
  await page.getByText('Show 5 more').click();
  await expect(page.locator('.mr-move').filter({ visible: true })).toHaveCount(6);
  await expect(page.locator('.move-more')).toHaveJSProperty('open', true);
});

test('says when only the first workspaces were read', async ({ page }) => {
  await open(page, 'many', '&skipped=3');
  await expect(page.getByText('Showing items from your first 8 workspaces.')).toBeVisible();
});

test('says when a list was too long to read in full, and says nothing otherwise', async ({
  page,
}) => {
  await open(page, 'nothing', '&partial=1');
  await expect(
    page.getByText(
      'Some of your lists were too long to read in full. Open your missions to see everything.',
    ),
  ).toBeVisible();
  await open(page, 'nothing');
  await expect(page.getByText('too long to read in full')).toHaveCount(0);
});

test('groups what others hold into lanes by holder, with the word and sentence on hover and focus', async ({
  page,
}) => {
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page, 'lanes');
    const lanes = page.locator('.move-lanes > .move-lane');
    await expect(lanes).toHaveCount(3);
    await expect(
      lanes.evaluateAll((els) => els.map((el) => el.getAttribute('data-holder'))),
    ).resolves.toEqual(['team', 'owner', 'third']);
    for (const lane of await lanes.all()) await expect(lane).toBeVisible();
    // Explain opens on keyboard focus inside a lane head, with the holder's sentence.
    const trigger = lanes.nth(0).locator('.mr-explain-trigger');
    await expect(trigger).toHaveAccessibleName('Corridra team');
    await trigger.focus();
    await expect(
      lanes.nth(0).getByRole('tooltip').getByText('The Corridra team needs to do the next thing.'),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      `${width}`,
    ).toBeLessThanOrEqual(width);
    expect((await new AxeBuilder({ page }).analyze()).violations, `axe lanes ${width}`).toEqual([]);
  }
});

test('the head row of Waiting for you (heading, count, key, link) is not clipped at 320 wide', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await open(page, 'full');
  const card = page.locator('.move-card', { has: page.locator('#move-you') });
  const box = (await card.boundingBox())!;
  for (const part of [
    card.locator('#move-you'),
    card.locator('.move-count').first(),
    card.locator('.move-head-key .mr-explain-trigger'),
    card.locator('.move-card-link').first(),
  ]) {
    await expect(part).toBeVisible();
    const b = (await part.boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(box.x - 0.5);
    expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
  }
});

test('mirrors the lanes right to left', async ({ page }) => {
  await open(page, 'lanes', '&offered=en,ar');
  await page.evaluate(() => window.localStorage.setItem('corridra.language', 'ar'));
  await page.reload();
  await page.setViewportSize({ width: 1440, height: 900 });
  const head = page.locator('.move-lane-head').first();
  await expect(head).toBeVisible();
  const [lane, trigger] = await Promise.all([
    page.locator('.move-lane').first().boundingBox(),
    head.locator('.mr-explain-trigger').boundingBox(),
  ]);
  // The head starts at the right edge of its lane in a right to left language.
  expect(lane!.x + lane!.width - (trigger!.x + trigger!.width)).toBeLessThan(trigger!.x - lane!.x);
  await page.setViewportSize({ width: 320, height: 900 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

for (const width of [320, 390, 768, 1440]) {
  test(`fits at ${width} wide: no sideways scroll, 44 pixel targets, no accessibility violation`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const name of ['full', 'quiet', 'many', 'lanes'] as const) {
      await open(page, name);
      await expect(
        page.getByRole('heading', { name: 'Waiting for you', exact: true }),
      ).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        `${name} at ${width}`,
      ).toBeLessThanOrEqual(width);
      const small = await page.evaluate(() =>
        Array.from(document.querySelectorAll('main :is(a[href], button, summary)'))
          .filter((el) => (el as HTMLElement).offsetParent !== null)
          .map((el) => ({ el, r: el.getBoundingClientRect() }))
          .filter(({ r }) => r.height < 43.5)
          .map(
            ({ el }) => `${el.tagName.toLowerCase()}:${(el.textContent || '').trim().slice(0, 30)}`,
          ),
      );
      expect(small, `${name} at ${width}`).toEqual([]);
      expect((await new AxeBuilder({ page }).analyze()).violations, `axe ${name} ${width}`).toEqual(
        [],
      );
      // Screenshots for the evidence folder are written only when asked for.
      if (process.env.UX_SHOTS_DIR)
        await page.screenshot({
          path: `${process.env.UX_SHOTS_DIR}/your-move-${name}-${width}.png`,
          fullPage: true,
        });
    }
  });
}

// KI-65: a tab that becomes, or stops being, the current one takes its colours at once. With a colour transition a
// contrast check that lands inside those 160 ms reads white on a half-faded fill (seen as 4.13 to 1 in a full run).
test('the current tab of the customer navigation changes colour at once, with no transition', async ({
  page,
}) => {
  await open(page, 'full');
  const running = await page.evaluate(() => {
    const tabs = Array.from(document.querySelectorAll<HTMLElement>('nav.guide-tabs a'));
    const current = tabs.find((tab) => tab.getAttribute('aria-current') === 'page')!;
    const other = tabs.find((tab) => tab !== current)!;
    // Reading a computed value makes the browser settle the style, so a transition starts from it.
    void getComputedStyle(other).color;
    current.removeAttribute('aria-current');
    other.setAttribute('aria-current', 'page');
    void getComputedStyle(other).color;
    return {
      tabs: tabs.length,
      becoming: other.getAnimations().length,
      leaving: current.getAnimations().length,
    };
  });
  expect(running.tabs).toBeGreaterThan(1);
  expect(running).toMatchObject({ becoming: 0, leaving: 0 });
});

test('speaks the chosen language, says which language the region is in and mirrors right to left', async ({
  page,
}) => {
  await open(page, 'full', '&offered=en,bn,ar');
  await page.evaluate(() => window.localStorage.setItem('corridra.language', 'bn'));
  await page.reload();
  const region = page.locator('.move-view');
  await expect(region).toHaveAttribute('lang', 'bn');
  await expect(page.getByRole('heading', { name: 'আপনার জন্য অপেক্ষায়' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'শেষ করে পাঠান' })).toBeVisible();
  await page.evaluate(() => window.localStorage.setItem('corridra.language', 'ar'));
  await page.reload();
  await expect(region).toHaveAttribute('lang', 'ar');
  await expect(region).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { name: 'بانتظارك' })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 900 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('a holder closed summary is reached with the keyboard and opens to its links', async ({
  page,
}) => {
  await open(page, 'full');
  const summary = page.locator('.move-lane-more > summary').first();
  await summary.focus();
  await expect(summary).toBeFocused();
  const outline = await summary.evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).not.toBe('none');
  const box = await summary.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  const link = page.locator('.move-lane-more').first().locator('a.ux-row-link').first();
  await expect(link).toBeHidden();
  await page.keyboard.press('Enter');
  await expect(page.locator('.move-lane-more').first()).toHaveAttribute('open', '');
  await expect(link).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(link).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(link).toBeHidden();
});
