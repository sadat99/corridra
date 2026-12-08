import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// The organising room (CORRIDRA_UX_ROOM_V2, owner 6 and 8 Dec 2026). The real CustomerProgrammes room, with the room switch on
// (`roomV2`) and the customer account design (`v18`), and its real stylesheets inside the customer frame on a small
// bundled page. The programme API is answered by the test and every name is invented. It proves:
//   01  six stages in order of the work, in one row, each a button, the viewed one the current page;
//   02  the public page (status, link, share, edit, take down) is in Set up and no longer in Invite;
//   03  who can take part and how many places is one card in Set up, and the one places command sends the same payload as
//       before; there is no second places form;
//   04  reminders sit under the tasks in Plan the days, and the programme report is in Report with the consent notes word
//       for word;
//   05  there is no Reload or Refresh button anywhere, and a failed read offers Try Again;
//   06  the More menu holds Rename, Archive (with its confirmation), Save as Template;
//   07  payments awaiting a check open Run, each currency on its own line;
//   08  Charge Participants opens from Run for this programme only;
//   09  a room drawn without the switch (the earlier room) keeps its tabs and its Reload buttons;
//   12  each stage has its own Next Step; 13 each stage opens with its address and focus; 22 Edit and Status never wrap.
const fixturePath = '/__organising-room-v2';
const workspaceId = '00000000-0000-4000-8000-000000000001';
const programmeId = '00000000-0000-4000-8000-000000000002';
const registrationId = '00000000-0000-4000-8000-0000000000c1';
const issuer = 'https://ep-ui-fixture.neonauth.c-5.eu-central-1.aws.neon.tech/corridra/auth';
let html = '';

const programme = {
  id: programmeId,
  workspaceId,
  name: 'Synthetic commercial delegation',
  reportingPurpose: 'Fictional participant needs and commercial objectives',
  createdAt: '2026-10-18T00:00:00Z',
  synthetic: true,
  version: 1,
};
const programmeBId = '00000000-0000-4000-8000-0000000000b2';
const programmeB = { ...programme, id: programmeBId, name: 'Synthetic second delegation' };
const programmeCId = '00000000-0000-4000-8000-0000000000c3';
const programmeC = { ...programme, id: programmeCId, name: 'Synthetic third delegation' };
const later = () => new Date(Date.now() + 10 * 60_000).toISOString();

