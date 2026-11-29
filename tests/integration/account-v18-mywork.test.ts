import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { expectNoForbidden, findForbidden } from './support/forbidden-words';
import type { WorkItem, WorkList } from '../../apps/web/lib/work-items/types';
import type { MeetingCard } from '../../apps/web/lib/meetings/cards';

// Customer account v18 My Work (canvas artboards 2, 22 and 23; owner, 29 Nov 2026): one title and a helper line for the
// three tabs, underlined tabs, pill filters with counts, the journey words Buying, Selling and Delegations, the business
// Acting for applied to lists already read, one "Continue your request" block, rows in the canvas grid, one meetings list
// with All, Upcoming and Done, and Delivered, Shared With Me first on Results. With CORRIDRA_UX_ACCOUNT_V18 at "false"
// every page is drawn exactly as before.
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  type: unknown,
  props?: unknown,
  ...children: unknown[]
) => unknown;
const renderToStaticMarkup = web('react-dom/server').renderToStaticMarkup as (
  element: unknown,
) => string;
vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    className,
  }: {
    children: unknown;
    href: string;
    className?: string;
  }) => createElement('a', { href, className }, children as never),
}));
vi.mock('../../apps/web/lib/foundations', () => ({ foundations: () => null }));
vi.doMock(web.resolve('next/navigation'), () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/',
}));
const load = async (path: string) => await import(/* @vite-ignore */ `../../apps/web/${path}`);
const render = (type: unknown, props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(createElement(type, props));
const source = (path: string) => readFileSync(resolve('apps/web', path), 'utf8');

const acme = '11111111-1111-4111-8111-111111111111';
const dhaka = '22222222-2222-4222-8222-222222222222';
const item = (over: Partial<WorkItem> & Pick<WorkItem, 'key' | 'workspaceId'>): WorkItem => ({
  kind: 'request',
  id: over.key.split(':')[1] ?? over.key,
  family: 'SOURCE',
  title: 'Source suppliers in China',
  status: 'OUTREACH',
  at: '2026-11-27T09:00:00Z',
  atKind: 'created',
  href: `/account/requests/${over.key}`,
  ...over,
});
const list = (items: WorkItem[], over: Partial<WorkList> = {}): WorkList => ({
  items,
  unreadable: [],
  partial: false,
  skippedWorkspaces: 0,
  workspaces: [
    { id: acme, name: 'Atelier Rahman' },
    { id: dhaka, name: 'Dhaka Knits' },
  ],
  ...over,
});
const items = [
  item({ key: 'request:r1', workspaceId: acme, reference: 'RQ-000108' }),
  item({
    key: 'request:r2',
    workspaceId: dhaka,
    family: 'SELL',
    title: 'Sell in the UAE',
    status: 'MEETINGS',
    reference: 'RQ-000112',
  }),
  item({
    key: 'programme:p1',
    workspaceId: acme,
    kind: 'programme',
    family: 'ORGANISE',
    title: 'Textile tour',
    status: '',
  }),
  item({
    key: 'draft:d1',
    workspaceId: acme,
    kind: 'draft',
    family: 'SOURCE',
    title: 'Cutting machine',
    status: 'OPEN',
    href: `/account/drafts/${acme}`,
  }),
];
const props = (over: Record<string, unknown> = {}) => ({
  list: list(items),
  filter: 'all',
  business: null,
  workspacesHref: '/account/businesses#customer-workspaces',
  ...over,
});

// Words are checked on what is read, with generated ids (request, workspace and report ids such as "5fee39aa-...") and
// dates taken out first. Class names, ids and tags (`work18`, `move18-tag`, `continue-request`, `<time`) stay plain markup
// checks: no id can spell them.
const seen = { html: true };
const seenAnyCase = { html: true, ignoreCase: true };

describe('the forbidden-word checks of this file', () => {
  it('catches a leaked word (mutant) and ignores a generated id', () => {
    const leak = '<li><a href="/account/reports/x1">Reviewed by Amina</a><p>Sourcing</p></li>';
    expect(findForbidden(leak, ['Reviewed', 'Amina', 'Acme'], seen)).toHaveLength(2);
    expect(findForbidden(leak, ['Sourcing', 'Organising'], seen)).toHaveLength(1);
    expect(findForbidden('<p>Draft saved</p>', [/\bdraft\b/], seenAnyCase)).toHaveLength(1);
    const id =
      '<li id="5fee39aa-1c2d-4e0b-9a42-0c6f1d8e2b37"><a href="/account/drafts/5fee39aa-1c2d-4e0b-9a42-0c6f1d8e2b37">Open</a></li>';
    expect(findForbidden(id, [/\bdraft\b/, 'fee', 'Reviewed'], seenAnyCase)).toEqual([]);
  });
});

describe('v18 My Work, switch off', () => {
  it('reaches every new part only through the v18 switch, and leaves the earlier pages as they were', () => {
    const account = source('app/account/page.tsx');
    expect(account).toContain("const v18 = uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18');");
    expect(account).toMatch(/v18 \? \(\s*<>\s*\{workspaceIssuer && \(/);
    expect(account).toContain('<RequestsTabs');
    expect(account).toContain('<ReportsTabs');
    expect(account).toMatch(/v18 && \(view === 'work' \|\| view === reportsView\)/);
    expect(account).toMatch(/view === 'work'\s*\?\s*\{ helper: requestsHelper \}/);
    expect(account).toMatch(/v18=\{\s*v18\s*\?/);
    const meetings = source('app/account/meetings/page.tsx');
    expect(meetings).toContain("const v18 = uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18');");
    expect(meetings).toContain(
      '<MeetingsTabs meetings={meetingsPanel} requests={requestsPanel} />',
    );
    expect(meetings).toContain("title={myWork?.title ?? 'Meetings'}");
    expect(meetings).toContain('(await searchParams)?.business');
    const workList = source('app/account/work-list.tsx');
    expect(workList).toContain('if (v18)');
  });

  it('draws the Requests list and the reports tabs exactly as before when no v18 data is handed over', async () => {
    const { WorkListView } = await load('app/account/work-list');
    const html = render(WorkListView, { list: list(items), filter: 'all', framed: true });
    expect(html).toContain('ux-rows');
    expect(html).not.toMatch(/work18|move18/);
    expectNoForbidden(html, ['Buying', 'Delegations', 'Continue'], seen);
    const { ReportsTabs } = await load('app/account/reports-tabs');
    const tabs = render(ReportsTabs, {
      delivered: createElement('p', null, 'delivered'),
      saved: createElement('p', null, 'saved'),
      shared: createElement('p', null, 'shared'),
    });
    expect(tabs.indexOf('Saved Missions')).toBeLessThan(tabs.indexOf('Shared With Me'));
    expect(tabs).toContain('ux-subtabs-segmented"');
    expect(tabs).not.toContain('work18');
    expectNoForbidden(tabs, ['are not sorted by business'], seen);
  });

  it('keeps the old hashes landing where they did, and sends the workspaces to My Businesses only on v18', () => {
    const redirect = source('app/account/hash-redirect.tsx');
    expect(redirect).toContain('v18 = false');
    expect(redirect).toContain("'customer-requests': 'work'");
    expect(redirect).toContain(
      "window.location.replace('/account/businesses' + window.location.hash)",
    );
  });
});

describe('v18 My Work, words and tabs', () => {
  it('gives the three tabs one title and their own helper lines, with the shipped Requests wording', async () => {
    const copy = await load('app/account/frame-copy');
    expect(copy.myWorkTitle).toBe('My work.');
    expect(copy.myWorkHelpers.requests).toBe('Everything you sent, across your businesses.');
    expect(copy.myWorkHelpers.meetings).toBe(
      'Meetings and visits the Corridra team sets up for your requests, in date order.',
    );
    expect(copy.myWorkHelpers.results).toBe(
      'Reports and results for your requests, with the request each one belongs to.',
    );
    for (const text of [...Object.values(copy.myWorkHelpers), copy.myWorkTitle])
      expect(text).not.toMatch(/[–—]/);
  });

  it('draws the tabs as an underlined row: no track, no raised segment, a brand underline on the current one', () => {
    const css = source('components/ux/my-work-tabs.css');
    expect(css).toContain("a[aria-current='page']");
    expect(css).toContain('inset 0 -2px 0 var(--brand)');
    expect(css).toMatch(/background: transparent/);
    expect(css).not.toMatch(/#[0-9a-f]{3,6}|rgb\(/i);
  });

  it('counts "N+" only for a list that may be longer, and gives the filter the journey words in the canvas order', async () => {
    const words = await load('lib/ux/account-v18-words');
    expect(words.v18Count(4, false)).toBe('4');
    expect(words.v18Count(50, true)).toBe('50+');
    expect(words.v18WorkFilterOrder).toEqual(['all', 'source', 'sell', 'organise', 'other']);
    expect(words.v18WorkFilterLabels).toMatchObject({
      source: 'Buying',
      sell: 'Selling',
      organise: 'Delegations',
    });
  });
});

describe('v18 My Work, Requests', () => {
  it('draws pill filters with counts, canvas rows and no draft word', async () => {
    const { WorkListV18 } = await load('app/account/work-list-v18');
    const html = render(WorkListV18, props());
    // Counts are the rows each filter shows; the saved request is not a row.
    expect(html).toMatch(/All<span class="ux-segment-count"> 3<\/span>/);
    expect(html).toMatch(/Buying<span class="ux-segment-count"> 1<\/span>/);
    expect(html).toMatch(/Selling<span class="ux-segment-count"> 1<\/span>/);
    expect(html).toMatch(/Delegations<span class="ux-segment-count"> 1<\/span>/);
    expect(html).not.toMatch(/Organise<\/span>|>Source</);
    expectNoForbidden(html, ['Sourcing', 'Organising'], seen);
    expect(html).not.toMatch(/>Other</);
    expect(html.match(/class="work18-row"/g)).toHaveLength(3);
    // The row: title link, journey tag, reference, business, bar, status, date.
    expect(html).toContain('class="work18-title"');
    expect(html).toContain('RQ-000108');
    expect(html).toContain('<span class="sr-only">Business: </span>Atelier Rahman');
    expect(html).toContain('Not tracked yet');
    expectNoForbidden(html, ['not needed'], seenAnyCase);
    expect(html).toContain('27 Nov 2026');
    expectNoForbidden(html, [/\bdraft\b/], seenAnyCase);
    // A programme says what it is; a request does not repeat "Request".
    expect(html).toMatch(/Programme<\/span>/);
  });

  it('shows saved requests once, as one block above the list, with their own address', async () => {
    const { WorkListV18 } = await load('app/account/work-list-v18');
    const html = render(WorkListV18, props());
    expect(html).toContain('id="continue-request"');
    expect(html).toContain('Continue your request');
    expect(html).toContain(`href="/account/drafts/${acme}"`);
    expect(html).toContain('Continue Your Request');
    expect(html).toContain('Cutting machine');
    expect(html.indexOf('continue-request')).toBeLessThan(html.indexOf('work18-rows'));
    expect(html.match(/Cutting machine/g)).toHaveLength(2);
    const none = render(WorkListV18, props({ list: list(items.slice(0, 3)) }));
    expect(none).not.toContain('continue-request');
  });

  it('applies the chosen business to the rows and the counts, and says so with the way back', async () => {
    const { WorkListV18 } = await load('app/account/work-list-v18');
    const html = render(WorkListV18, props({ business: { id: acme, name: 'Atelier Rahman' } }));
    expect(html).toContain('Source suppliers in China');
    expectNoForbidden(html, ['Sell in the UAE'], seen);
    expect(html).toMatch(/All<span class="ux-segment-count"> 2<\/span>/);
    expect(html).toContain('Showing <b dir="auto">Atelier Rahman</b>.');
    expect(html).toContain('Show All Businesses');
    // With a business chosen the business name is not repeated on every row.
    expectNoForbidden(html, ['Business: '], seen);
  });

  it('says a business has nothing, by name, instead of a bare empty list', async () => {
    const { WorkListV18 } = await load('app/account/work-list-v18');
    const html = render(
      WorkListV18,
      props({ business: { id: '33333333-3333-4333-8333-333333333333', name: 'Karim Trading' } }),
    );
    expect(html).toContain('Nothing here for');
    expect(html).toContain('Karim Trading');
    expect(html).toContain('Show All Businesses');
    expectNoForbidden(html, ['You have no work here yet.'], seen);
  });

  it('keeps the honest empty, unreadable and partial states, with "N+" on a list that may be longer', async () => {
    const { WorkListV18 } = await load('app/account/work-list-v18');
    expect(render(WorkListV18, props({ list: list([]) }))).toContain('You have no work here yet.');
    const unread = render(WorkListV18, props({ list: list([], { unreadable: ['requests'] }) }));
    expect(unread).toContain('We could not check everything just now.');
    expectNoForbidden(unread, ['You have no work here yet.'], seen);
    const partial = render(
      WorkListV18,
      props({ list: list(items.slice(0, 3), { skippedWorkspaces: 2 }) }),
    );
    expect(partial).toMatch(/All<span class="ux-segment-count"> 3\+<\/span>/);
    expect(partial).toContain('This list may not show everything.');
    expect(partial).toContain('href="/account/businesses#customer-workspaces"');
    expectNoForbidden(partial, ['or more'], seen);
  });

  it('keeps work no journey claims under Other, and shows that filter only when there is some', async () => {
    const { WorkListV18 } = await load('app/account/work-list-v18');
    const other = [item({ key: 'request:o', workspaceId: acme, family: 'UNCLASSIFIED' })];
    const html = render(WorkListV18, props({ list: list(other) }));
    expect(html).toMatch(/Other<span class="ux-segment-count"> 1<\/span>/);
    expect(html).not.toContain('move18-tag');
  });
});

const card = (over: Partial<MeetingCard> = {}): MeetingCard => ({
  key: 'k',
  name: 'Visit Foshan Textile Co.',
  nameLang: undefined,
  badge: { text: 'Scheduled', tone: 'info' },
  requestTitle: 'Cotton fabric',
  requestLang: undefined,
  href: '/account/rooms/r1?view=meetings',
  linkLabel: 'Open in the Request',
  details: {
    starts: { iso: '2027-01-14T10:00:00Z', text: '14 Jan 2027, 10:00 (UTC)' },
    ends: null,
    place: 'Foshan, China',
    placeLang: undefined,
  },
  ...over,
});
const meetingRows = [
  { card: card({ key: 'a' }), group: 'upcoming', journey: 'source', reference: 'RQ-000112' },
  {
    card: card({
      key: 'b',
      name: 'Call with a buyer',
      badge: { text: 'Proposed', tone: 'neutral' },
      details: { starts: null, ends: null, place: 'Online', placeLang: undefined },
    }),
    group: 'undated',
    journey: 'sell',
  },
  {
    card: card({
      key: 'c',
      name: 'Moved meeting',
      badge: { text: 'Date changed', tone: 'caution' },
      details: null,
    }),
    group: 'changed',
    journey: null,
  },
  {
    card: card({ key: 'd', name: 'Intro call', badge: { text: 'Held', tone: 'positive' } }),
    group: 'past',
    journey: 'source',
  },
];

describe('v18 My Work, Meetings', () => {
  it('counts the rows each filter shows, and Done is only a meeting that is over', async () => {
    const { MeetingsListV18, meetingInFilter } = await load(
      'app/account/meetings/meetings-list-v18',
    );
    const html = render(MeetingsListV18, { rows: meetingRows, opensRequest: true });
    expect(html).toMatch(/All<span class="ux-segment-count"> 4<\/span>/);
    expect(html).toMatch(/Upcoming<span class="ux-segment-count"> 3<\/span>/);
    expect(html).toMatch(/Done<span class="ux-segment-count"> 1<\/span>/);
    expect(html.match(/class="work18-row"/g)).toHaveLength(4);
    for (const group of ['upcoming', 'undated', 'changed']) {
      expect(meetingInFilter('upcoming', group)).toBe(true);
      expect(meetingInFilter('done', group)).toBe(false);
    }
    expect(meetingInFilter('done', 'past')).toBe(true);
    expect(meetingInFilter('upcoming', 'past')).toBe(false);
    expect(meetingInFilter('all', 'past')).toBe(true);
  });

  it('keeps the honest words: no time yet, and a changed meeting shows no old time, place or status', async () => {
    const { MeetingsListV18 } = await load('app/account/meetings/meetings-list-v18');
    const html = render(MeetingsListV18, { rows: meetingRows, opensRequest: true });
    expect(html).toContain('Time not confirmed yet');
    const changed = html.slice(html.indexOf('Moved meeting'));
    const row = changed.slice(0, changed.indexOf('</li>'));
    expect(row).toContain('Date changed');
    expect(row).not.toContain('<time');
    expectNoForbidden(row, ['Foshan', '2027', 'Scheduled', 'Proposed'], seen);
    expect(html).toContain('Scheduled');
    expect(html).toContain('14 Jan 2027, 10:00 (UTC)');
  });

  it('opens each meeting by its title, with the line under the list as given', async () => {
    const { MeetingsListV18 } = await load('app/account/meetings/meetings-list-v18');
    const html = render(MeetingsListV18, { rows: meetingRows, opensRequest: true });
    expect(html).toContain('href="/account/rooms/r1?view=meetings"');
    expect(html).toContain('RQ-000112');
    expect(html).toContain('Cotton fabric');
    expect(html).toContain(
      'Opening a meeting takes you to its request. Nothing is booked or changed from this list. A proposed time is not a confirmed meeting.',
    );
    expect(render(MeetingsListV18, { rows: meetingRows, opensRequest: false })).toContain(
      'takes you to its saved report.',
    );
    expectNoForbidden(html, ['Your Requests', 'Coming up', 'Done and past'], seen);
  });

  it('drops the Your Requests tab and the business filter reaches the meetings page only on v18', () => {
    const page = source('app/account/meetings/page.tsx');
    expect(page).toContain('v18 ? (');
    expect(page).toContain('meetingsPanelV18');
    expect(page).toContain('const shownRequests = business');
    expect(page).toMatch(/requests\.filter\(\(item\) => item\.workspaceId === business\.id\)/);
  });
});

describe('v18 My Work, Results', () => {
  const report = (id: string, requestId: string, title = 'Supplier shortlist') => ({
    id,
    title,
    requestId,
    publishedAt: '2026-11-28T09:00:00Z',
    href: `/account/reports/${id}`,
  });
  const contexts = new Map([
    [
      'r1',
      { journey: 'source', reference: 'RQ-000108', title: 'Cotton fabric', workspaceId: acme },
    ],
    ['r2', { journey: 'sell', title: 'Buyers in Dubai', workspaceId: dhaka }],
  ]);
  const names = new Map([
    [acme, 'Atelier Rahman'],
    [dhaka, 'Dhaka Knits'],
  ]);
  const read = { state: 'ok', reports: [report('x1', 'r1'), report('x2', 'r2', 'Market summary')] };

  it('lists Delivered then Shared With Me first, then the earlier tabs, as a pill row with the count only where known', async () => {
    const { ReportsTabs } = await load('app/account/reports-tabs');
    const html = render(ReportsTabs, {
      delivered: createElement('p', null, 'delivered'),
      saved: createElement('p', null, 'saved'),
      shared: createElement('p', null, 'shared'),
      members: createElement('p', null, 'members'),
      v18: { deliveredCount: '2', business: false },
    });
    const order = ['Delivered', 'Shared With Me', 'Saved Missions', 'Members'].map((word) =>
      html.indexOf(word),
    );
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).toContain('work18-pills');
    expect(html).toContain('<span class="work18-count">2</span>');
    const unknown = render(ReportsTabs, {
      delivered: createElement('p', null, 'delivered'),
      shared: createElement('p', null, 'shared'),
      v18: { deliveredCount: undefined, business: false },
    });
    expect(unknown).not.toContain('work18-count');
  });

  it('says the lists that carry no request are not sorted by business, only while one is chosen', async () => {
    const { ReportsTabs } = await load('app/account/reports-tabs');
    const base = {
      delivered: createElement('p', null, 'delivered'),
      saved: createElement('p', null, 'saved'),
      shared: createElement('p', null, 'shared'),
    };
    const on = render(ReportsTabs, { ...base, v18: { business: true } });
    expect(on).toContain('Saved missions are not sorted by business.');
    expect(on).toContain('Missions shared with you are not sorted by business.');
    expectNoForbidden(
      render(ReportsTabs, { ...base, v18: { business: false } }),
      ['not sorted'],
      seen,
    );
  });

  it('draws each delivered report as a row with its journey, reference, request and date, and a real state', async () => {
    const { DeliveredReportsV18 } = await load('app/account/delivered-reports-v18');
    const html = render(DeliveredReportsV18, {
      read,
      contexts,
      names,
      business: null,
      showEmpty: true,
    });
    expect(html.match(/class="work18-row"/g)).toHaveLength(2);
    expect(html).toContain('href="/account/reports/x1"');
    expect(html).toContain('RQ-000108');
    expect(html).toContain('Cotton fabric');
    expect(html).toContain('Atelier Rahman');
    expect(html).toContain('28 Nov 2026');
    expect(html).toContain('Published');
    expectNoForbidden(html, ['Reviewed', 'Amina', 'Acme'], seen);
  });

  it('applies the business, and counts a report whose request it cannot place instead of hiding it silently', async () => {
    const { DeliveredReportsV18, shownDelivered, deliveredCount } = await load(
      'app/account/delivered-reports-v18',
    );
    const reports = [...read.reports, report('x3', 'unknown', 'Loose report')];
    const business = { id: acme, name: 'Atelier Rahman' };
    const some = shownDelivered(reports, contexts, undefined, business);
    expect(some.shown.map((r: { id: string }) => r.id)).toEqual(['x1']);
    expect(some.unplaced).toBe(1);
    const html = render(DeliveredReportsV18, {
      read: { state: 'ok', reports },
      contexts,
      names,
      business,
      showEmpty: true,
    });
    expect(html).toContain('Supplier shortlist');
    expectNoForbidden(html, ['Market summary'], seen);
    expect(html).toContain(
      '1 report is not shown because we could not tell which business it belongs to.',
    );
    expect(html).toContain('Show All Businesses');
    // Counts: the number shown, "N+" at the service's cap, none when the read failed.
    expect(deliveredCount({ state: 'ok', reports }, 3)).toBe('3');
    expect(
      deliveredCount({ state: 'ok', reports: new Array(50).fill(report('z', 'r1')) }, 50),
    ).toBe('50+');
    expect(deliveredCount({ state: 'failed' }, 0)).toBeUndefined();
    expect(deliveredCount({ state: 'unavailable' }, 0)).toBeUndefined();
  });

  it('keeps the empty and failed words, and the quiet line sits under the tabs', async () => {
    const { DeliveredReportsV18 } = await load('app/account/delivered-reports-v18');
    const args = { contexts, names, business: null, showEmpty: true };
    expect(render(DeliveredReportsV18, { ...args, read: { state: 'ok', reports: [] } })).toContain(
      'No reports have been delivered to you yet.',
    );
    expect(render(DeliveredReportsV18, { ...args, read: { state: 'failed' } })).toContain(
      'Your reports could not be loaded just now.',
    );
    expect(source('app/account/page.tsx')).toContain(
      'A report does not confirm a meeting, an order or a payment.',
    );
  });
});

describe('v18 My Work, no em or en dashes in what is shipped', () => {
  it('has none in the new files', () => {
    for (const file of [
      'app/account/work-list-v18.tsx',
      'app/account/work-rows-v18.tsx',
      'app/account/my-work-row-v18.tsx',
      'app/account/delivered-reports-v18.tsx',
      'app/account/meetings/meetings-list-v18.tsx',
      'app/account/my-work-v18.css',
      'components/ux/my-work-tabs.css',
    ])
      expect(source(file), file).not.toMatch(/[–—]/);
  });
});
