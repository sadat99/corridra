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
  it('draws pill filters with counts and canvas rows, the saved request included as a Draft row', async () => {
    const { WorkListV18 } = await load('app/account/work-list-v18');
    const html = render(WorkListV18, props());
    // Counts are the rows each type filter shows; the saved request is a row (canvas, 3 Dec 2026).
    expect(html).toMatch(/All<span class="ux-segment-count"> 4<\/span>/);
    expect(html).toMatch(/Buying<span class="ux-segment-count"> 2<\/span>/);
    expect(html).toMatch(/Selling<span class="ux-segment-count"> 1<\/span>/);
    expect(html).toMatch(/Delegations<span class="ux-segment-count"> 1<\/span>/);
    expect(html).not.toMatch(/Organise<\/span>|>Source</);
    expectNoForbidden(html, ['Sourcing', 'Organising'], seen);
    expect(html).not.toMatch(/>Other</);
    expect(html.match(/class="work18-row(?: work18-req)?"/g)).toHaveLength(4);
    // The row: title link, journey tag, reference, business, bar, status, date.
    expect(html).toContain('class="work18-title"');
    expect(html).toContain('RQ-000108');
    expect(html).toContain('<span class="sr-only">Business: </span>Atelier Rahman');
    expect(html).toContain('Not tracked yet');
    expectNoForbidden(html, ['not needed'], seenAnyCase);
    expect(html).toContain('27 Nov 2026');
    // A programme says what it is; a request does not repeat "Request".
    expect(html).toMatch(/Programme<\/span>/);
  });

  it('shows a saved request as a Draft row with Continue, at its own address, once', async () => {
    const { WorkListV18 } = await load('app/account/work-list-v18');
    const html = render(WorkListV18, props());
    expect(html).toContain(`href="/account/drafts/${acme}"`);
    expect(html).toContain('Cutting machine');
    expect(html).toContain('>Saved</span>');
    expect(html).toContain('Continue</span>');
    expect(html).toContain('<span class="sr-only">: Continue your request</span>');
    // The separate block above the list is gone: one list, one row for the saved request.
    expectNoForbidden(html, ['continue-request', 'Continue Your Request'], seen);
    expect(html.match(/Cutting machine/g)).toHaveLength(2);
    expect(html.match(/href="\/account\/drafts\//g)).toHaveLength(1);
  });

  it('draws no stray starts under the list, and no registrations link in the v18 branch of My Work', async () => {
    const { WorkListV18 } = await load('app/account/work-list-v18');
    const html = render(WorkListV18, props());
    for (const words of ['Sell: find buyers', 'Source: find suppliers', 'Organise a delegation'])
      expect(html).not.toContain(words);
    expect(html).not.toContain('work-starts');
    expect(source('app/account/work-list-v18.tsx')).not.toContain('/plan?job=');
    // Taking part is the Delegations tab; the old paragraph stays only in the branch drawn with v18 off.
    const account = source('app/account/page.tsx');
    expect(source('app/account/customer-requests.tsx')).toContain(
      'A saved request is not an accepted engagement, confirmed meeting or deal.',
    );
    expect(account.match(/Delegation registrations/g)).toHaveLength(1);
    expect(account.indexOf('Delegation registrations')).toBeGreaterThan(
      account.indexOf('<RequestsTabs'),
    );
  });

  it('has the status control, the type chips and the search over the rows', async () => {
    const { WorkListV18 } = await load('app/account/work-list-v18');
    const html = render(WorkListV18, props());
    // One radio group named Filter requests, four words in the canvas order; the type chips are another group.
    expect(html).toContain('<legend>Filter requests</legend>');
    expect(
      [...html.matchAll(/<input type="radio"[^>]*? value="(\w+)"/g)].map((m) => m[1]).slice(0, 4),
    ).toEqual(['all', 'needs', 'active', 'closed']);
    for (const word of ['All', 'Needs You', 'Active', 'Closed'])
      expect(html).toContain(`<span>${word}</span>`);
    expect(html).toContain('<legend>Type</legend>');
    // The search is drawn by the rows (a client list) with its own name and a polite count.
    expect(html).toContain('aria-label="Search your requests"');
    expect(html).toContain('role="status"');
    expect(html).toContain('4 requests shown');
    expect(html).toContain('data-search="Source suppliers in China RQ-000108 Atelier Rahman"');
  });

  it('keeps the three statuses apart: Closed first, then Needs You, then Active', async () => {
    const { filterByWorkStatus, parseWorkStatusFilter } = await load('lib/work-items/view');
    const cancelled = item({ key: 'request:c1', workspaceId: acme, status: 'CANCELLED' });
    const finished = item({ key: 'request:c2', workspaceId: acme, status: 'CLOSED' });
    const all = [...items, cancelled, finished];
    const needs = new Set(['draft:d1', 'request:c1']);
    const keys = (filter: string) =>
      filterByWorkStatus(all, filter, needs).map((one: WorkItem) => one.key);
    expect(keys('all')).toHaveLength(6);
    expect(keys('closed')).toEqual(['request:c1', 'request:c2']);
    // A cancelled request is Closed even when a task still points at it.
    expect(keys('needs')).toEqual(['draft:d1']);
    expect(keys('active')).toEqual(['request:r1', 'request:r2', 'programme:p1']);
    expect(parseWorkStatusFilter('closed')).toBe('closed');
    expect(parseWorkStatusFilter(['closed', 'needs'])).toBe('all');
    expect(parseWorkStatusFilter('mine')).toBe('all');
    expect(parseWorkStatusFilter(undefined)).toBe('all');
  });

  it('filters by status in the page and says "Nothing here. Try another filter." when none is left', async () => {
    const { WorkListV18 } = await load('app/account/work-list-v18');
    const html = render(WorkListV18, props({ status: 'closed' }));
    expect(html).toContain('Nothing here. Try another filter.');
    expect(html).not.toContain('class="work18-row"');
    const needs = render(WorkListV18, props({ status: 'needs', needs: new Set(['draft:d1']) }));
    expect(needs.match(/class="work18-row"/g)).toHaveLength(1);
    expect(needs).toContain('Cutting machine');
    const page = source('app/account/work-list.tsx');
    // Needs You and Active ask for the Your Move cards; All and Closed ask for nothing more.
    expect(page).toContain("v18.status === 'needs' || v18.status === 'active'");
  });

  it('applies the chosen business to the rows and the counts, and says so with the way back', async () => {
    const { WorkListV18 } = await load('app/account/work-list-v18');
    const html = render(WorkListV18, props({ business: { id: acme, name: 'Atelier Rahman' } }));
    expect(html).toContain('Source suppliers in China');
    expectNoForbidden(html, ['Sell in the UAE'], seen);
    expect(html).toMatch(/All<span class="ux-segment-count"> 3<\/span>/);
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
    expectNoForbidden(html, ['No requests yet'], seen);
  });

  it('keeps the honest empty, unreadable and partial states, with "N+" on a list that may be longer', async () => {
    const { WorkListV18 } = await load('app/account/work-list-v18');
    const none = render(WorkListV18, props({ list: list([]) }));
    expect(none).toContain('No requests yet');
    expect(none).toContain('Start one and it will show up here.');
    expect(none).toContain('New Request');
    const unread = render(WorkListV18, props({ list: list([], { unreadable: ['requests'] }) }));
    expect(unread).toContain('role="alert"');
    expect(unread).toContain('We could not load your work. Try again.');
    expectNoForbidden(unread, ['No requests yet'], seen);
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
    expect(html.match(/class="work18-row(?: work18-req)?"/g)).toHaveLength(4);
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

// Six meetings or more (owner, 30 Nov 2026, "Upcoming open, Done collapsed" and "start folding at 6 meetings"): Upcoming is
// an open block with its count, Done sits under a closed disclosure with its count, and the first row shows open with the
// rest behind a button that carries their number. Five or fewer are the page as it was.
describe('v18 My Work, Meetings, many meetings', () => {
  const meeting = (key: string, group: string, name = `Visit ${key}`) => ({
    card: card({ key, name }),
    group,
    journey: 'source',
  });
  const many = (upcoming: number, done: number) => [
    ...Array.from({ length: upcoming }, (_, n) => meeting(`u${n}`, 'upcoming')),
    ...Array.from({ length: done }, (_, n) => meeting(`d${n}`, 'past')),
  ];
  const rowCount = (html: string) => html.match(/class="work18-row"/g)?.length ?? 0;
  const renderMany = async (rows: unknown[]) => {
    const { MeetingsListV18 } = await load('app/account/meetings/meetings-list-v18');
    return render(MeetingsListV18, { rows, opensRequest: true });
  };
  /** The rows drawn in the open Upcoming list (the first list on the page, before the Done disclosure). */
  const upcomingRowCount = (html: string) =>
    html.slice(0, html.indexOf('<details')).match(/class="work18-row"/g)?.length ?? 0;
  /** True when every row that is not drawn has its number on a visible button, for each list that hides rows. */
  const hiddenRowsHaveCount = (html: string, drawn: number, total: number) =>
    drawn >= total || html.includes(`Show All ${total} Meetings`);

  it('shows the first row of Upcoming open with a counted Show All button, and every Done row inside a closed disclosure with its count', async () => {
    const { meetingsFoldAt, meetingsOpenRows } = await load(
      'app/account/meetings/meetings-list-v18',
    );
    expect(meetingsFoldAt).toBe(6);
    const html = await renderMany(many(9, 3));
    expect(html).toMatch(/All<span class="ux-segment-count"> 12<\/span>/);
    expect(html).toMatch(/Upcoming<span class="ux-segment-count"> 9<\/span>/);
    expect(html).toMatch(/Done<span class="ux-segment-count"> 3<\/span>/);
    expect(html).toMatch(
      /<h2 class="work18-h2" lang="en">Upcoming <span class="work18-count">9<\/span><\/h2>/,
    );
    const upcomingList = html.slice(html.indexOf('aria-label="Meetings and visits"'));
    expect(upcomingList.slice(0, upcomingList.indexOf('</ul>')).match(/work18-row"/g)).toHaveLength(
      meetingsOpenRows,
    );
    expect(html).toMatch(
      /<button type="button" class="work18-more" lang="en" aria-expanded="false" aria-controls="[^"]+">Show All 9 Meetings<\/button>/,
    );
    // Done is a native closed disclosure; its rows stay mounted, as every Fold keeps its content.
    expect(html).toMatch(/<details class="account-fold work18-done">/);
    expect(html).not.toMatch(/<details[^>]*\sopen/);
    expect(html).toMatch(
      /<summary><span class="work18-h2" lang="en">Done <span class="work18-count">3<\/span><\/span><\/summary>/,
    );
    // A closed disclosure costs no page length, so every Done row is mounted in it and none is behind a button.
    expect(upcomingRowCount(html)).toBe(meetingsOpenRows);
    expect(rowCount(html)).toBe(meetingsOpenRows + 3);
    expect(hiddenRowsHaveCount(html, upcomingRowCount(html), 9)).toBe(true);
    expect(html).not.toContain('Show All 3 Meetings');
    expect((await renderMany(many(9, 7))).match(/class="work18-row"/g)).toHaveLength(
      meetingsOpenRows + 7,
    );
  });

  it('is the page as it was for five meetings: every row, no heading, no disclosure and no button', async () => {
    for (const [upcoming, done] of [
      [3, 2],
      [5, 0],
      [0, 5],
    ] as const) {
      const html = await renderMany(many(upcoming, done));
      expect(rowCount(html)).toBe(5);
      expect(html).not.toContain('<details');
      expect(html).not.toContain('<h2');
      expect(html).not.toContain('Show All');
      expect(html).not.toContain('work18-more');
      expect(html).not.toContain('work18-many');
    }
  });

  it('folds from exactly six meetings: open Upcoming with its count and button, Done closed with every Done row', async () => {
    const html = await renderMany(many(4, 2));
    expect(html).toContain('class="work18 work18-many"');
    expect(html).toMatch(/All<span class="ux-segment-count"> 6<\/span>/);
    expect(html).toMatch(/Upcoming <span class="work18-count">4<\/span>/);
    expect(html).toContain('Show All 4 Meetings');
    expect(html).toMatch(/<details class="account-fold work18-done">/);
    expect(html).toMatch(/Done <span class="work18-count">2<\/span>/);
    expect(upcomingRowCount(html)).toBe(1);
    expect(rowCount(html)).toBe(1 + 2);
    // All upcoming: no Done meeting, so no disclosure at all.
    const none = await renderMany(many(6, 0));
    expect(none).toContain('Show All 6 Meetings');
    expect(none).not.toContain('<details');
    expect(rowCount(none)).toBe(1);
  });

  it('folds eleven meetings too, with the count of every hidden row on its control', async () => {
    const html = await renderMany(many(8, 3));
    expect(html).toContain('class="work18 work18-many"');
    expect(html).toContain('Show All 8 Meetings');
    expect(html).toMatch(/<details class="account-fold work18-done">/);
    expect(html).toMatch(/Done <span class="work18-count">3<\/span>/);
    expect(upcomingRowCount(html)).toBe(1);
    expect(rowCount(html)).toBe(1 + 3);
    expect(html).not.toContain('Show All 3 Meetings');
  });

  it('never hides a row without its number: the button names the full count, and a mutant without it is caught', async () => {
    const html = await renderMany(many(9, 3));
    const drawn = upcomingRowCount(html);
    expect(drawn).toBeLessThan(9);
    expect(hiddenRowsHaveCount(html, drawn, 9)).toBe(true);
    const mutant = html.replace('Show All 9 Meetings', 'Show All Meetings');
    expect(hiddenRowsHaveCount(mutant, drawn, 9)).toBe(false);
    const wrongCount = html.replace('Show All 9 Meetings', 'Show All 8 Meetings');
    expect(hiddenRowsHaveCount(wrongCount, drawn, 9)).toBe(false);
  });

  it('keeps the filter counts equal to what each filter shows', async () => {
    const { meetingInFilter } = await load('app/account/meetings/meetings-list-v18');
    const rows = many(9, 3);
    const html = await renderMany(rows);
    for (const [show, word] of [
      ['all', 'All'],
      ['upcoming', 'Upcoming'],
      ['done', 'Done'],
    ] as const) {
      const expected = rows.filter((row) => meetingInFilter(show, row.group)).length;
      expect(html).toContain(`${word}<span class="ux-segment-count"> ${expected}</span>`);
    }
  });

  it('opens the Done disclosure and says "No upcoming meetings." when every meeting is over', async () => {
    const { meetingsOpenRows } = await load('app/account/meetings/meetings-list-v18');
    const html = await renderMany(many(0, 12));
    expect(html).toContain('No upcoming meetings.');
    expect(html).toMatch(/<details class="account-fold work18-done" open="">/);
    expect(html).toMatch(/Done <span class="work18-count">12<\/span>/);
    // Only Done exists, so its disclosure is forced open and keeps the cap that holds the page-length budget.
    expect(rowCount(html)).toBe(meetingsOpenRows);
    expect(html).toContain('Show All 12 Meetings');
  });

  it('caps a list of twelve upcoming meetings with no Done: open block, counted button, no disclosure', async () => {
    const { meetingsOpenRows } = await load('app/account/meetings/meetings-list-v18');
    const html = await renderMany(many(12, 0));
    expect(rowCount(html)).toBe(meetingsOpenRows);
    expect(html).toContain('Show All 12 Meetings');
    expect(html).not.toContain('<details');
  });

  it('keeps the empty states, the Show All and Show Fewer words and the filter branches in the source', () => {
    const list = source('app/account/meetings/meetings-list-v18.tsx');
    expect(list).toContain("expanded ? 'Show Fewer' : `Show All ${rows.length} Meetings`");
    expect(list).toContain(
      "show === 'done' ? 'No meetings are done yet.' : 'No upcoming meetings.'",
    );
    // Filter Upcoming shows the open block only; filter Done shows its rows open with no disclosure.
    expect(list).toContain("show !== 'done' ? (");
    expect(list).toContain("show === 'all' && done.length > 0 ? (");
    expect(list).toContain("show === 'done' ? <MeetingRows rows={done}");
    expect(list).toContain('aria-expanded={expanded}');
    expect(list).toContain('aria-controls={listId}');
    expect(list).toContain('<div className="work18-pills" lang="en">');
  });

  it('keeps the many-meetings block compact: its heading is the small label, not the page h2, and the long page adds its modifier', async () => {
    const css = source('app/account/my-work-v18.css');
    // The page's own `.operator-page h2` rule (margin 20px, 24px serif) would win over a lone class.
    expect(css).toMatch(/\.work18 \.work18-h2,/);
    expect(css).toMatch(/\.work18 > \.work18-done \{\s*margin-block: 0;/);
    expect(css).toMatch(/\.work18\.work18-many \{\s*gap: var\(--space-3\);/);
    expect(await renderMany(many(9, 3))).toContain('class="work18 work18-many"');
    expect(await renderMany(many(3, 2))).not.toContain('work18-many');
  });

  it('has no forbidden word, no em dash and no text-transform in what it adds', async () => {
    const html = await renderMany(many(9, 3));
    expectNoForbidden(
      html,
      ['Show More', 'Coming up', 'Done and past', 'Your Requests', 'not needed'],
      seen,
    );
    // The check can fail (mutant): a leaked old word is found.
    expect(
      findForbidden(html.replace('Show All 9 Meetings', 'Show More'), ['Show More'], seen),
    ).not.toEqual([]);
    expect(html).not.toMatch(/ — | – /);
    const list = source('app/account/meetings/meetings-list-v18.tsx');
    expect(list).not.toMatch(/—|–/);
    const css = source('app/account/my-work-v18.css');
    const block = css.slice(css.indexOf('.work18-block {'), css.indexOf('/* A quiet line'));
    expect(block).toContain('.work18-done.account-fold > summary');
    // The summary stays a list item, so the browser draws the disclosure marker (the fold's flex summary would lose it).
    const summary = block.slice(block.indexOf('.work18-done.account-fold > summary {'));
    const summaryBody = summary.slice(summary.indexOf('{') + 1, summary.indexOf('}'));
    expect(summaryBody).toContain('display: list-item;');
    expect(summaryBody).toContain('min-height: 44px;');
    expect(summaryBody).toContain('padding-block: var(--space-2);');
    expect(summaryBody).not.toMatch(/display:\s*(flex|grid|inline-flex)|list-style/);
    expect(block).not.toMatch(/text-transform|—|–|#[0-9a-f]{3,6}\b|rgb|hsl|font-size: \d/i);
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
      'Reports appear here when the Corridra team delivers them. You do not need to save anything.',
    );
    expect(render(DeliveredReportsV18, { ...args, read: { state: 'failed' } })).toContain(
      'Your reports could not be loaded just now.',
    );
    expect(source('app/account/page.tsx')).toContain(
      'A report does not confirm a meeting, an order or a payment.',
    );
  });
});

describe('v18 My Work, the saved requests follow the business Acting for (review fix F10)', () => {
  const saved = (id: string, workspaceId: string, withdrawn = false) => ({
    id,
    workspaceId,
    withdrawn,
  });
  const rows = [saved('r1', acme), saved('r2', dhaka), saved('r3', acme, true)];

  it('keeps only the chosen business, with its withdrawn count of the loaded ones', async () => {
    const { scopeSavedRequests } = await load('app/account/saved-requests-scope');
    const one = scopeSavedRequests(rows, acme, ['r3', 'elsewhere']);
    expect(one.ofBusiness.map((r: { id: string }) => r.id)).toEqual(['r1', 'r3']);
    expect(one.loadedWithdrawn.map((r: { id: string }) => r.id)).toEqual(['r3']);
    // A withdrawal on a page not loaded has no business to count under, so it is not counted here.
    expect(one.withdrawnCount).toBe(1);
    // With none chosen every request stays and the withdrawals on unloaded pages are counted, as before.
    const all = scopeSavedRequests(rows, null, ['r3', 'elsewhere']);
    expect(all.ofBusiness).toHaveLength(3);
    expect(all.withdrawnCount).toBe(2);
    // Mutant: a filter that ignored the business would keep the other business's request.
    expect(one.ofBusiness.some((r: { id: string }) => r.id === 'r2')).toBe(false);
  });

  it('says when the chosen business has none among what is loaded, and offers more only when there is more', async () => {
    const { emptySavedWords } = await load('app/account/saved-requests-scope');
    const base = { showFilter: false, filter: 'active', business: true, anyLoaded: true };
    expect(emptySavedWords({ ...base, more: false })).toBe('No saved requests for this business.');
    expect(emptySavedWords({ ...base, more: true })).toContain('among the ones loaded');
    expect(emptySavedWords({ ...base, more: true })).toContain('Load More Saved Requests');
    expect(emptySavedWords({ ...base, business: false, more: false })).toBe(
      'No saved requests yet. Choose a workspace to send your first one.',
    );
    expect(emptySavedWords({ ...base, showFilter: true, filter: 'withdrawn', more: false })).toBe(
      'No withdrawn requests.',
    );
  });

  it('draws the same "Showing <business>. Show All Businesses" note, and none with no business chosen', async () => {
    const { CustomerRequests } = await load('app/account/customer-requests');
    const { BusinessNote } = await load('components/ux/acting-for-menu');
    const props = { subject: 's', issuer: 'i', statuses: ['OPEN'] };
    const on = render(CustomerRequests, {
      ...props,
      business: { id: acme, note: createElement(BusinessNote, { name: 'Acme Textiles' }) },
    });
    expect(on).toContain('Showing <b dir="auto">Acme Textiles</b>.');
    expect(on).toContain('Show All Businesses');
    expect(on).toContain('Saved requests');
    const off = render(CustomerRequests, props);
    expectNoForbidden(off, ['Showing', 'Show All Businesses'], { html: true });
    expect(findForbidden(on, ['Showing', 'Show All Businesses'], { html: true })).not.toEqual([]);
  });

  it('the page hands the chosen business to the saved requests only with v18 on, and Restore and Withdraw are kept', () => {
    const page = source('app/account/page.tsx');
    // The one list: the page gives the island's inputs to the list, and the list hands it the business chosen.
    expect(page).toContain('requests: requestIssuer');
    expect(page).not.toContain('note: <BusinessNote name={workBusiness.name} />');
    expect(source('app/account/work-list-v18.tsx')).toContain('businessId={business?.id ?? null}');
    // The off-state block (the earlier layout) does not pass it.
    const off = page.slice(page.indexOf('saved={'));
    expect(off.slice(0, off.indexOf('/>'))).not.toContain('business=');
    for (const file of ['app/account/customer-requests.tsx', 'app/account/my-work-requests.tsx']) {
      const requests = source(file);
      expect(requests).toContain('Restore Request');
      expect(requests).toContain('Withdraw Request');
    }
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