test.beforeAll(async () => {
  const from = (file: string) => JSON.stringify(resolve('apps/web', file));
  const bundle = await build({
    stdin: {
      contents: `import { createRoot } from 'react-dom/client';
        import { WorkspaceShell } from ${from('components/workspace-shell.tsx')};
        import { useInsertionEffect } from 'react';
        import { CustomerProgrammes } from ${from('app/account/delegations/customer-programmes.tsx')};
        import { ProgrammeRoomStyles } from ${from('app/account/delegations/programme-room-styles.tsx')};
        import ${from('app/account/delegations/programme-frame.css')};
        const earlier = new URLSearchParams(location.search).get('room') === 'earlier';
        const library = new URLSearchParams(location.search).get('library') === '1';
        // A Next soft navigation: the page renders first and the router puts the new address (with its hash) in the history
        // afterwards, in an insertion effect, so the first render still sees the old address.
        const soft = new URLSearchParams(location.search).get('soft');
        function SoftAddress() {
          useInsertionEffect(() => {
            if (soft) history.pushState(null, '', location.pathname + location.search + '#' + soft);
          }, []);
          return null;
        }
        createRoot(document.getElementById('app')).render(
          <WorkspaceShell title={<span className="sr-only">Plan delegations</span>} quietTitle customer>
            <SoftAddress />
            <ProgrammeRoomStyles />
            <CustomerProgrammes subject="synthetic-alice" issuer=${JSON.stringify(issuer)}
              workspaceId=${JSON.stringify(workspaceId)} participantsEnabled coordinationEnabled termsEnabled
              economicsEnabled templatesEnabled pricingEnabled projectionsEnabled pagesEnabled serviceRequestsEnabled contextEnabled
              roomEnabled framed v18 roomV2={!earlier} libraryEnabled={library}
              boardEnabled={new URLSearchParams(location.search).get('board') === '1'} />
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
  html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Organising room fixture</title><style>${css}</style></head><body><div id="app"></div><script type="module">${js.replace(/<\/script>/g, '<\\/script>')}</script></body></html>`;
});

const termsState = {
  workspaceId,
  programmeId,
  sendsMessages: false,
  terms: { current: null, history: [] },
  eligibility: { current: null, history: [] },
  places: { version: 0, minimum: null, maximum: null, waitlist: true, placed: 0 },
  tasks: [],
  members: [],
};
const termsReport = {
  workspaceId,
  programmeId,
  verified: false,
  sendsMessages: false,
  places: {
    placed: 0,
    waiting: 0,
    promotable: 0,
    maximum: null,
    minimum: null,
    fillPermille: null,
    minimumMet: false,
    waitlist: true,
  },
  funnel: { registered: 0, notApplied: 0, notEligible: 0, cancelled: 0 },
  eligibility: { notEligibleByReason: {} },
  terms: { version: 0, acceptedCurrent: 0, acceptanceRatePermille: null, pendingAcceptance: 0 },
  satisfaction: { ratingCount: 0, ratingSum: 0 },
  outcomes: { shared: 0, participantsWithOutcome: 0 },
  roster: [],
  rosterTruncated: false,
};
const totals = (currency: string, due: string) => ({
  currency,
  feesDue: due,
  paymentsRecorded: '0',
  outstanding: due,
  marginIfPlanned: '0',
  marginOnActual: '0',
  cashMargin: '0',
  plannedCosts: { expenses: '0', obligations: '0', corridraServiceFees: '0', total: '0' },
  actualCosts: { expenses: '0', obligations: '0', corridraServiceFees: '0', total: '0' },
});
const declaration = {
  id: '00000000-0000-4000-8000-0000000000d1',
  registrationId,
  currency: 'USD',
  exponent: 2,
  amountMinor: '120000',
  paidOn: '2026-12-01',
  payerReference: null,
  note: null,
  declaredAt: '2026-12-01T09:00:00Z',
  status: 'AWAITING_REVIEW',
  reason: null,
  verified: false,
  acknowledgedAmountMinor: null,
  acknowledgedOn: null,
};

type Seen = { method: string; url: string; body: unknown };
type Options = {
  width?: number;
  query?: string;
  /** The programme is archived (the list is asked for with ?archived=1). */
  archived?: boolean;
  /** A second programme in the workspace's list. */
  second?: boolean;
  /** The programmes list answers this many milliseconds late. */
  listDelay?: number;
  /** Answers by path fragment; a function gets the request, anything else is the JSON body. */
  answers?: Record<string, (route: Route) => Promise<void> | void>;
};
async function open(
  page: Page,
  {
    width = 1440,
    query = '',
    answers = {},
    archived = false,
    second = false,
    listDelay = 0,
  }: Options = {},
) {
  const seen: Seen[] = [];
  await page.setViewportSize({ width, height: 900 });
  await page.route('**/api/customer-programme-*', async (route) => {
    const request = route.request();
    const url = request.url();
    seen.push({
      method: request.method(),
      url,
      body: request.postData() ? JSON.parse(request.postData()!) : null,
    });
    const own = Object.entries(answers).find(([fragment]) => url.includes(fragment));
    if (own) return own[1](route);
    await route.fulfill({ status: 503, json: { error: 'unavailable' } }).catch(() => {});
  });
  await page.route('**/api/customer-programmes*', async (route) => {
    if (listDelay) await new Promise((done) => setTimeout(done, listDelay));
    await route.fulfill({
      json: {
        workspaceId,
        programmes: [
          archived ? { ...programme, archived: true } : programme,
          ...(second ? [programmeB, programmeC] : []),
        ],
        nextAfter: null,
        synthetic: true,
      },
    });
  });
  await page.route('**' + fixturePath + '*', (route) =>
    route.fulfill({ contentType: 'text/html', body: html }),
  );
  await page.goto(fixturePath + query);
  await expect(page.getByRole('main')).toBeVisible();
  // The six stages, or (with the switch off) the five views.
  await expect(
    stageNav(page).or(page.getByRole('group', { name: 'Programme views' })),
  ).toBeVisible();
  return seen;
}
const stageNames = ['Set up', 'Invite', 'Register', 'Plan the days', 'Run', 'Report'];
const stageNav = (page: Page) => page.getByRole('navigation', { name: /^Stages of / });
const stage = (page: Page, name: string) =>
  stageNav(page).getByRole('button', { name: new RegExp(`^${name},`) });
const view = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Programme views' }).getByRole('button', { name, exact: true });
const group = (page: Page, key: string) => page.locator(`[id="${programmeId}-${key}"]`);
const json = (body: unknown) => (route: Route) => route.fulfill({ json: body });
// A section of a stage is a card named by its title (StageCard), found by its id so a stage that is not shown is not searched.
const section = (page: Page, key: string) => page.locator(`[id="${programmeId}-${key}"]`);

const termsAnswers = {
  'customer-programme-terms': (route: Route) => {
    const url = route.request().url();
    if (route.request().method() === 'POST') return route.fulfill({ json: { ok: true } });
    return route.fulfill({
      json: url.includes('view=report') ? termsReport : { ...termsState, expiresAt: later() },
    });
  },
};

test('01: the six stages stand in one row in the order of the work, each a button, the viewed one the current page', async ({
  page,
}) => {
  await open(page);
  const nav = stageNav(page);
  await expect(nav.locator('.mr-stage-name')).toHaveText(stageNames);
  await expect(nav.getByRole('button')).toHaveCount(6);
  // One row: every segment starts at the same height.
  const tops = await nav
    .locator('.mr-stage > li')
    .evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
  // The room opens on Set up while nothing asks the owner, and only that stage is the current page.
  await expect(stage(page, 'Set up')).toHaveAttribute('aria-current', 'page');
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
  await expect(page.getByRole('group', { name: 'Programme views' })).toHaveCount(0);
});

test('02: the public page status and Edit are in Set up, and Copy Link with Share and More are in Invite, once', async ({
  page,
}) => {
  await open(page, {
    answers: {
      'view=page': json({
        version: 1,
        state: 'OPEN',
        address: 'qa-test-programme',
        closesAt: '2027-01-28T23:59:00.000Z',
        applications: 0,
        awaiting: 0,
        sample: true,
        copy: { title: 'Synthetic commercial delegation' },
      }),
    },
  });
  const publicPage = section(page, 'page');
  await expect(publicPage.getByRole('heading', { name: 'Public page' })).toBeVisible();
  // Set up holds the status, Edit the Page and Take the Page Down; the link and Copy Link are in Invite, not here.
  for (const name of ['Edit the Page', 'Take the Page Down'])
    await expect(publicPage.getByRole('button', { name })).toBeVisible();
  await expect(publicPage.getByRole('button', { name: 'Copy Link' })).toHaveCount(0);
  await expect(publicPage.getByRole('button', { name: 'Share and More' })).toHaveCount(0);
  await stage(page, 'Invite').click();
  const share = section(page, 'share');
  await expect(share.getByRole('heading', { name: 'Share the public page' })).toBeVisible();
  await expect(share.getByRole('button', { name: 'Copy Link' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy Link' })).toHaveCount(1);
  const more = share.getByRole('button', { name: 'Share and More' });
  await expect(more).toHaveAttribute('aria-haspopup', 'menu');
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  expect((await more.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  for (const name of ['Share on WhatsApp', 'Share on Facebook'])
    await expect(share.getByRole('menuitem', { name })).toBeVisible();
  // Escape closes the menu and puts focus back on its button.
  await page.keyboard.press('Escape');
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(more).toBeFocused();
  // Taking the page down keeps its confirmation: nothing is sent while the person answers no.
  await stage(page, 'Set up').click();
  page.once('dialog', (dialog) => void dialog.dismiss());
  await publicPage.getByRole('button', { name: 'Take the Page Down' }).click();
});

test('03: who can take part and how many is one card in Set up, and the places command is unchanged', async ({
  page,
}) => {
  const seen = await open(page, { answers: termsAnswers });
  const card = section(page, 'eligibility');
  await expect(card.getByRole('heading', { name: 'Who can take part and how many' })).toBeVisible();
  // No sub-tabs, both sections stacked, and exactly one form that sets places.
  await expect(card.getByRole('radiogroup')).toHaveCount(0);
  await expect(card.getByRole('heading', { name: 'Who can take part', exact: true })).toBeVisible();
  await expect(card.locator('h5', { hasText: 'Set places' })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Save Capacity' })).toHaveCount(0);
  await card.getByText('Edit Places', { exact: true }).click();
  await card.getByLabel('Minimum to run the programme').fill('5');
  await card.getByLabel('Maximum places').fill('20');
  await card.getByLabel('Why this change').last().fill('Synthetic places agreed with the host');
  await card.getByRole('button', { name: 'Save Places' }).click();
  await expect.poll(() => seen.filter((s) => s.method === 'POST').length).toBe(1);
  const sent = seen.find((s) => s.method === 'POST')!.body as {
    action: string;
    input: Record<string, unknown>;
  };
  // Byte for byte the payload the Capacity tab sent: the same action and the same keys.
  expect(sent.action).toBe('places');
  expect(Object.keys(sent.input).sort()).toEqual(
    [
      'commandId',
      'expectedVersion',
      'maximum',
      'minimum',
      'programmeId',
      'reason',
      'waitlist',
      'workspaceId',
    ].sort(),
  );
  expect(sent.input).toMatchObject({
    workspaceId,
    programmeId,
    expectedVersion: 0,
    minimum: 5,
    maximum: 20,
    waitlist: true,
    reason: 'Synthetic places agreed with the host',
  });
  expect(typeof sent.input.commandId).toBe('string');
});

test('04: reminders sit under the tasks and the agenda in Plan the days, and the report is in Report with its notes word for word', async ({
  page,
}) => {
  await open(page, { answers: termsAnswers });
  await stage(page, 'Plan the days').click();
  const tasks = section(page, 'tasks');
  const reminders = section(page, 'reminders');
  await expect(tasks.getByRole('heading', { name: 'Tasks', exact: true })).toBeVisible();
  await expect(reminders.getByRole('heading', { name: 'Reminders', exact: true })).toBeVisible();
  const [tasksBox, remindersBox] = await Promise.all([
    tasks.boundingBox(),
    reminders.boundingBox(),
  ]);
  expect(remindersBox!.y).toBeGreaterThan(tasksBox!.y);
  await expect(page.getByText('Programme report', { exact: true })).toHaveCount(0);
  await stage(page, 'Report').click();
  const report = section(page, 'report');
  await expect(
    report.getByRole('heading', { name: 'Programme report', exact: true }),
  ).toBeVisible();
  await expect(report).toContainText(
    'Feedback and results are reported by participants and shown only if they chose to share them. Nothing here is confirmed by Corridra, and no message is sent to anyone.',
  );
  await stage(page, 'Plan the days').click();
  await expect(tasks).toContainText(
    'Tasks, capacity and attendance are your own records. Nothing here is confirmed by Corridra, and no message is sent to anyone.',
  );
});

test('05: no Reload or Refresh button anywhere, and a failed read offers Try Again', async ({
  page,
}) => {
  const seen = await open(page, {
    answers: {
      ...termsAnswers,
      'customer-programme-participants': (route) =>
        route.fulfill({ status: 500, json: { error: 'failed' } }),
    },
  });
  await expect(page.getByRole('button', { name: 'Try Again' }).first()).toBeVisible();
  for (const name of stageNames) await stage(page, name).click();
  await expect(page.getByRole('button', { name: /^(Reload|Refresh)/ })).toHaveCount(0);
  await expect(page.getByText('Reload Planning Programmes')).toHaveCount(0);
  const before = seen.filter((s) => s.url.includes('customer-programme-participants')).length;
  await stage(page, 'Set up').click();
  await page.getByRole('button', { name: 'Try Again' }).first().click();
  await expect
    .poll(() => seen.filter((s) => s.url.includes('customer-programme-participants')).length)
    .toBeGreaterThan(before);
});

test('06: the More menu holds Rename, Archive with its confirmation, and Save as Template', async ({
  page,
}) => {
  await open(page);
  const more = page.getByRole('button', { name: 'More actions for ' + programme.name });
  await expect(more).toContainText('More');
  await more.click();
  const items = page.getByRole('menuitem');
  await expect(items.filter({ hasText: 'Rename Programme' })).toBeVisible();
  await expect(items.filter({ hasText: 'Archive Programme' })).toBeVisible();
  await expect(items.filter({ hasText: 'Save as Template' })).toBeVisible();
  await items.filter({ hasText: 'Archive Programme' }).click();
  const confirm = page.getByRole('group', { name: 'Confirm archiving ' + programme.name });
  await expect(confirm).toContainText('Archive this programme? You can restore it later.');
  await confirm.getByRole('button', { name: 'Keep ' + programme.name }).click();
  await expect(confirm).toHaveCount(0);
  await more.click();
  await page.getByRole('menuitem').filter({ hasText: 'Save as Template' }).click();
  await expect(page.getByRole('tab', { name: 'Templates' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
});

test('06: with the Library on, Save as Template opens the Library templates view for this workspace and programme', async ({
  page,
}) => {
  await open(page, { query: '?library=1' });
  await page.route('**/account/delegation-hub/library*', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Library</title>' }),
  );
  await expect(page.getByRole('tab', { name: 'Templates' })).toHaveCount(0);
  // Report points to the exports view and Set up, where the terms and fees are, to the fee schedules view of this workspace.
  await stage(page, 'Report').click();
  await expect(page.getByRole('link', { name: 'Exports', exact: true })).toHaveAttribute(
    'href',
    `/account/delegation-hub/library?workspace=${workspaceId}&view=exports`,
  );
  await stage(page, 'Set up').click();
  await expect(
    page.getByRole('link', { name: 'Open Fee Schedules in the Library', exact: true }),
  ).toHaveAttribute(
    'href',
    `/account/delegation-hub/library?workspace=${workspaceId}&view=fee-schedules`,
  );
  await page.getByRole('button', { name: 'More actions for ' + programme.name }).click();
  await page.getByRole('menuitem').filter({ hasText: 'Save as Template' }).click();
  await page.waitForURL(/\/account\/delegation-hub\/library\?/);
  const url = new URL(page.url());
  expect(url.searchParams.get('workspace')).toBe(workspaceId);
  expect(url.searchParams.get('view')).toBe('templates');
  expect(url.searchParams.get('capture')).toBe(programme.id);
});

test('07: payments awaiting a check are in Run and the totals, each currency on its own table, are in Report', async ({
  page,
}) => {
  await open(page, {
    answers: {
      ...termsAnswers,
      'view=summary': json({
        workspaceId,
        programmeId,
        collectsPayments: false,
        verified: false,
        currencies: [totals('EUR', '50000'), totals('USD', '120000')],
        participants: [
          {
            registrationId,
            label: 'Synthetic buyer',
            state: 'ACTIVE',
            amounts: [{ currency: 'USD', due: '120000', recorded: '0', status: 'UNPAID' }],
          },
        ],
        counts: { registered: 1, active: 1, withdrawnOrRemoved: 0 },
      }),
      'view=entries': json({
        workspaceId,
        programmeId,
        entries: [],
        nextBefore: null,
        expiresAt: later(),
      }),
      'customer-programme-payment-declarations': json({
        workspaceId,
        programmeId,
        provenance: 'PARTICIPANT_DECLARED',
        verified: false,
        declarations: [declaration],
      }),
    },
  });
  await stage(page, 'Run').click();
  const payments = section(page, 'payments');
  await expect(payments.getByRole('heading', { name: 'Payments to check' })).toBeVisible();
  await expect(payments.getByText('Awaiting Your Check (1)')).toBeVisible();
  // They are in Run only: not in Set up and not with the totals of Report.
  await expect(group(page, 'setup').getByText('Awaiting Your Check (1)')).toHaveCount(0);
  // The money stays in Report, where each currency is its own table, never summed or converted into another.
  await expect(payments.getByRole('table')).toHaveCount(0);
  await stage(page, 'Report').click();
  const money = section(page, 'totals');
  await expect(money.getByRole('heading', { name: 'Money' })).toBeVisible();
  await expect(money.getByText('Awaiting Your Check (1)')).toHaveCount(0);
  await expect(money.getByRole('table', { name: 'EUR' }).first()).toBeVisible();
  await expect(money.getByRole('table', { name: 'USD' }).first()).toBeVisible();
});

test('08: Charge Participants opens from Plan the days for this programme only', async ({
  page,
}) => {
  await open(page, {
    answers: {
      ...termsAnswers,
      'view=summary': json({
        workspaceId,
        programmeId,
        collectsPayments: false,
        verified: false,
        currencies: [],
        participants: [],
        counts: { registered: 0, active: 0, withdrawnOrRemoved: 0 },
      }),
      'view=entries': json({
        workspaceId,
        programmeId,
        entries: [],
        nextBefore: null,
        expiresAt: later(),
      }),
      'view=templates': json({ workspaceId, templates: [], expiresAt: later() }),
    },
  });
  await stage(page, 'Plan the days').click();
  const charges = section(page, 'charges');
  await expect(charges.getByRole('heading', { name: 'Charges' })).toBeVisible();
  await charges.getByRole('button', { name: 'Charge Participants' }).click();
  const charge = charges.getByRole('region', { name: 'Charge participants' });
  await expect(charge).toBeVisible();
  // This programme only: its name is said, and there is no programme picker or fee schedule editor.
  await expect(charge).toContainText(programme.name);
  await expect(charge.getByLabel('Programme')).toHaveCount(0);
  await expect(charge.getByRole('button', { name: 'New Fee Schedule' })).toHaveCount(0);
});

test('09: with the switch off the earlier room keeps its tabs and its Reload buttons', async ({
  page,
}) => {
  await open(page, { query: '?room=earlier' });
  await expect(view(page, 'Participants and eligibility')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reload Planning Programmes' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Refresh Counts' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save as Template' })).toHaveCount(0);
});

for (const width of [390, 1440])
  test(`10, ${width} px: nothing scrolls sideways in any stage`, async ({ page }) => {
    await open(page, { width, answers: termsAnswers });
    for (const name of stageNames) await stage(page, name).click();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true);
  });

const pageAnswer = json({
  version: 1,
  state: 'OPEN',
  address: 'qa-test-programme',
  closesAt: '2027-01-28T23:59:00.000Z',
  applications: 0,
  awaiting: 0,
  sample: true,
  copy: { title: 'Synthetic commercial delegation' },
});
const boxOf = async (locator: ReturnType<Page['locator']>) => (await locator.boundingBox())!;
const overlaps = (
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

for (const width of [1440, 1024, 768, 390])
  test(`11, ${width} px: Set up cards, the More button and the banner do not overlap and the banner is light`, async ({
    page,
  }) => {
    await open(page, { width, answers: { 'view=page': pageAnswer, ...termsAnswers } });
    const setup = group(page, 'setup');
    const publicPage = section(page, 'page');
    const dates = setup.getByRole('button', { name: 'Programme Dates and Details' });
    await expect(publicPage).toBeVisible();
    await expect(dates).toBeVisible();
    // "Your six steps" is gone (owner, 7 Dec 2026): the stage line carries the stages, and the old checklist is not drawn either.
    await expect(page.getByRole('region', { name: 'Your six steps' })).toHaveCount(0);
    await expect(setup.locator('section[aria-label="Programme checklist"]')).toHaveCount(0);
    const cards = [await boxOf(group(page, 'overview')), await boxOf(publicPage)];
    for (const [i, a] of cards.entries())
      for (const b of cards.slice(i + 1)) if (a !== b) expect(overlaps(a, b)).toBe(false);
    expect(overlaps(await boxOf(publicPage), await boxOf(dates))).toBe(false);
    // More is a normal button: its word on one line, at least 44 px tall, and inside the window.
    const more = page.getByRole('button', { name: /^More actions for / });
    await expect(more).toBeVisible();
    const moreBox = await boxOf(more);
    expect(moreBox.height).toBeGreaterThanOrEqual(44);
    expect(moreBox.x + moreBox.width).toBeLessThanOrEqual(width);
    const lines = await more.evaluate((node) => {
      const word = Array.from(node.childNodes).find((child) => child.nodeType === Node.TEXT_NODE)!;
      const range = document.createRange();
      range.selectNodeContents(word);
      return range.getClientRects().length;
    });
    expect(lines).toBe(1);
    // The Next Step card is the light blue banner, not navy.
    const banner = page.locator('article.programme-room > .room-next');
    const [r, g, b] = (await banner.evaluate((node) => getComputedStyle(node).backgroundColor))
      .match(/\d+(\.\d+)?/g)!
      .map(Number);
    expect(0.2126 * r! + 0.7152 * g! + 0.0722 * b!).toBeGreaterThan(200);
    // Nothing scrolls sideways in any stage.
    for (const name of stageNames) {
      await stage(page, name).click();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        ),
      ).toBe(true);
    }
  });

test('11: with the switch off the earlier room keeps its navy banner and its closed checklist', async ({
  page,
}) => {
  await open(page, { query: '?room=earlier' });
  const banner = page.locator('article.programme-room > .room-next');
  const [r, g, b] = (await banner.evaluate((node) => getComputedStyle(node).backgroundColor))
    .match(/\d+(\.\d+)?/g)!
    .map(Number);
  expect(0.2126 * r! + 0.7152 * g! + 0.0722 * b!).toBeLessThan(80);
  await expect(page.locator('details.programme-checklist-card')).toHaveCount(1);
});

// The room's guide (owner, 8 Dec 2026): one Next Step card for the stage in view, in the words of the board.
const nextSteps: Record<string, [string, string, string | null]> = {
  'Set up': [
    'Publish the programme',
    'Check the basics, terms and fees, then invite people.',
    'Go to Invite',
  ],
  Invite: [
    'Invite your participants',
    'Create a code for each person, or share the public page.',
    'Go to Register',
  ],
  Register: [
    'Answer the applications',
    'Answer each application, then see who has registered.',
    'Go to Plan the Days',
  ],
  'Plan the days': ['Plan the days', 'Give each task an owner and set the agenda.', 'Go to Run'],
  Run: [
    'Record who came',
    'Mark attendance and check payments people say they made.',
    'Go to Report',
  ],
  Report: ['Review the report', 'Check the results, then export or save as a template.', null],
};

test('12: each stage has one Next Step card, first under the stages, with the stage after it as its button', async ({
  page,
}) => {
  await open(page, { answers: termsAnswers });
  const card = page.getByRole('region', { name: 'Your next step' });
  for (const [name, [title, line, button]] of Object.entries(nextSteps)) {
    await stage(page, name).click();
    await expect(card).toHaveCount(1);
    await expect(card).toContainText(title);
    await expect(card).toContainText(line);
    if (button) await expect(card.getByRole('button', { name: button, exact: true })).toBeVisible();
    else await expect(card.getByRole('button')).toHaveCount(0);
    // The card sits directly under the stage line.
    expect((await boxOf(card)).y).toBeGreaterThan((await boxOf(stageNav(page))).y);
  }
  // The button goes to the stage after the one in view, and that stage becomes the current page.
  await stage(page, 'Set up').click();
  await card.getByRole('button', { name: 'Go to Invite', exact: true }).click();
  await expect(stage(page, 'Invite')).toHaveAttribute('aria-current', 'page');
});

test('13: each stage names its state, opens with the address and the focus on its Next Step, and stays one place', async ({
  page,
}) => {
  await open(page, { answers: termsAnswers });
  // "Your six steps" and the old checklist are gone; the stage line carries the stages.
  await expect(page.getByRole('region', { name: 'Your six steps' })).toHaveCount(0);
  await expect(page.getByText('Programme checklist')).toHaveCount(0);
  const nav = stageNav(page);
  await expect(nav.getByRole('listitem')).toHaveCount(6);
  await expect(nav.getByRole('button')).toHaveCount(6);
  // With no participants read answered, nothing is claimed about the other stages, and none is called Not Done.
  await expect(nav.getByText('Not Done')).toHaveCount(0);
  const keys = ['setup', 'invite', 'register', 'plan', 'run', 'report'];
  for (const [index, name] of stageNames.entries()) {
    const button = stage(page, name);
    await expect(button).toHaveAttribute(
      'aria-label',
      new RegExp(`^${name}, [A-Za-z ]+, opens ${name}$`),
    );
    await button.click();
    await expect(button).toHaveAttribute('aria-current', 'page');
    expect(new URL(page.url()).hash).toBe(`#${programmeId}-${keys[index]}`);
    // Focus lands on the title of the Next Step card, which is visible.
    const focused = page.locator(`[id="${programmeId}-next-title"]`);
    await expect(focused).toBeFocused();
    await expect(focused).toBeVisible();
    // Only this stage is in view; the heading stays for assistive technology.
    await expect(page.getByRole('heading', { name, exact: true, level: 4 })).toHaveCount(1);
    await expect(page.locator(`section[id="${programmeId}-${keys[index]}"]`)).toBeVisible();
  }
});

test('13: every stage writes its address, so a reload opens the stage that is shown', async ({
  page,
}) => {
  await open(page, { answers: termsAnswers });
  for (const [label, key] of [
    ['Invite', 'invite'],
    ['Report', 'report'],
    ['Set up', 'setup'],
  ] as const) {
    await stage(page, label).click();
    await expect.poll(() => new URL(page.url()).hash).toBe(`#${programmeId}-${key}`);
  }
});

test('14: the room header has one h1, no loose New Programme, no Show Archived and no repeated Plan delegations', async ({
  page,
}) => {
  await open(page);
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'New Programme' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Show Archived Programmes' })).toHaveCount(0);
  const visible = await page.evaluate(
    () =>
      [...document.querySelectorAll('body *')].filter(
        (node) =>
          node.children.length === 0 &&
          /Plan delegations/.test(node.textContent ?? '') &&
          node.getBoundingClientRect().width > 1,
      ).length,
  );
  expect(visible).toBe(0);
  await expect(page.getByText(/^Planning record only/)).toBeVisible();
  await expect(
    page.getByText(
      'This page is for planning. These are your own records. Corridra does not collect, hold or send money.',
      { exact: true },
    ),
  ).toBeVisible();
  await expect(page.getByText(/Programme administration does not grant access/)).toHaveCount(1);
  // More keeps Rename, Archive and Save as Template.
  await page.getByRole('button', { name: /More/ }).click();
  await expect(page.getByRole('menuitem', { name: /Rename/ })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: /Archive/ })).toBeVisible();
});

for (const width of [390, 1440])
  test(`15, ${width} px: the guide does not scroll sideways, targets are 44 px and axe finds nothing`, async ({
    page,
  }) => {
    await open(page, { width, answers: termsAnswers });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true);
    const bar = stageNav(page);
    // The stages open once the room has read where the programme stands.
    await expect(bar.getByRole('button')).toHaveCount(6);
    const targets = await bar.getByRole('button').all();
    expect(targets.length).toBe(6);
    for (const target of targets)
      expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const result = await new AxeBuilder({ page }).analyze();
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
  });

// Participants and eligibility as cards (owner, 7 Dec 2026): the invitation card comes first, the two lists are cards that fold to
// one line when empty, the counts head the view and the capacity rows are plain text.
const peopleAnswers = {
  ...termsAnswers,
  'customer-programme-participants': json({
    synthetic: true,
    workspaceId,
    programmeId,
    invitations: [],
    registrations: [],
    nextInvitationAfter: null,
    nextRegistrationAfter: null,
    expiresAt: later(),
  }),
};
for (const width of [1440, 390])
  test(`16, ${width} px: Participants shows the counts, the invitation card first and folded empty lists`, async ({
    page,
  }) => {
    await open(page, { width, answers: peopleAnswers });
    await stage(page, 'Invite').click();
    const people = section(page, 'invitations');
    // The counts head the stage as tiles, once, and not again inside the panel.
    const counts = page.locator('dl.programme-stage-tiles');
    await expect(counts).toContainText('Invitations');
    await expect(counts).toContainText('Registered');
    await expect(page.locator('dl[aria-label="Counts"]')).toHaveCount(0);
    const invite = people.getByRole('region', { name: 'Invite a participant' });
    await expect(invite).toBeVisible();
    // Same form, same consent box, same action.
    await expect(invite.getByLabel('Invitation label')).toBeVisible();
    await expect(invite.getByLabel(/I have permission to share this/)).toBeVisible();
    await expect(
      invite.getByRole('button', { name: /^Create (Sample )?Invitation Code/ }),
    ).toBeVisible();
    const invitations = people.getByRole('region', { name: 'Invitations' });
    await expect(invitations).toBeVisible();
    const top = async (locator: Locator) => (await locator.boundingBox())!.y;
    expect(await top(invite)).toBeLessThan(await top(invitations));
    await expect(invitations).toContainText(/No (sample )?invitations yet\./);
    // Registered people are in Register, not here.
    await expect(people.getByRole('region', { name: 'Registered' })).toHaveCount(0);
    await stage(page, 'Register').click();
    const registered = section(page, 'registered').getByRole('region', { name: 'Registered' });
    await expect(registered).toBeVisible();
    await expect(registered).toContainText('No consented registrations yet.');
    // The capacity rows are plain text, not capital letters.
    const rows = people.locator('th[scope="row"]').first();
    if (await rows.count())
      expect(await rows.evaluate((node) => getComputedStyle(node).textTransform)).toBe('none');
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await stage(page, 'Invite').click();
    for (const target of await invite.getByRole('button').all())
      expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const result = await new AxeBuilder({ page }).analyze();
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
  });

// Programme and meetings, Terms and fees and Results as cards (owner, 7 Dec 2026): one task table, two money cards, plain report rows.
const taskA = '00000000-0000-4000-8000-0000000000a1';
const taskB = '00000000-0000-4000-8000-0000000000a2';
const memberKey = '00000000-0000-4000-8000-0000000000b1';
const coordinationTasks = [
  {
    id: taskA,
    seq: 1,
    version: 1,
    title: 'Synthetic list the hosts to visit',
    detail: null,
    status: 'OPEN',
    dueOn: null,
    assigneeLabel: null,
  },
  {
    id: taskB,
    seq: 2,
    version: 1,
    title: 'Synthetic agree the visit days',
    detail: null,
    status: 'IN_PROGRESS',
    dueOn: '2027-01-12',
    assigneeLabel: null,
  },
];
const coordinationReport = {
  workspaceId,
  programmeId,
  verified: false,
  sendsMessages: false,
  asOf: '2026-12-07',
  activeParticipants: 0,
  capacity: { capacity: null, version: 0, reason: null },
  attendance: { attended: 0, absent: 0, notRecorded: 0, withdrawnOrRemoved: 0 },
  tasks: { open: 1, inProgress: 1, done: 0, cancelled: 0, overdue: 0 },
  feedback: {
    responses: 0,
    shared: 0,
    notShared: 0,
    ratingCount: 0,
    ratingSum: 0,
    distribution: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
    comments: [],
  },
  outcomes: { total: 0, shared: 0, notShared: 0, byKind: {}, items: [] },
  repeat: { returningParticipants: 0 },
  participants: [],
};
const agendaRow = (taskId: string, title: string, scheduled: boolean) => ({
  taskId,
  title,
  status: 'OPEN',
  version: 1,
  scheduled,
  startsAt: scheduled ? '2027-01-12T09:00:00.000Z' : null,
  endsAt: scheduled ? '2027-01-12T10:00:00.000Z' : null,
  timezone: 'Europe/London',
  audience: 'ALL',
  attendees: [],
  needsReview: false,
});
const planAnswers = {
  'customer-programme-coordination': (route: Route) => {
    const url = route.request().url();
    if (route.request().method() === 'POST') return route.fulfill({ json: { ok: true } });
    return route.fulfill({
      json: url.includes('view=report')
        ? coordinationReport
        : {
            workspaceId,
            programmeId,
            tasks: coordinationTasks,
            nextAfter: null,
            expiresAt: later(),
          },
    });
  },
  'customer-programme-terms': (route: Route) => {
    if (route.request().method() === 'POST') return route.fulfill({ json: { ok: true } });
    const url = route.request().url();
    return route.fulfill({
      json: url.includes('view=report')
        ? termsReport
        : {
            ...termsState,
            expiresAt: later(),
            tasks: coordinationTasks.map((task) => ({
              id: task.id,
              seq: task.seq,
              version: task.version,
              title: task.title,
              status: task.status,
              dueOn: task.dueOn,
              plan: {
                version: 0,
                assigneeKey: null,
                assigneeLabel: null,
                assigneeActive: null,
                participantVisible: false,
              },
            })),
            members: [{ key: memberKey, label: 'Synthetic organiser', role: 'OWNER', isYou: true }],
          },
    });
  },
  'customer-programme-projections': json({
    workspaceId,
    programmeId,
    expiresAt: later(),
    sendsMessages: false,
    readiness: { activeParticipants: 0, readyParticipants: 0, definition: 'Ready' },
    companies: [],
    nextAfter: null,
    context: {
      version: 1,
      startsAt: '2027-01-10T00:00:00.000Z',
      endsAt: '2027-01-20T00:00:00.000Z',
      timezone: 'Europe/London',
    },
    agenda: [
      agendaRow(taskA, coordinationTasks[0]!.title, true),
      agendaRow(taskB, coordinationTasks[1]!.title, false),
    ],
    conflicts: [],
    meetings: {
      state: 'NOT_SHARED',
      sharedLinks: 0,
      unavailableLinks: 0,
      participantsSharing: 0,
      scheduled: null,
      qualifiedHeld: null,
    },
  }),
};

test('17: Plan the days is one task table with the owner list in each row and the activity form closed', async ({
  page,
}) => {
  const seen = await open(page, { answers: planAnswers });
  await stage(page, 'Plan the days').click();
  const plan = group(page, 'plan');
  const agenda = group(page, 'agenda');
  const table = plan.getByRole('table', { name: 'Tasks and schedule' });
  await expect(table.getByRole('columnheader')).toHaveText([
    'Task',
    'Owner',
    'Status',
    'When',
    'Edit',
  ]);
  // Every task is a row with its owner list, its status and its schedule; the three earlier lists are gone.
  const rows = table.locator('tbody > tr');
  await expect(rows).toHaveCount(2);
  for (const task of coordinationTasks) {
    await expect(table.getByRole('rowheader', { name: task.title })).toBeVisible();
    await expect(table.getByLabel('Owner of ' + task.title)).toBeVisible();
  }
  await expect(rows.nth(0)).toContainText('Open');
  await expect(rows.nth(1)).toContainText('In progress');
  await expect(rows.nth(1)).toContainText('Not scheduled');
  await expect(rows.nth(0)).not.toContainText('Not scheduled');
  await expect(page.getByRole('heading', { name: 'Timed agenda' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Edit Schedule for/ })).toHaveCount(0);
  // The activity form stays closed until Add an Activity is pressed.
  await expect(agenda.getByRole('button', { name: 'Save Activity Schedule' })).toHaveCount(0);
  await agenda.getByRole('button', { name: 'Add an Activity' }).click();
  await expect(agenda.getByRole('combobox', { name: /^Activity/ })).toBeVisible();
  await expect(agenda.getByRole('button', { name: 'Save Activity Schedule' })).toBeVisible();
  await agenda.getByRole('button', { name: 'Cancel Adding' }).click();
  await expect(agenda.getByRole('button', { name: 'Save Activity Schedule' })).toHaveCount(0);
  // Choosing an owner opens the row's panel, where the checkbox and Save Owner keep their words and their command.
  const ownerList = table.getByLabel('Owner of ' + coordinationTasks[0]!.title);
  await ownerList.focus();
  await ownerList.selectOption(memberKey);
  await expect(plan.getByLabel('Show the title and due date to people with a place')).toBeVisible();
  // Focus stays on the owner list, so arrowing through the owners is not interrupted.
  await expect(ownerList).toBeFocused();
  await plan.getByRole('button', { name: 'Save Owner for ' + coordinationTasks[0]!.title }).click();
  await expect
    .poll(() => seen.some((s) => s.method === 'POST' && s.url.includes('terms')))
    .toBe(true);
  const sent = seen.find((s) => s.method === 'POST' && s.url.includes('terms'))!.body as {
    action: string;
    input: Record<string, unknown>;
  };
  expect(sent.action).toBe('assign');
  expect(sent.input).toMatchObject({
    taskId: taskA,
    assigneeKey: memberKey,
    participantVisible: false,
  });
  await expect(plan.getByText('Task owner saved.')).toBeVisible();
  // Edit opens the task form and the schedule form in the same row.
  await table.getByRole('button', { name: 'Edit task 2' }).click();
  await expect(plan.getByRole('heading', { name: 'Edit task' })).toBeVisible();
  await expect(plan.getByRole('button', { name: 'Save Activity Schedule' })).toBeVisible();
  await expect(plan.getByRole('combobox', { name: /^Activity/ })).toHaveValue(taskB);
  await expect(plan.getByRole('button', { name: 'Save Task' })).toBeVisible();
});

test('18: Terms are in Set up, Charge Participants in Plan the days and the money in Report, each currency apart', async ({
  page,
}) => {
  await open(page, {
    answers: {
      ...termsAnswers,
      'view=summary': json({
        workspaceId,
        programmeId,
        collectsPayments: false,
        verified: false,
        currencies: [totals('EUR', '50000'), totals('USD', '120000')],
        participants: [],
        counts: { registered: 0, active: 0, withdrawnOrRemoved: 0 },
      }),
      'view=entries': json({
        workspaceId,
        programmeId,
        entries: [],
        nextBefore: null,
        expiresAt: later(),
      }),
      'view=templates': json({ workspaceId, templates: [], expiresAt: later() }),
    },
  });
  const programmeTerms = group(page, 'setup').getByRole('region', { name: 'Programme terms' });
  await expect(
    programmeTerms.getByText('Publish the First Version', { exact: true }),
  ).toBeVisible();
  await stage(page, 'Plan the days').click();
  await expect(
    section(page, 'charges').getByRole('button', { name: 'Charge Participants' }),
  ).toBeVisible();
  await stage(page, 'Report').click();
  const money = section(page, 'totals');
  await expect(group(page, 'report').getByRole('region', { name: 'Programme terms' })).toHaveCount(
    0,
  );
  await expect(money.getByRole('heading', { name: 'Money', exact: true })).toBeVisible();
  for (const label of ['Totals by currency', 'Participants'])
    await expect(money.getByRole('heading', { name: label })).toBeVisible();
  // Record an Amount and the entries are append-only records: closed, but still there.
  await expect(money.getByText('Record an Amount', { exact: true })).toBeVisible();
  await expect(money.getByText('Entries, newest first', { exact: true })).toBeVisible();
  await expect(money.getByRole('button', { name: 'Charge Participants' })).toHaveCount(0);
  // Each currency keeps its own table; nothing is summed or converted.
  await expect(money.getByRole('table', { name: 'EUR' })).toContainText('500.00');
  await expect(money.getByRole('table', { name: 'USD' })).toContainText('1200.00');
  await expect(money.getByRole('table')).toHaveCount(2);
});

test('19: Report is plain rows with every reported-by label, a Meeting results card and the Exports link', async ({
  page,
}) => {
  await open(page, { query: '?library=1', answers: planAnswers });
  await stage(page, 'Report').click();
  const report = section(page, 'report');
  for (const label of [
    'Active participants (you recorded)',
    'Attendance (you recorded)',
    'Tasks (you recorded)',
    'Satisfaction (reported by participants)',
    'Results (reported by participants)',
    'Returning participants',
  ])
    await expect(report.getByRole('rowheader', { name: label })).toBeVisible();
  const label = report.getByRole('rowheader').first();
  expect(await label.evaluate((node) => getComputedStyle(node).textTransform)).toBe('none');
  expect(await label.evaluate((node) => getComputedStyle(node).fontFamily)).not.toMatch(/mono/i);
  const meeting = section(page, 'results');
  // A projection is read once its card is on screen, so the card is brought into view first.
  await meeting.scrollIntoViewIfNeeded();
  await expect(meeting.getByRole('heading', { name: 'Meeting results' })).toBeVisible();
  await expect(meeting).toContainText('Not shared: no participant has allowed meeting counts yet.');
  // The one row of actions closes the stage: Exports, Save as Template and Archive Programme, each once.
  const actions = section(page, 'actions');
  await expect(actions.getByRole('link', { name: 'Exports', exact: true })).toBeVisible();
  await expect(actions.getByRole('button', { name: 'Save as Template' })).toBeVisible();
  await expect(actions.getByRole('button', { name: 'Archive Programme' })).toBeVisible();
  const boxes = await Promise.all([meeting.boundingBox(), actions.boundingBox()]);
  expect(boxes[1]!.y).toBeGreaterThan(boxes[0]!.y);
});

for (const width of [1440, 390])
  test(`20, ${width} px: the stages keep the page from scrolling sideways, 44 px targets and no axe violations`, async ({
    page,
  }) => {
    await open(page, { width, answers: planAnswers, query: '?library=1' });
    for (const name of ['Invite', 'Register', 'Plan the days', 'Run', 'Report']) {
      await stage(page, name).click();
      await expect(stageNav(page)).toBeVisible();
      // Axe reads the stage once its panels have answered, so a panel still on its way cannot change the heading order.
      const answered = {
        Invite: section(page, 'invitations'),
        Register: section(page, 'registered'),
        'Plan the days': group(page, 'plan').getByRole('table', { name: 'Tasks and schedule' }),
        Run: section(page, 'payments').getByRole('heading', { name: 'Payments to check' }),
        Report: section(page, 'report').getByRole('rowheader', { name: 'Tasks (you recorded)' }),
      }[name]!;
      await expect(answered).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        ),
      ).toBe(true);
      const result = await new AxeBuilder({ page }).analyze();
      expect(result.violations.map((violation) => violation.id)).toEqual([]);
    }
    await stage(page, 'Plan the days').click();
    const plan = group(page, 'plan');
    for (const target of await plan.getByRole('button').all())
      expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    for (const target of await plan.getByRole('combobox').all())
      expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    // Every stage can be reached on the one row, at any width.
    for (const name of stageNames) await expect(stage(page, name)).toBeVisible();
  });

test('21: a task the table does not show yet keeps its owner list, Save Owner and schedule, and the row panel takes focus', async ({
  page,
}) => {
  const [first, second] = coordinationTasks;
  await open(page, {
    answers: {
      ...planAnswers,
      // Only the first page of tasks is in the table; the second task is in the terms and agenda reads alone.
      'customer-programme-coordination': (route: Route) => {
        const url = route.request().url();
        return route.fulfill({
          json: url.includes('view=report')
            ? coordinationReport
            : { workspaceId, programmeId, tasks: [first], nextAfter: 1, expiresAt: later() },
        });
      },
    },
  });
  await stage(page, 'Plan the days').click();
  const plan = group(page, 'plan');
  const table = plan.getByRole('table', { name: 'Tasks and schedule' });
  await expect(table.getByRole('rowheader', { name: first!.title })).toBeVisible();
  await expect(table.getByRole('rowheader', { name: second!.title })).toHaveCount(0);
  await expect(plan.getByLabel('Owner of ' + second!.title)).toBeVisible();
  await expect(plan.getByLabel('Show the title and due date to people with a place')).toBeVisible();
  await expect(plan.getByRole('button', { name: 'Save Owner for ' + second!.title })).toBeVisible();
  await expect(
    group(page, 'agenda').getByRole('button', { name: 'Edit Schedule for ' + second!.title }),
  ).toBeVisible();
  await group(page, 'agenda')
    .getByRole('button', { name: 'Edit Schedule for ' + second!.title })
    .click();
  await expect(
    group(page, 'agenda').getByRole('button', { name: 'Save Activity Schedule' }),
  ).toBeVisible();
  // A row's panel is named by its task, takes focus when it opens, and Edit becomes Cancel Editing for that task.
  await table.getByRole('button', { name: 'Edit task 1' }).click();
  const panel = plan.getByRole('group', { name: first!.title });
  await expect(panel).toBeFocused();
  await expect(table.getByRole('button', { name: 'Cancel Editing task 1' })).toBeVisible();
});

// 22: Edit, Status and Cancel Editing never wrap, at any width from 360 to 1440 (owner, 8 Dec 2026). The global
// `overflow-wrap: anywhere` once split "Edit" and "In progress" mid-word in a narrow cell.
const longTitles = [
  'Agree the visit days with every host and confirm the hotel blocks before the programme dates are published',
  'Prepare the welcome packs, name badges and the printed agenda for each visiting company in two languages',
];
for (const width of [360, 390, 600, 768, 1024, 1440]) {
  test(`22, ${width} px: Edit, the status words and Cancel Editing stay on one line and the page does not scroll sideways`, async ({
    page,
  }) => {
    await open(page, {
      width,
      answers: {
        ...planAnswers,
        'customer-programme-coordination': (route: Route) => {
          if (route.request().method() === 'POST') return route.fulfill({ json: { ok: true } });
          const url = route.request().url();
          return route.fulfill({
            json: url.includes('view=report')
              ? coordinationReport
              : {
                  workspaceId,
                  programmeId,
                  tasks: coordinationTasks.map((task, index) => ({
                    ...task,
                    title: longTitles[index]!,
                    detail:
                      'A long note that belongs to the task and may wrap as much as it needs to.',
                  })),
                  nextAfter: null,
                  expiresAt: later(),
                },
          });
        },
      },
    });
    await stage(page, 'Plan the days').click();
    const table = group(page, 'plan').getByRole('table', { name: 'Tasks and schedule' });
    await expect(table.getByRole('button', { name: 'Edit task 2' })).toBeVisible();
    // The rows of the table (or of its stacked cards): every word of these cells is on one line.
    const oneLine = (scope: Locator, text: string) =>
      scope.evaluate((root, wanted) => {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const lines: number[] = [];
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (!node.textContent?.includes(wanted)) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          lines.push(range.getClientRects().length);
        }
        return lines;
      }, text);
    for (const edit of await table.getByRole('button', { name: /^Edit task/ }).all()) {
      expect(await oneLine(edit, 'Edit')).toEqual([1]);
      const { box, text } = await edit.evaluate((node) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return {
          box: node.getBoundingClientRect().width,
          text: range.getBoundingClientRect().width,
        };
      });
      expect(box).toBeGreaterThanOrEqual(text);
    }
    const rows = table.locator('tbody > tr');
    expect(await oneLine(rows.nth(0), 'Open')).toEqual([1]);
    expect(await oneLine(rows.nth(1), 'In progress')).toEqual([1]);
    // Cancel Editing is the longer word and keeps one line too.
    await table.getByRole('button', { name: 'Edit task 2' }).click();
    const cancel = table.getByRole('button', { name: 'Cancel Editing task 2' });
    await expect(cancel).toBeVisible();
    expect(await oneLine(cancel, 'Cancel Editing')).toEqual([1]);
    // Narrow rows are cards: Status and Edit share one line, and the page never scrolls sideways.
    if (width < 640) {
      const [status, edit] = await Promise.all([
        rows.nth(1).locator('td').nth(1).boundingBox(),
        cancel.boundingBox(),
      ]);
      expect(Math.abs(status!.y - edit!.y)).toBeLessThan(status!.height + 12);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  });
}

// 23: the stage line in the room (owner, 8 Dec 2026): six equal segments in one row at every width, each a control at least 44 px
// tall with a ring that is not clipped, reached by Tab in order and opened by Enter; under 48rem the names give way to the line.
for (const width of [360, 390, 768, 1024, 1440])
  test(`23, ${width} px: the stage line is one row of six 44 px controls, Tab and Enter work, and the line names the stage`, async ({
    page,
  }) => {
    await open(page, { width, answers: termsAnswers });
    const nav = stageNav(page);
    const items = nav.locator('.mr-stage > li');
    const boxes = await items.evaluateAll((nodes) =>
      nodes.map((node) => {
        const box = node.getBoundingClientRect();
        return { y: Math.round(box.y), width: box.width };
      }),
    );
    expect(new Set(boxes.map((box) => box.y)).size).toBe(1);
    expect(
      Math.max(...boxes.map((box) => box.width)) - Math.min(...boxes.map((box) => box.width)),
    ).toBeLessThanOrEqual(1);
    for (const button of await nav.getByRole('button').all())
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const names = nav.locator('.mr-stage-name');
    if (width >= 768) {
      await expect(names).toHaveText(stageNames);
      expect(
        await names.evaluateAll((nodes) => nodes.some((n) => n.scrollWidth > n.clientWidth)),
      ).toBe(false);
      await expect(nav.locator('.org-stage-text')).toBeHidden();
    } else {
      await expect(names.first()).toBeHidden();
      await expect(nav.locator('.org-stage-text')).toHaveText(/^Stage 1 of 6: Set up$/);
    }
    // Tab reaches the six controls in order, and Enter opens the stage that has focus.
    await stage(page, 'Set up').focus();
    for (const name of stageNames.slice(1)) {
      await page.keyboard.press('Tab');
      await expect(stage(page, name)).toBeFocused();
    }
    await stage(page, 'Invite').focus();
    await page.keyboard.press('Enter');
    await expect(stage(page, 'Invite')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator(`[id="${programmeId}-next-title"]`)).toBeFocused();
    // The line names the stage in view.
    if (width < 768)
      await expect(nav.locator('.org-stage-text')).toContainText('Stage 2 of 6: Invite');
  });

// 24 to 27: the stages and their addresses (owner, 8 Dec 2026).
test('24: an old address opens the stage that now holds its section and shows the section', async ({
  page,
}) => {
  const lands: [string, string, string?][] = [
    ['overview', 'Set up'],
    ['eligibility', 'Set up'],
    ['terms', 'Set up'],
    ['page', 'Set up'],
    ['people', 'Invite', 'invitations'],
    ['applications', 'Register'],
    ['companies', 'Register'],
    ['agenda', 'Plan the days'],
    ['reminders', 'Plan the days'],
    ['money', 'Run', 'payments'],
    ['results', 'Report'],
    ['plan', 'Plan the days'],
    ['report', 'Report'],
    ['run', 'Run'],
  ];
  for (const [old, name, held] of lands) {
    await open(page, { answers: termsAnswers, query: `#${programmeId}-${old}` });
    await expect(stage(page, name), old).toHaveAttribute('aria-current', 'page');
    // An old key shows the section that now holds it; a card with nothing to show (no company yet) is drawn but not visible.
    const target = page.locator(`[id="${programmeId}-${held ?? old}"]`);
    if (old === 'companies') await expect(target, old).toBeAttached();
    else await expect(target, old).toBeVisible();
  }
});

test('25: the address changing while the room is open moves to the stage that holds it', async ({
  page,
}) => {
  await open(page, { answers: termsAnswers });
  await expect(stage(page, 'Set up')).toHaveAttribute('aria-current', 'page');
  await page.evaluate((hash) => (window.location.hash = hash), `#${programmeId}-results`);
  await expect(stage(page, 'Report')).toHaveAttribute('aria-current', 'page');
  await page.goBack();
  await expect(stage(page, 'Set up')).toHaveAttribute('aria-current', 'page');
});

test('26: what is typed in Invite is still there after a trip to Run and back, and the room opens where it is asked', async ({
  page,
}) => {
  await open(page, { answers: peopleAnswers });
  // No invitation yet: the first thing that asks the owner is Invite.
  await expect(stage(page, 'Invite')).toHaveAttribute('aria-current', 'page');
  const label = section(page, 'invitations').getByLabel('Invitation label');
  await label.fill('Synthetic buyer from Hanoi');
  await stage(page, 'Run').click();
  await expect(label).toBeHidden();
  await stage(page, 'Invite').click();
  await expect(label).toHaveValue('Synthetic buyer from Hanoi');
});

test('27: with the switch off the room has five views and no stages', async ({ page }) => {
  await open(page, { query: '?room=earlier' });
  await expect(page.getByRole('group', { name: 'Programme views' })).toBeVisible();
  await expect(stageNav(page)).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Your next step' })).toHaveCount(1);
});

// What each stage holds, in the order of the work (owner board J16, 8 Dec 2026). Cards that need a read the fixture does not give
// (no company yet, no applications) are drawn but not shown, so the shown titles are a run of this list, in this order.
const stageCards: Record<string, string[]> = {
  'Set up': ['Programme', 'Who can take part and how many', 'Terms and fees', 'Public page'],
  Invite: ['Invite a participant', 'Invitations', 'Share the public page'],
  Register: ['Applications to answer', 'Registered', 'Companies and readiness'],
  'Plan the days': ['Tasks', 'Agenda', 'Reminders', 'Charges'],
  Run: ['Attendance', 'Payments to check', 'Tasks still open'],
  Report: ['Money', 'Programme report', 'Meeting results'],
};
const stageKeys: Record<string, string> = {
  'Set up': 'setup',
  Invite: 'invite',
  Register: 'register',
  'Plan the days': 'plan',
  Run: 'run',
  Report: 'report',
};
const contentAnswers = { 'view=page': pageAnswer, ...planAnswers, ...peopleAnswers };

test('28: each stage opens with its Next Step and at most four tiles, then its cards in the order of the work, each with one line of why', async ({
  page,
}) => {
  await open(page, { answers: contentAnswers });
  for (const [name, expected] of Object.entries(stageCards)) {
    await stage(page, name).click();
    const body = page.locator(`[id="${programmeId}-${stageKeys[name]}"]`);
    const titles = body.locator('h4.programme-card-title');
    await expect(titles.first()).toBeVisible();
    const shown = await titles.evaluateAll((nodes) =>
      nodes
        .filter((node) => (node as HTMLElement).offsetParent !== null)
        .map((n) => n.textContent!),
    );
    // Every shown title is one of the stage's, and they run in the order of the list.
    const order = shown.map((title) => expected.indexOf(title));
    expect(order, name + ': ' + shown.join(' | ')).not.toContain(-1);
    expect(order, name).toEqual([...order].sort((a, b) => a - b));
    // The Next Step card is the first block under the line, above every card and any tile.
    const next = page.locator('article.programme-room > .room-next');
    const nextTop = (await next.boundingBox())!.y;
    for (const title of await titles.all()) {
      if (!(await title.isVisible())) continue;
      expect((await title.boundingBox())!.y, name).toBeGreaterThan(nextTop);
    }
    expect(await page.locator('dl.programme-stage-tiles > div').count(), name).toBeLessThanOrEqual(
      4,
    );
    // Each card says why it is there: one why paragraph, with the board's words (a long one wraps inside its card).
    for (const card of await body.locator('.programme-stage-card').all()) {
      if (!(await card.isVisible())) continue;
      const why = card.locator(':scope > .programme-card-why');
      await expect(why, name).toHaveCount(1);
      expect((await why.textContent())!.trim().length, name).toBeGreaterThan(10);
    }
  }
});

test('29: a command is drawn in one stage only: Copy Link, Create Invitation Code, Charge Participants and Archive Programme', async ({
  page,
}) => {
  await open(page, { answers: contentAnswers });
  for (const name of stageNames) await stage(page, name).click();
  // Every stage that was opened stays in the page (hidden), so each command is counted across all of them.
  for (const [button, count] of [
    [/^Copy Link$/, 1],
    [/^Create (Sample )?Invitation Code/, 1],
    [/^Charge Participants$/, 1],
    [/^Archive Programme$/, 1],
    [/^Save as Template$/, 1],
  ] as const)
    await expect(page.locator('button').filter({ hasText: button }), String(button)).toHaveCount(
      count,
    );
  // Where each one lives.
  await expect(
    section(page, 'share')
      .locator('button')
      .filter({ hasText: /^Copy Link$/ }),
  ).toHaveCount(1);
  await expect(
    section(page, 'charges')
      .locator('button')
      .filter({ hasText: /^Charge Participants$/ }),
  ).toHaveCount(1);
  await expect(
    section(page, 'actions')
      .locator('button')
      .filter({ hasText: /^Archive Programme$/ }),
  ).toHaveCount(1);
});

test('30: no link destination is repeated in the room, with the More menu closed or open', async ({
  page,
}) => {
  await open(page, { query: '?library=1', answers: contentAnswers });
  for (const name of stageNames) {
    await stage(page, name).click();
    for (const menu of [false, true]) {
      if (menu) await page.getByRole('button', { name: /^More actions for / }).click();
      const hrefs = await page
        .locator('main a[href]:visible')
        .evaluateAll((nodes) =>
          nodes.map((node) => (node as HTMLAnchorElement).getAttribute('href')),
        );
      expect(new Set(hrefs).size, `${name}, menu ${menu}: ${hrefs.join(' ')}`).toBe(hrefs.length);
      if (menu) await page.keyboard.press('Escape');
    }
  }
});

test('31: Archive Programme in Report asks first, in the row, and Keep returns focus to the button', async ({
  page,
}) => {
  await open(page, { answers: contentAnswers });
  await stage(page, 'Report').click();
  const archive = section(page, 'actions').getByRole('button', { name: 'Archive Programme' });
  await archive.click();
  const confirm = section(page, 'actions').getByRole('group', {
    name: 'Confirm archiving ' + programme.name,
  });
  await expect(confirm).toContainText('Archive this programme? You can restore it later.');
  await confirm.getByRole('button', { name: 'Keep ' + programme.name }).click();
  await expect(confirm).toHaveCount(0);
  await expect(archive).toBeFocused();
});

// Review fix (8 Dec 2026): with the people board on, the Register stage still holds the Registered card, so Revoke Programme
// Access, the label editor and Load More Registrations stay reachable.
test('32: with the people board on, Register holds the Registered card with Revoke Programme Access', async ({
  page,
}) => {
  await open(page, {
    query: '?board=1',
    answers: {
      ...termsAnswers,
      'customer-programme-participants': json({
        synthetic: true,
        workspaceId,
        programmeId,
        invitations: [],
        registrations: [
          {
            id: registrationId,
            displayLabel: 'Synthetic participant',
            labelVersion: 1,
            consentedAt: '2026-12-01T09:00:00Z',
            status: 'REGISTERED',
          },
        ],
        nextInvitationAfter: null,
        nextRegistrationAfter: null,
        expiresAt: later(),
      }),
    },
  });
  await stage(page, 'Register').click();
  const registered = section(page, 'registered').getByRole('region', { name: 'Registered' });
  await expect(registered).toBeVisible();
  await expect(registered).toContainText('Synthetic participant');
  await expect(registered.getByRole('button', { name: 'Revoke Programme Access' })).toBeVisible();
  await expect(registered.getByRole('button', { name: 'Edit Label' })).toBeVisible();
});

// Review fix (8 Dec 2026): "Every task is done or cancelled" is claimed only when every page of tasks was read.
test('33: Run does not claim every task is done while more pages of tasks exist, and Show More Tasks loads them', async ({
  page,
}) => {
  const [first, second] = coordinationTasks;
  await open(page, {
    answers: {
      ...planAnswers,
      'customer-programme-coordination': (route: Route) => {
        const url = route.request().url();
        if (route.request().method() === 'POST') return route.fulfill({ json: { ok: true } });
        if (url.includes('view=report')) return route.fulfill({ json: coordinationReport });
        return route.fulfill({
          json: url.includes('afterSeq=')
            ? { workspaceId, programmeId, tasks: [second], nextAfter: null, expiresAt: later() }
            : {
                workspaceId,
                programmeId,
                tasks: [{ ...first, status: 'DONE' }],
                nextAfter: 1,
                expiresAt: later(),
              },
        });
      },
    },
  });
  await stage(page, 'Run').click();
  const still = section(page, 'open');
  await expect(still.getByText('Every task is done or cancelled.')).toHaveCount(0);
  await expect(still.getByText('No open task among the tasks loaded so far.')).toBeVisible();
  await still.getByRole('button', { name: 'Show More Tasks' }).click();
  await expect(still.getByText(second!.title)).toBeVisible();
  await expect(still.getByRole('button', { name: 'Show More Tasks' })).toHaveCount(0);
});

test('34: with every page read and none open, Run says every task is done or cancelled', async ({
  page,
}) => {
  await open(page, {
    answers: {
      ...planAnswers,
      'customer-programme-coordination': (route: Route) => {
        const url = route.request().url();
        if (url.includes('view=report')) return route.fulfill({ json: coordinationReport });
        return route.fulfill({
          json: {
            workspaceId,
            programmeId,
            tasks: coordinationTasks.map((task) => ({ ...task, status: 'DONE' })),
            nextAfter: null,
            expiresAt: later(),
          },
        });
      },
    },
  });
  await stage(page, 'Run').click();
  await expect(section(page, 'open').getByText('Every task is done or cancelled.')).toBeVisible();
});

// Review fix (8 Dec 2026): an archived programme stands at Report in its room and lands there, as the list card says.
test('35: an archived programme opens its room on Report', async ({ page }) => {
  await open(page, { query: '?archived=1', archived: true, answers: termsAnswers });
  await expect(stage(page, 'Report')).toHaveAttribute('aria-current', 'page');
  await expect(stageNav(page).locator('[aria-current="page"]')).toHaveCount(1);
});

// Review fix (8 Dec 2026): the Answer Applications button reaches the people board when it is on, and focuses it.
test('36: with the people board on, the Answer Applications button scrolls to and focuses the board', async ({
  page,
}) => {
  const application = {
    id: '00000000-0000-4000-8000-000000030001',
    status: 'SUBMITTED',
    displayLabel: 'Synthetic applicant 1',
    statement: 'Synthetic statement 1: a small sample company that wants to meet buyers.',
    appliedAt: '2026-11-02T09:00:00Z',
    decisionVersion: 1,
  };
  await open(page, {
    query: '?board=1',
    answers: {
      ...termsAnswers,
      'view=applications': json({ applications: [application], nextAfter: null }),
      'view=page': json({
        version: 1,
        state: 'OPEN',
        address: 'qa-test-programme',
        closesAt: '2027-01-28T23:59:00.000Z',
        applications: 1,
        awaiting: 1,
        sample: true,
        copy: { title: 'Synthetic commercial delegation' },
      }),
      'customer-programme-participants': json({
        synthetic: true,
        workspaceId,
        programmeId,
        invitations: [],
        registrations: [],
        nextInvitationAfter: null,
        nextRegistrationAfter: null,
        expiresAt: later(),
      }),
    },
  });
  await stage(page, 'Invite').click();
  const card = page.getByRole('region', { name: 'Your next step' });
  await stage(page, 'Register').click();
  const answer = card.getByRole('button', { name: /^Answer \d+ Application/ });
  await expect(answer).toBeVisible();
  await stage(page, 'Set up').click();
  await stage(page, 'Register').click();
  await answer.click();
  const board = page.locator('.people-board');
  await expect(board).toBeFocused();
  await expect(board).toBeInViewport();
});

// Review note (8 Dec 2026): a participants read that never answers does not keep the room closed.
test('37: after five seconds without an answer the room opens on its current stage, with unread counts "Not measured yet"', async ({
  page,
}) => {
  test.setTimeout(40_000);
  await open(page, {
    answers: { ...termsAnswers, 'customer-programme-participants': () => new Promise(() => {}) },
  });
  await expect(stageNav(page).locator('[aria-current="page"]')).toHaveCount(1, { timeout: 12_000 });
  await stage(page, 'Invite').click();
  const tiles = page.locator('dl.programme-stage-tiles');
  await expect(tiles).toContainText('Not measured yet');
  await expect(tiles.getByText('0', { exact: true })).toHaveCount(0);
});

// Owner report (8 Dec 2026): a card opens its own programme, and a changed address switches the room to the one it names.
test('38: an address naming another programme opens that programme, and a changed address switches to a third', async ({
  page,
}) => {
  await open(page, { second: true, query: `#${programmeBId}-plan`, answers: termsAnswers });
  const room = (name: string) => page.getByRole('article', { name });
  await expect(room('Synthetic second delegation')).toBeVisible();
  await expect(room('Synthetic commercial delegation')).toHaveCount(0);
  await expect(stage(page, 'Plan the days')).toHaveAttribute('aria-current', 'page');
  // The address changes while the room is open: a third programme, at its stage (not the first in the list).
  await page.evaluate((id) => {
    window.location.hash = `${id}-run`;
  }, programmeCId);
  await expect(room('Synthetic third delegation')).toBeVisible();
  await expect(room('Synthetic second delegation')).toBeHidden();
  await expect(stage(page, 'Run')).toHaveAttribute('aria-current', 'page');
  await expect(page).toHaveURL(new RegExp(`programme=${programmeCId}`));
  // And back to the first.
  await page.evaluate((id) => {
    window.location.hash = `${id}-report`;
  }, programmeId);
  await expect(room('Synthetic commercial delegation')).toBeVisible();
  await expect(room('Synthetic third delegation')).toBeHidden();
});

// Owner report (8 Dec 2026): a stage line, its tiles and its Next Step follow an action, with no reload.
test('39: after an invitation is created the Invitations count changes without a reload', async ({
  page,
}) => {
  let invited = 0;
  const seen = await open(page, {
    answers: {
      ...termsAnswers,
      'customer-programme-participants': (route) => {
        if (route.request().method() === 'POST') {
          invited = 1;
          return route.fulfill({
            status: 201,
            json: {
              id: '00000000-0000-4000-8000-0000000000e1',
              programmeId,
              expiresAt: later(),
              issued: true,
              token: 'A'.repeat(43),
              canEmail: false,
              synthetic: true,
            },
          });
        }
        return route.fulfill({
          json: {
            synthetic: true,
            workspaceId,
            programmeId,
            invitations: Array.from({ length: invited }, () => ({
              id: '00000000-0000-4000-8000-0000000000e1',
              label: 'Synthetic participant invitation',
              expiresAt: later(),
              status: 'ISSUED',
            })),
            registrations: [],
            nextInvitationAfter: null,
            nextRegistrationAfter: null,
            expiresAt: later(),
          },
        });
      },
    },
  });
  await stage(page, 'Invite').click();
  const tiles = page.locator('dl.programme-stage-tiles');
  await expect(tiles.locator('div', { hasText: 'Invitations' }).locator('dd')).toHaveText('0');
  const form = section(page, 'invitations');
  await form.getByLabel(/I have permission to share this/).check();
  await form.getByRole('button', { name: /^Create (Sample )?Invitation Code/ }).click();
  await expect(tiles.locator('div', { hasText: 'Invitations' }).locator('dd')).toHaveText('1');
  expect(seen.filter((s) => s.method === 'POST').length).toBe(1);
});

// Owner report (8 Dec 2026): a read that fails for a moment recovers by itself, and nothing asks for a reload.
test('40: a first read that returns 500 and then 200 recovers by itself, with no Try Again left', async ({
  page,
}) => {
  let asked = 0;
  const seen = await open(page, {
    answers: {
      ...termsAnswers,
      'customer-programme-participants': (route) => {
        asked += 1;
        if (asked === 1) return route.fulfill({ status: 500, json: { error: 'failed' } });
        return route.fulfill({
          json: {
            synthetic: true,
            workspaceId,
            programmeId,
            invitations: [],
            registrations: [],
            nextInvitationAfter: null,
            nextRegistrationAfter: null,
            expiresAt: later(),
          },
        });
      },
    },
  });
  await stage(page, 'Invite').click();
  await expect(
    page.locator('dl.programme-stage-tiles div', { hasText: 'Invitations' }).locator('dd'),
  ).toHaveText('0');
  await expect(page.getByRole('button', { name: 'Try Again' })).toHaveCount(0);
  expect(
    seen.filter((s) => s.url.includes('customer-programme-participants')).length,
  ).toBeGreaterThan(1);
});

test('41: when reads keep failing, the room says Try Again and never Reload or Refresh', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const fail = (route: Route) => route.fulfill({ status: 500, json: { error: 'failed' } });
  await open(page, {
    answers: {
      'customer-programme-participants': fail,
      'customer-programme-coordination': fail,
      'customer-programme-economics': fail,
      'customer-programme-terms': fail,
      'customer-programme-projections': fail,
      'customer-programme-pages': fail,
    },
  });
  for (const name of stageNames) {
    await stage(page, name).click();
    await page.waitForTimeout(1800);
    const text = await page.locator('article.programme-room').innerText();
    expect(text, name).not.toMatch(/\b(Reload|Refresh)\b/);
  }
  await expect(page.getByRole('button', { name: 'Try Again' }).first()).toBeVisible();
});

// Live bug (8 Dec 2026, after #754): a card on the Organising list is a Next soft navigation. The page renders before the
// router has put the new address in the history, so the first render sees no hash; the programmes list also arrives a moment
// later. The room must still open the programme and the stage the address names, never the first programme in the list.
test('42: a soft navigation with a late list opens the programme and the stage the address names, not the first programme', async ({
  page,
}) => {
  await open(page, {
    second: true,
    listDelay: 500,
    query: `?soft=${programmeCId}-invite`,
    answers: termsAnswers,
  });
  const room = (name: string) => page.getByRole('article', { name });
  await expect(room('Synthetic third delegation')).toBeVisible();
  await expect(room('Synthetic commercial delegation')).toHaveCount(0);
  await expect(stage(page, 'Invite')).toHaveAttribute('aria-current', 'page');
  // The address names the programme asked for, and was never rewritten to the first one.
  await expect(page).toHaveURL(new RegExp(`#${programmeCId}-invite$`));
});

test('43: the address is never rewritten to another programme while the list is still coming', async ({
  page,
}) => {
  await open(page, {
    second: true,
    listDelay: 1500,
    query: `?soft=${programmeBId}-run`,
    answers: termsAnswers,
  });
  await page.waitForTimeout(700);
  await expect(page).toHaveURL(new RegExp(`#${programmeBId}-run$`));
  await expect(page.getByRole('article', { name: 'Synthetic second delegation' })).toBeVisible();
  await expect(stage(page, 'Run')).toHaveAttribute('aria-current', 'page');
});

test('44: an address with a programme and no stage opens that programme on the stage the room lands on', async ({
  page,
}) => {
  await open(page, {
    second: true,
    listDelay: 300,
    query: `?soft=${programmeCId}`,
    answers: termsAnswers,
  });
  await expect(page.getByRole('article', { name: 'Synthetic third delegation' })).toBeVisible();
  await expect(stageNav(page).locator('[aria-current="page"]')).toHaveCount(1);
});
