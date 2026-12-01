import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { build } from 'esbuild';
import { createServer, type Server } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

// Option D Lane 4, PR C: the plans, invoices and payments controls moved from Reports (and the mission Replies tab,
// which mounts the same delivery experience) to Money. The real workspace, team frame and stylesheets are bundled from
// the source and every read is answered here, so each role, switch and failure can be shown on one machine. The
// commands, payloads, approver rule and switch checks are the components' own; these tests prove they survived the move.
const tenant = '00000000-0000-4000-8000-0000000000a1';
const invoiceId = '00000000-0000-4000-8000-0000000000c3';
const missionId = '00000000-0000-4000-8000-000000000700';
const billingRequest = /\/api\/workspace\/customer-(billing|service-requests|simulated-payments)/;

const faces = [
  ['--font-newsreader', 'newsreader-latin-variable.woff2', '200 800'],
  ['--font-geist', 'geist-latin-variable.woff2', '100 900'],
  ['--font-geist-mono', 'geist-mono-latin-variable.woff2', '100 900'],
] as const;
const fontCss = faces
  .map(
    ([variable, file, weight]) =>
      `@font-face{font-family:'${file}';src:url(/fonts/${file}) format('woff2');font-weight:${weight};font-display:block}\n:root{${variable}:'${file}'}`,
  )
  .join('\n');

// Two bundles: a real deployment (NEXT_PUBLIC_CORRIDRA_REAL_USE_ENABLED, as ADR-062 needs for real invoices) and a
// sample one. `/operator/<word>` mounts the workspace at that section; `/experience` mounts the delivery experience
// alone, as Reports and the mission Replies tab do. ?role= and ?issuer=on are read on every load.
async function bundle(real: boolean) {
  const source = (path: string) => JSON.stringify(resolve(path));
  const result = await build({
    stdin: {
      contents: `import{createRoot}from'react-dom/client';
      import{LanguageProvider}from ${source('apps/web/components/language-provider.tsx')};
      import{TeamFrame}from ${source('apps/web/components/ux/team-frame.tsx')};
      import{WorkspaceShell}from ${source('apps/web/components/workspace-shell.tsx')};
      import{operatorHeader}from ${source('apps/web/components/ux/desk-frame.tsx')};
      import{OperatorFlags}from ${source('apps/web/app/operator/operator-flags.tsx')};
      import{Workspace}from ${source('apps/web/app/operator/workspace.tsx')};
      import{DeliveryExperience}from ${source('apps/web/app/operator/delivery-experience.tsx')};
      import{sectionForSlug}from ${source('apps/web/lib/operator-urls.ts')};
      import ${source('apps/web/app/operator/operator-overview.css')};
      const query = new URLSearchParams(location.search);
      const role = query.get('role') ?? 'owner';
      const issuer = query.get('issuer') === 'on';
      const desk = query.get('desk') === 'v41';
      const [, , word = ''] = location.pathname.split('/');
      const section = sectionForSlug(word) ?? undefined;
      // The same header operator-entry.tsx draws, so the page frame and its phone rules are the site's.
      const header = operatorHeader({ shellsV2: true, urls: true, teamDeskV41: desk, section, ownerPage: false });
      const body = location.pathname === '/experience'
        ? <main id="main" className="operator-page ux-workspace"><h1>Mission experience</h1>
            <DeliveryExperience role={role} tenant=${JSON.stringify(tenant)} programme="" mission=${JSON.stringify(missionId)}
              participants={[]} publications={[]} owners={[]}/></main>
        : <TeamFrame urls ownerPage={false} problemReports={false} deskV41={desk}>
            <WorkspaceShell eyebrow={header.eyebrow} title={header.title} lead={header.lead} className={header.className}>
              {header.segments}
              <OperatorFlags replyReview={false} invoiceIssuer={issuer} teamDeskV41={desk}>
                <Workspace tenants={[{id:${JSON.stringify(tenant)},name:'Synthetic request operations',role}]}
                  initialTenant=${JSON.stringify(tenant)} initialSection={section} shellsV2 ownerPage={false}/>
              </OperatorFlags>
            </WorkspaceShell>
          </TeamFrame>;
      createRoot(document.getElementById('fixture')).render(
        <LanguageProvider offered={[{code:'en',draft:false}]}><div className="site-shell">{body}</div></LanguageProvider>);`,
      loader: 'tsx',
      resolveDir: resolve('apps/web'),
    },
    nodePaths: [resolve('apps/web/node_modules')],
    bundle: true,
    external: ['/flags/*'],
    write: false,
    outdir: 'out',
    loader: { '.css': 'css', '.woff2': 'empty' },
    format: 'esm',
    platform: 'browser',
    jsx: 'automatic',
    define: {
      'process.env.NODE_ENV': '"production"',
      'process.env': real ? '{"NEXT_PUBLIC_CORRIDRA_REAL_USE_ENABLED":"true"}' : '{}',
    },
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
                : 'const router={replace:()=>{},push:()=>{},refresh:()=>{}};export function useRouter(){return router}export function usePathname(){return location.pathname}export function useSearchParams(){return new URLSearchParams(location.search)}',
          }));
        },
      },
    ],
  });
  return {
    js: result.outputFiles.find((file) => file.path.endsWith('.js'))!.text,
    css: result.outputFiles.find((file) => file.path.endsWith('.css'))?.text ?? '',
  };
}

const origins: Record<'real' | 'sample', string> = { real: '', sample: '' };
const servers: Server[] = [];
test.beforeAll(async () => {
  const globals = readFileSync(resolve('apps/web/app/globals.css'), 'utf8');
  for (const kind of ['real', 'sample'] as const) {
    const { js, css } = await bundle(kind === 'real');
    const server = createServer((req, res) => {
      const path = new URL(req.url!, 'http://fixture.invalid').pathname;
      if (path.startsWith('/fonts/')) {
        res.setHeader('content-type', 'font/woff2');
        res.end(readFileSync(resolve('apps/web/app/fonts', basename(path))));
      } else if (path === '/fixture.js') {
        res.setHeader('content-type', 'text/javascript');
        res.end(js);
      } else if (path === '/app.css') {
        res.setHeader('content-type', 'text/css');
        res.end(`${fontCss}\n${globals}\n${css}`);
      } else {
        res.setHeader('content-type', 'text/html');
        res.end(
          '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Money</title><link rel="stylesheet" href="/app.css"></head><body><div id="fixture"></div><script type="module" src="/fixture.js"></script></body></html>',
        );
      }
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Fixture address missing');
    origins[kind] = `http://127.0.0.1:${address.port}`;
    servers.push(server);
  }
});
test.afterAll(async () => {
  for (const one of servers) {
    one.closeAllConnections();
    await new Promise<void>((done) => one.close(() => done()));
  }
});

// The real-invoicing answers, the same shapes v3-real-invoicing-staff-ui.spec.ts uses.
const supplier = {
  version: 1,
  legalName: 'Corridra Pte Ltd',
  address: '101 Robinson Road, Singapore 180239',
  country: 'SG',
  uen: '202600000A (madeup)',
  gstRegistered: true,
  gstRegistrationNo: 'M9-0000000-0 (madeup)',
  taxLabel: 'GST',
  gstRateBps: 900,
  paymentTermsDays: 30,
  financeLabel: 'Sadat FPA (madeup)',
  approverNamed: false,
  madeupFields: ['uen', 'gst_registration_no', 'gst_registered'],
};
const proposal = (over: Record<string, unknown> = {}) => ({
  id: randomUUID(),
  kind: 'invoice',
  workspaceName: 'Acme Apparel',
  periodStart: '2026-10-24',
  periodEnd: '2026-11-24',
  dueDate: '2026-11-23',
  billToName: 'Acme Apparel Pte Ltd',
  billToAddress: '1 Raffles Place, Singapore 048616',
  invoiceNumber: null,
  amountMinor: null,
  reason: null,
  preparedByYou: false,
  preview: {
    currency: 'SGD',
    planTitle: 'Organiser monthly',
    feeMinor: '10000',
    taxMinor: '900',
    totalMinor: '10900',
  },
  ...over,
});
const invoice = (over: Record<string, unknown> = {}) => ({
  id: invoiceId,
  number: 'INV-2026-000001',
  title: 'Tax Invoice',
  workspaceName: 'Acme Apparel',
  planTitle: 'Organiser monthly',
  periodStart: '2026-10-24',
  periodEnd: '2026-11-24',
  issueDate: '2026-10-24',
  dueDate: '2026-11-23',
  currency: 'SGD',
  totalMinor: '10900',
  paidMinor: '0',
  creditedMinor: '0',
  outstandingMinor: '10900',
  status: 'unpaid',
  overdue: false,
  position: 0,
  madeupFields: ['uen'],
  payments: [],
  credits: [],
  ...over,
});
const totals = (currency: string, reported: string, confirmed: string) => ({
  currency,
  proposal_minor: '0',
  commitment_minor: '0',
  contract_minor: '0',
  invoice_minor: '0',
  reported_cash_minor: reported,
  confirmed_cash_minor: confirmed,
  repeat_cash_minor: '0',
});

type Billing = {
  proposals?: unknown[];
  rows?: unknown[];
  second?: boolean;
  /** Answers a command; the default records it. */
  command?: (body: Record<string, unknown>, count: number) => { status?: number; json?: unknown };
  /** The probe of the group (the paid-service request list) is refused for the authenticator check. */
  lapsed?: boolean;
};
type Seen = { method: string; url: URL; body: Record<string, unknown> | null };

async function open(
  page: Page,
  path: string,
  options: {
    role?: string;
    issuer?: boolean;
    kind?: 'real' | 'sample';
    width?: number;
    desk?: boolean;
  } & Billing = {},
) {
  const { role = 'owner', issuer = false, kind = 'real', width = 1440, desk = false } = options;
  const seen: Seen[] = [];
  let state = { rows: options.rows ?? [invoice()] };
  await page.setViewportSize({ width, height: 900 });
  page.on('pageerror', (error) => {
    throw error;
  });
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/'))
      seen.push({
        method: request.method(),
        url,
        body:
          request.method() === 'POST' ? (request.postDataJSON() as Record<string, unknown>) : null,
      });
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
        purpose: kind === 'real' ? 'commercial_qualification' : 'synthetic_validation',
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
  await page.route('**/api/workspace/opportunities?*', (route) =>
    route.fulfill({
      json: {
        role,
        freshMfa: true,
        enabled: true,
        opportunities: [],
        total: 0,
        records: [],
        recordsTruncated: false,
        recordCounts: [],
        confirmations: [],
        owners: [],
        meetings: [],
        origins: [],
        missions: [],
        sources: [],
        evidence: [],
        history: [],
        metrics: {},
        activity: {},
        // Reported receipts and confirmed cash are two server values per currency; nothing is added up.
        totals: [totals('BDT', '250000', '100000'), totals('USD', '4500', '3000')],
        overdue: [],
        meetingFollowups: [],
      },
    }),
  );
  await page.route('**/api/workspace/delivery?*', (route) =>
    route.fulfill({
      json: {
        organisations: [],
        contexts: [],
        agenda: [],
        requirements: [],
        targets: [],
        targetOutreach: null,
        quotations: [],
        links: [],
        rfqs: [],
        disclosures: [],
        responses: [],
      },
    }),
  );
  await page.route('**/api/workspace/meetings?*', (route) =>
    route.fulfill({ json: { meetings: [], next: null } }),
  );
  await page.route('**/api/workspace/customer-service-requests?*', (route) =>
    options.lapsed
      ? route.fulfill({ status: 401, json: { code: 'STEP_UP_REQUIRED' } })
      : route.fulfill({ json: { requests: [], nextAfter: null, synthetic: kind === 'sample' } }),
  );
  await page.route('**/api/workspace/customer-simulated-payments?*', (route) =>
    route.fulfill({
      json: {
        attempts: [],
        provider: { name: 'Corridra Pay (madeup)', madeup: true, refundWindowDays: 14 },
      },
    }),
  );
  let commands = 0;
  await page.route('**/api/workspace/customer-billing?*', (route) => {
    const url = new URL(route.request().url());
    const scope = url.searchParams.get('scope');
    if (route.request().method() === 'POST') {
      const reply = options.command?.(route.request().postDataJSON(), ++commands) ?? {
        json: { state: 'waiting_for_approval' },
      };
      return route.fulfill({ status: reply.status ?? 200, json: reply.json ?? {} });
    }
    if (url.searchParams.get('invoicing') === 'real') {
      if (scope === 'pending')
        return route.fulfill({
          json: {
            periods: [],
            proposals: options.proposals ?? [],
            secondApproverRequired: options.second ?? true,
            supplier,
            synthetic: false,
          },
        });
      if (scope === 'invoices')
        return route.fulfill({ json: { invoices: state.rows, nextAfter: null, synthetic: false } });
      if (scope === 'invoice')
        return route.fulfill({
          json: {
            invoice: state.rows[0],
            actions: ['payment', 'credit', 'reverse'],
            synthetic: false,
          },
        });
    }
    // The sample invoice module answers "switched off" in a real deployment, as the route does.
    if (scope === 'pending' || scope === 'invoices')
      return kind === 'real'
        ? route.fulfill({ status: 503, json: { error: 'Sample invoicing is off' } })
        : route.fulfill({ json: { periods: [], invoices: [], nextAfter: null, synthetic: true } });
    if (scope === 'plans')
      return route.fulfill({
        json: { plans: [], entitlementKeys: [], synthetic: kind === 'sample' },
      });
    return route.fulfill({
      json: { subscriptions: [], nextAfter: null, synthetic: kind === 'sample' },
    });
  });
  await page.route('**/api/operator-auth/two-factor/verify-totp', (route) =>
    route.fulfill({ json: { token: 'fixture-session', user: { id: 'fixture-user' } } }),
  );
  const query = `role=${role}${issuer ? '&issuer=on' : ''}${desk ? '&desk=v41' : ''}`;
  const [address, hash = ''] = path.split('#');
  await page.goto(
    `${origins[kind]}${address}${address!.includes('?') ? '&' : '?'}${query}${hash ? '#' + hash : ''}`,
  );
  if (path !== '/experience') await expect(page.getByText('Loading workspace…')).toHaveCount(0);
  return {
    seen,
    setRows: (rows: unknown[]) => {
      state = { rows };
    },
  };
}
// Leaves the page before the next load, so a late read of the page before is never counted for the next one.
async function reset(page: Page) {
  page.removeAllListeners();
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.goto('about:blank');
}
const money = (page: Page) => page.locator('#workspace-commercial');
const hub = (page: Page) => page.getByRole('region', { name: 'Plans, Invoices and Payments' });
// The hub sits in one closed fold on Money (page budget); its summary line is the heading.
const fold = (page: Page) => money(page).locator('details.money-billing-fold');
const foldSummary = (page: Page) =>
  money(page).locator('summary', { hasText: 'Plans, Invoices and Payments' });
async function openHub(page: Page) {
  await foldSummary(page).click();
  await expect(fold(page)).toHaveAttribute('open', '');
}
const billingReads = (seen: Seen[]) => seen.filter((s) => billingRequest.test(s.url.pathname));
const posts = (seen: Seen[]) => seen.filter((s) => s.method === 'POST');
const blockIds = [
  'billing-services',
  'billing-plans',
  'billing-sample-invoices',
  'billing-invoices',
  'billing-payments',
];

test('owner and admin find Plans, Invoices and Payments on Money, with the five blocks in their order', async ({
  page,
}) => {
  for (const role of ['owner', 'admin']) {
    const { seen } = await open(page, '/operator/commercial', { role });
    await expect(
      money(page).getByRole('heading', { name: 'Commercial progress', level: 2 }),
    ).toHaveCount(1);
    // Closed by default, with its heading on the summary line; the blocks stay mounted inside and still read.
    await expect(fold(page), role).toHaveCount(1);
    await expect(fold(page), role).not.toHaveAttribute('open');
    await expect(
      foldSummary(page).getByRole('heading', { name: 'Plans, Invoices and Payments', level: 3 }),
    ).toBeVisible();
    for (const id of blockIds) await expect(fold(page).locator('#' + id), role).toHaveCount(1);
    await openHub(page);
    await expect(
      money(page).getByRole('region', { name: 'Plans, Invoices and Payments' }),
    ).toBeVisible();
    expect(
      await hub(page)
        .locator(':scope > div[id], :scope > div > div[id]')
        .evaluateAll((divs) => divs.map((div) => div.id)),
    ).toEqual(blockIds);
    await expect(hub(page).getByRole('heading', { name: 'Customer invoices' })).toBeVisible();
    await expect
      .poll(() => billingReads(seen).some((s) => s.url.searchParams.get('invoicing') === 'real'))
      .toBe(true);
    await reset(page);
  }
});

// Money jump chips (operator v3, OV3-28, owner pick of 30 Nov 2026): owner and admin get a chip that opens the closed
// billing fold and lands on its summary; every other role does not. Team desk v4.1 (live) draws only that one chip; the
// older layout (v4.1 off) draws it last among the four record chips.
const chips = (page: Page, desk = false) =>
  money(page).getByRole('navigation', { name: desk ? 'Billing' : 'Commercial record sections' });
const billingChip = (page: Page, desk: boolean) =>
  chips(page, desk).getByRole('button', { name: 'Plans, Invoices and Payments', exact: true });
for (const desk of [true, false]) {
  const layout = desk ? 'team desk v4.1' : 'older layout';
  test(`${layout}: owner and admin get a Plans, Invoices and Payments chip that opens the billing hub; other roles do not`, async ({
    page,
  }) => {
    for (const role of ['owner', 'admin']) {
      await open(page, '/operator/commercial', { role, desk });
      await expect(billingChip(page, desk), role).toHaveCount(1);
      expect(await chips(page, desk).locator('button.text-link').allTextContents(), role).toEqual(
        desk
          ? ['Plans, Invoices and Payments']
          : [
              'Mission yield',
              'Overdue actions',
              'Opportunity records',
              'Retained events',
              'Plans, Invoices and Payments',
            ],
      );
      await expect(fold(page), role).not.toHaveAttribute('open');
      await billingChip(page, desk).click();
      await expect(fold(page), role).toHaveAttribute('open', '');
      await expect(foldSummary(page), role).toBeFocused();
      await expect(hub(page), role).toBeVisible();
      await reset(page);
    }
    for (const role of ['operator', 'reviewer', 'viewer']) {
      await open(page, '/operator/commercial', { role, desk });
      await expect(
        page.getByRole('tab', { name: 'Mission yield' }).or(chips(page, desk)).first(),
        role,
      ).toBeVisible();
      await expect(billingChip(page, desk), role).toHaveCount(0);
      await reset(page);
    }
  });

  test(`${layout}: the billing chip is a 44 px target on a phone and works from the keyboard`, async ({
    page,
  }) => {
    await open(page, '/operator/commercial', { role: 'owner', width: 390, desk });
    if (!desk)
      await chips(page, desk)
        .getByRole('button', { name: /Show Jump Links/ })
        .click();
    const box = await billingChip(page, desk).boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    await billingChip(page, desk).focus();
    await page.keyboard.press('Enter');
    await expect(fold(page)).toHaveAttribute('open', '');
    await expect(foldSummary(page)).toBeFocused();
  });
}

test('Money for operator, reviewer and viewer shows Commercial progress and no billing section, and sends no billing request', async ({
  page,
}) => {
  // The owner row first: the same page that keeps the controls from the other roles draws them for the owner.
  const owner = await open(page, '/operator/commercial', { role: 'owner' });
  await openHub(page);
  await expect(hub(page)).toBeVisible();
  await expect.poll(() => billingReads(owner.seen).length).toBeGreaterThan(0);
  await reset(page);
  for (const role of ['operator', 'reviewer', 'viewer']) {
    const { seen } = await open(page, '/operator/commercial', { role });
    await expect(
      money(page).getByRole('heading', { name: 'Commercial progress', level: 2 }),
    ).toHaveCount(1);
    await page.waitForTimeout(500);
    await expect(hub(page), role).toHaveCount(0);
    await expect(foldSummary(page), role).toHaveCount(0);
    await expect(page.locator('details.money-billing-fold, .billing-hub'), role).toHaveCount(0);
    for (const id of blockIds) await expect(page.locator('#' + id), role).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Invoice Issuer Details' })).toHaveCount(0);
    expect(billingReads(seen), role).toEqual([]);
    await reset(page);
  }
});

test('the mission and delegation experience (Reports and a mission Replies tab) has no billing section and sends no billing request', async ({
  page,
}) => {
  const { seen } = await open(page, '/experience', { role: 'owner' });
  await expect(page.getByText('Counterparty declarations awaiting review')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(hub(page)).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Jump to a billing section' })).toHaveCount(0);
  for (const id of blockIds) await expect(page.locator('#' + id)).toHaveCount(0);
  expect(billingReads(seen)).toEqual([]);
});

test('an old billing address opens Money and lands on its block', async ({ page }) => {
  for (const id of ['billing-invoices', 'billing-plans']) {
    await open(page, `/operator#${id}`, { role: 'owner' });
    await expect(money(page)).toBeVisible();
    await expect(page.locator('#workspace-delivery')).toHaveCount(0);
    // The block holds the focus inside Money. Where it scrolls to on a cold load depends on how much loads above it
    // afterwards, as it did on Reports; the jump links below are checked in view at each width.
    await expect(money(page).locator('#' + id)).toBeFocused();
    // The address opened the fold that holds the block.
    await expect(fold(page)).toHaveAttribute('open', '');
    await expect(
      page.getByRole('alert').filter({ hasText: 'This section is unavailable' }),
    ).toHaveCount(0);
    await reset(page);
  }
});

test('Invoice Issuer Details sits beside the billing heading for the owner while the issuer screen is on, and never for an admin or with it off', async ({
  page,
}) => {
  await open(page, '/operator/commercial', { role: 'owner', issuer: true });
  await openHub(page);
  const link = hub(page).getByRole('link', { name: 'Invoice Issuer Details' });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', `/operator/invoice-issuer?workspace=${tenant}`);
  await expect(link).toHaveAttribute('lang', 'en');
  // A touch target on a phone, and it wraps under the heading rather than widening the page.
  await page.setViewportSize({ width: 390, height: 900 });
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    ),
  ).toBe(false);
  await reset(page);
  for (const [role, issuer] of [
    ['admin', true],
    ['owner', false],
  ] as const) {
    await open(page, '/operator/commercial', { role, issuer });
    await openHub(page);
    await expect(hub(page)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Invoice Issuer Details' }), role).toHaveCount(0);
    await expect(page.locator('a[href^="/operator/invoice-issuer"]'), role).toHaveCount(0);
    await reset(page);
  }
});

test('on Money the preparer is told a second person approves, and a refused approval is shown with nothing issued', async ({
  page,
}) => {
  const mine = proposal({ preparedByYou: true, billToName: 'Mine Pte Ltd' });
  const theirs = proposal({ workspaceName: 'Theirs Studio' });
  const { seen } = await open(page, '/operator/commercial', {
    proposals: [mine, theirs],
    // The server refuses: it was prepared by this person in another tab. Nothing is issued.
    command: () => ({ status: 409, json: { error: 'A second person must approve' } }),
  });
  await openHub(page);
  const waiting = hub(page).getByRole('region', { name: 'Waiting for approval' });
  await expect(
    waiting.getByText(/You prepared this. Another person needs to approve or reject it/),
  ).toBeVisible();
  await expect(
    waiting.getByRole('button', { name: 'Approve invoice for Acme Apparel' }),
  ).toHaveCount(0);
  await waiting.getByRole('button', { name: 'Approve invoice for Theirs Studio' }).click();
  await expect(
    hub(page).getByText(/This changed, or it was refused \(for example you prepared it yourself/),
  ).toBeVisible();
  await expect(hub(page).getByText('Approved. The invoice now has its number.')).toHaveCount(0);
  expect(posts(seen).map((s) => s.body)).toEqual([
    expect.objectContaining({ action: 'decide', proposalId: theirs.id, decision: 'approve' }),
  ]);
});

test('on Money, when one person may do both, the preparer may approve and documents say self approved', async ({
  page,
}) => {
  await open(page, '/operator/commercial', {
    second: false,
    proposals: [proposal({ preparedByYou: true })],
  });
  await openHub(page);
  await expect(
    hub(page).getByText(
      /One person may prepare and approve. Each document says it was self approved/,
    ),
  ).toBeVisible();
  await expect(
    hub(page).getByRole('button', { name: /Approve invoice for Acme Apparel/ }),
  ).toBeVisible();
});

test('on Money a stale invoice position answers 409, the typed amount and reference stay, and the reopened invoice sends its new position', async ({
  page,
}) => {
  const fixture = await open(page, '/operator/commercial', {
    command: (_, count) => (count === 1 ? { status: 409, json: { error: 'changed' } } : {}),
  });
  await openHub(page);
  await hub(page).getByRole('button', { name: 'Open INV-2026-000001' }).click();
  await hub(page)
    .getByLabel(/Amount received in SGD minor units/)
    .fill('2000');
  await hub(page).getByLabel('Bank reference (plain text)').fill('DBS transfer 8841');
  // Someone else recorded a payment meanwhile: the server now holds position 1.
  fixture.setRows([invoice({ position: 1, paidMinor: '1000', outstandingMinor: '9900' })]);
  await hub(page).getByRole('button', { name: 'Prepare Payment for Approval' }).click();
  await expect(hub(page).getByText(/This changed, or it was refused/)).toBeVisible();
  await expect(hub(page).getByLabel(/Amount received in SGD minor units/)).toHaveValue('2000');
  await expect(hub(page).getByLabel('Bank reference (plain text)')).toHaveValue(
    'DBS transfer 8841',
  );
  await hub(page).getByRole('button', { name: 'Open INV-2026-000001' }).click();
  await expect(hub(page).getByRole('region', { name: 'Invoice detail' })).toContainText(
    /SGD\s?99\.00/,
  );
  await hub(page).getByRole('button', { name: 'Prepare Payment for Approval' }).click();
  await expect(
    hub(page).getByText('Prepared. A second person now needs to approve the payment.'),
  ).toBeVisible();
  const sent = posts(fixture.seen).map((s) => s.body!);
  expect(sent).toHaveLength(2);
  expect(sent[0]).toMatchObject({
    action: 'prepare_payment',
    expectedPosition: 0,
    amountMinor: '2000',
  });
  expect(sent[1]).toMatchObject({
    action: 'prepare_payment',
    expectedPosition: 1,
    amountMinor: '2000',
    reference: 'DBS transfer 8841',
  });
  expect(sent[1]!.commandId).not.toBe(sent[0]!.commandId);
});

test('on Money the authenticator check lapses while a payment is typed: the check opens, the typed values stay, and the same command is sent once more', async ({
  page,
}) => {
  const fixture = await open(page, '/operator/commercial', {
    command: (_, count) => (count === 1 ? { status: 401, json: { code: 'STEP_UP_REQUIRED' } } : {}),
  });
  await openHub(page);
  await hub(page).getByRole('button', { name: 'Open INV-2026-000001' }).click();
  await hub(page)
    .getByLabel(/Amount received in SGD minor units/)
    .fill('2000');
  await hub(page).getByLabel('Bank reference (plain text)').fill('DBS transfer 8841');
  await hub(page).getByRole('button', { name: 'Prepare Payment for Approval' }).click();
  const check = page.getByRole('dialog', { name: 'Confirm it is you' });
  await expect(check).toBeVisible();
  await expect(hub(page).getByLabel(/Amount received in SGD minor units/)).toHaveValue('2000');
  await check.getByLabel('Six-digit code').fill('123456');
  await check.getByRole('button', { name: 'Confirm and continue' }).click();
  await expect(
    hub(page).getByText('Prepared. A second person now needs to approve the payment.'),
  ).toBeVisible();
  const sent = posts(fixture.seen).filter((s) => billingRequest.test(s.url.pathname));
  expect(sent).toHaveLength(2);
  expect(sent[1]!.body).toEqual(sent[0]!.body);
  expect(sent[0]!.body).toMatchObject({
    action: 'prepare_payment',
    amountMinor: '2000',
    reference: 'DBS transfer 8841',
  });
});

test('on Money a payment entered in error is reversed by a prepared reversal with a reason, and the original stays listed as reversed', async ({
  page,
}) => {
  const paid = invoice({
    status: 'paid',
    paidMinor: '10900',
    outstandingMinor: '0',
    position: 2,
    payments: [
      {
        seq: 1,
        amountMinor: '4000',
        receivedOn: '2026-10-25',
        method: 'bank_transfer',
        reference: 'DBS transfer 1001',
        reversed: false,
      },
      {
        seq: 2,
        amountMinor: '6900',
        receivedOn: '2026-10-26',
        method: 'cash',
        reference: 'Cash handover 1002',
        reversed: true,
        reversal: {
          seq: 1,
          reason: 'Entered against the wrong invoice',
          reversedAt: '2026-10-27T09:00:00.000Z',
        },
      },
    ],
  });
  const { seen } = await open(page, '/operator/commercial', { rows: [paid] });
  await openHub(page);
  await hub(page).getByRole('button', { name: 'Open INV-2026-000001' }).click();
  const detail = hub(page).getByRole('region', { name: 'Invoice detail' });
  await expect(detail.getByText(/Reversed: Entered against the wrong invoice/)).toBeVisible();
  const form = hub(page).getByRole('form', { name: 'Prepare payment reversal' });
  await form.getByLabel('Payment to reverse').selectOption('1');
  await form.getByLabel(/Why it is reversed/).fill('The transfer was a duplicate of another one');
  await form.getByRole('button', { name: 'Prepare Reversal for Approval' }).click();
  await expect(
    hub(page).getByText('Prepared. A second person now needs to approve the reversal.'),
  ).toBeVisible();
  expect(posts(seen)[0]!.body).toMatchObject({
    action: 'prepare_payment_reversal',
    invoiceId,
    expectedPosition: 2,
    paymentSeq: 1,
    reason: 'The transfer was a duplicate of another one',
  });
});

test('Money shows reported receipts and confirmed cash as separate values in their own currency, with no combined total', async ({
  page,
}) => {
  await open(page, '/operator/commercial', { role: 'owner' });
  await page.getByRole('tab', { name: 'Mission yield' }).click();
  for (const [code, other, reported, confirmed] of [
    ['BDT', 'USD', 'BDT 2500.00', 'BDT 1000.00'],
    ['USD', 'BDT', 'USD 45.00', 'USD 30.00'],
  ]) {
    const card = money(page).getByLabel(`${code} commercial totals`);
    await expect(card).toContainText(`Reported receipts: ${reported}`);
    await expect(card).toContainText(`Confirmed cash: ${confirmed}`);
    // Each currency stands alone: no figure in one currency's card is in, or added to, the other. The code is matched
    // as a whole word, so a reference or id that merely contains the letters (for example 5USD39) is not a leak.
    await expect(card).not.toContainText(new RegExp('\\b' + other + '\\b'));
  }
});

test('a sample deployment shows no real invoice or payment block on Money and never asks for real invoices', async ({
  page,
}) => {
  const { seen } = await open(page, '/operator/commercial', { kind: 'sample' });
  await openHub(page);
  await expect(hub(page)).toBeVisible();
  await expect.poll(() => billingReads(seen).length).toBeGreaterThan(0);
  await page.waitForTimeout(500);
  // The sample block is the one that shows, with its list once the rows load.
  const sample = page.locator('#billing-sample-invoices');
  await expect(
    sample.getByRole('heading', { name: 'Customer sample invoices (madeup)', exact: true }),
  ).toBeVisible();
  await expect(
    sample
      .getByRole('region', { name: 'Sample invoices', exact: true })
      .getByRole('heading', { name: 'Sample invoices', exact: true, level: 4 }),
  ).toBeVisible();
  await expect(hub(page).getByRole('heading', { name: 'Customer invoices' })).toHaveCount(0);
  for (const id of ['billing-invoices', 'billing-payments'])
    expect(await page.locator('#' + id).evaluate((block) => block.childElementCount), id).toBe(0);
  const jump = hub(page).getByRole('navigation', { name: 'Jump to a billing section' });
  await expect(jump.getByRole('link', { name: 'Invoices', exact: true })).toBeHidden();
  await expect(jump.getByRole('link', { name: 'Payments', exact: true })).toBeHidden();
  expect(seen.some((s) => s.url.searchParams.get('invoicing') === 'real')).toBe(false);
  expect(seen.some((s) => s.url.pathname.endsWith('customer-simulated-payments'))).toBe(false);
});

test('a lapsed check shows one re-verify line for the Money billing group, not one per block', async ({
  page,
}) => {
  const { seen } = await open(page, '/operator/commercial', { lapsed: true });
  await openHub(page);
  const line = hub(page).getByTestId('reverify-line');
  await expect(line).toHaveCount(1);
  await expect(line).toContainText('Confirm your code to see plans, invoices and payments.');
  await page.waitForTimeout(500);
  // Only the probe asked; the other blocks waited for the check.
  expect(billingReads(seen).map((s) => s.url.pathname)).toEqual([
    '/api/workspace/customer-service-requests',
  ]);
});

for (const width of [320, 390, 768, 1440]) {
  test(`Money at ${width}: no sideways scroll, each jump link lands on its block, axe clean`, async ({
    page,
  }) => {
    await open(page, '/operator/commercial', { width });
    const axe = (include: string) =>
      new AxeBuilder({ page })
        .include(include)
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
        .then((result) => result.violations.map((v) => v.id));
    // The closed fold: a touch-size summary line, clean for axe, no sideways scroll.
    await expect(fold(page)).not.toHaveAttribute('open');
    expect((await foldSummary(page).boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    expect(await axe('.money-billing-fold')).toEqual([]);
    await openHub(page);
    await expect(hub(page).getByRole('heading', { name: 'Customer invoices' })).toBeVisible();
    const sideways = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
    expect(await sideways()).toBe(false);
    // The open hub fits inside its fold, and the fold sits one space-6 below what comes before it.
    const edges = await fold(page).evaluate((details) => {
      const outer = details.getBoundingClientRect();
      const inner = details.querySelector('.billing-hub')!.getBoundingClientRect();
      const probe = document.createElement('div');
      probe.style.marginTop = 'var(--space-6)';
      details.parentElement!.appendChild(probe);
      const space6 = parseFloat(getComputedStyle(probe).marginTop);
      probe.remove();
      const above = details.previousElementSibling!.getBoundingClientRect();
      return {
        left: inner.left - outer.left,
        right: outer.right - inner.right,
        gap: outer.top - above.bottom,
        space6,
      };
    });
    expect(edges.left).toBeGreaterThanOrEqual(-1);
    expect(edges.right).toBeGreaterThanOrEqual(-1);
    expect(Math.abs(edges.gap - edges.space6)).toBeLessThanOrEqual(1);
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(widths.scroll).toBe(widths.client);
    const jump = hub(page).getByRole('navigation', { name: 'Jump to a billing section' });
    for (const [name, id] of [
      ['Services', 'billing-services'],
      ['Plans', 'billing-plans'],
      ['Invoices', 'billing-invoices'],
      ['Payments', 'billing-payments'],
    ] as const) {
      const link = jump.getByRole('link', { name, exact: true });
      if (width <= 768) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
      await link.click();
      await expect(page.locator('#' + id)).toBeFocused();
      await expect(page.locator('#' + id)).toBeInViewport();
    }
    await expect(money(page)).toBeVisible();
    expect(await sideways()).toBe(false);
    expect(await axe('.billing-hub')).toEqual([]);
    expect(await axe('.money-billing-fold')).toEqual([]);
  });
}

// Evidence only: LANE4_SHOTS=<folder> saves Money, as the owner with the issuer screen on, at 390, 768 and 1440, and
// the open hub as an admin at 390 and 1440.
test('Money pictures for review (only when LANE4_SHOTS is set)', async ({ page }) => {
  test.skip(!process.env.LANE4_SHOTS, 'LANE4_SHOTS not set');
  const folder = process.env.LANE4_SHOTS!;
  mkdirSync(folder, { recursive: true });
  for (const width of [390, 768, 1440]) {
    await open(page, '/operator/commercial', { width, issuer: true });
    await openHub(page);
    await expect(hub(page).getByRole('heading', { name: 'Customer invoices' })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `${folder}/money-page-${width}.png`, fullPage: true });
    await hub(page).evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await page.screenshot({ path: `${folder}/money-billing-${width}.png` });
    await reset(page);
  }
  // An admin, with the issuer screen on, sees the open hub without the owner's issuer link.
  for (const width of [390, 1440]) {
    await open(page, '/operator/commercial', { width, role: 'admin', issuer: true });
    await openHub(page);
    await expect(hub(page).getByRole('heading', { name: 'Customer invoices' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Invoice Issuer Details' })).toHaveCount(0);
    await page.evaluate(() => document.fonts.ready);
    await hub(page).evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await page.screenshot({ path: `${folder}/money-billing-admin-${width}.png` });
    await reset(page);
  }
});
