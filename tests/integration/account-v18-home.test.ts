import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { expectNoForbidden, findForbidden } from './support/forbidden-words';
import { buildMoveModel, type MoveInput } from '../../apps/web/lib/move-cards';
import { inProgressOf, workItemOfTask } from '../../apps/web/app/account/move/journeys';
import type { WorkItem } from '../../apps/web/lib/work-items/types';

// Customer account v18 Home (canvas artboard 1; owner, 29 Nov 2026: "Home without the Today card and lanes"; the canvas of
// 3 Dec 2026): Needs you, In progress with type chips (cap of three and See All), Next meeting and Recent updates, the
// business Acting for applied to lists already read, the journey words Buying, Selling and Delegations. With the v18
// switch at "false" Home is exactly what it was.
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

const acme = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Atelier Rahman',
  role: 'owner',
} as const;
const dhaka = {
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Dhaka Knits',
  role: 'owner',
} as const;
const empty: MoveInput = { workspaces: [], drafts: [], quotes: [], companyLinks: [], requests: [] };
const busy = buildMoveModel({
  ...empty,
  workspaces: [acme, dhaka],
  drafts: [
    { id: 'd1', workspaceId: acme.id, title: 'Cutting machine', updatedAt: '2026-10-01T00:00:00Z' },
    { id: 'd2', workspaceId: dhaka.id, title: 'Loom', updatedAt: '2026-10-02T00:00:00Z' },
  ],
});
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
const requests: WorkItem[] = [
  item({
    key: 'request:r1',
    workspaceId: acme.id,
    reference: 'RQ-000108',
    route: { from: 'BD', to: 'CN' },
  }),
  item({
    key: 'request:r2',
    workspaceId: dhaka.id,
    family: 'SELL',
    title: 'Sell in the UAE',
    status: 'MEETINGS',
    at: '2026-11-26T09:00:00Z',
  }),
];
const cardOf = (workspaceId: string) => busy.cards.find((card) => card.href.includes(workspaceId))!;
const homeOf = (business: { id: string; name: string } | null, progress = requests) => ({
  business,
  taskWork: {
    [cardOf(acme.id).id]: { workspaceId: acme.id, reference: 'RQ-000112' },
    [cardOf(dhaka.id).id]: { workspaceId: dhaka.id },
  },
  progress: inProgressOf({ items: progress }, new Set()),
  businessNames: { [acme.id]: acme.name, [dhaka.id]: dhaka.name },
});
const taskJourneys = Object.fromEntries(
  busy.cards.map((card) => [card.id, card.href.includes(acme.id) ? 'source' : 'sell']),
);

// Words are checked on what is read, with generated ids (a business or request id such as "5fee39aa-...") and dates taken
// out first. Class names, attributes, the arrow glyphs and `>0<` stay plain markup checks: no id can spell them.
const seen = { html: true };
const seenAnyCase = { html: true, ignoreCase: true };
const v18Words = ['Buying', 'Delegations', 'In progress', 'Next meeting', 'Recent updates'];

describe('the forbidden-word checks of this file', () => {
  it('catches a leaked word (mutant) and ignores a generated id', () => {
    const leak = '<h2>In progress</h2><p>Not Needed here</p>';
    expect(findForbidden(leak, v18Words, seen)).not.toEqual([]);
    expect(findForbidden(leak, ['not needed'], seenAnyCase)).not.toEqual([]);
    const id =
      '<a href="/account/requests/5fee39aa-1c2d-4e0b-9a42-0c6f1d8e2b37" data-key="request:5fee39aa">Open</a>';
    expect(findForbidden(id, [...v18Words, 'fee'], seen)).toEqual([]);
    expect(
      findForbidden('<time dateTime="2026-11-27T09:00:00Z">Today</time>', ['T09', '27T'], seen),
    ).toEqual([]);
  });
});

describe('v18 Home, switch off', () => {
  it('draws the Today card, the lanes and the earlier words when no v18 data is handed over', async () => {
    const { MoveView } = await load('app/account/move/move-view');
    const html = render(MoveView, {
      model: busy,
      startHref: '/plan',
      accountV18: false,
      taskJourneys,
    });
    expect(html).toContain('move-today');
    expect(html).toContain('move-lanes');
    expect(html).not.toContain('move18');
    expect(html).not.toContain('data-account');
    expectNoForbidden(html, v18Words, seen);
    expect(html).toContain('Waiting for you');
  });

  it('keeps the work list item as it was and hands v18 data over only with the switch on', () => {
    const page = source('app/account/move/page.tsx');
    expect(page).toContain("const accountV18 = uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18');");
    expect(page).toContain(
      'const acting = accountV18 ? await actingForView(params.business) : null;',
    );
    expect(page).toContain('if (accountV18) {');
    expect(page).toContain('business={home?.business?.name}');
    const load = source('lib/work-items/load.ts');
    expect(load).toContain('...(accountV18 ? routeOf(original) : {}),');
    expect(load).toContain('(journeyModesOn() || accountV18)');
    const account = source('app/account/page.tsx');
    expect(account).toMatch(/view === 'home' && uxSwitchOn\('CORRIDRA_UX_ACCOUNT_V18'\)/);
  });

  it('keeps the compact stage bar silent about stages with no record unless asked', async () => {
    const { StageBar } = await load('components/mr/stage-bar');
    const off = render(StageBar, { status: 'OUTREACH' });
    expectNoForbidden(off, ['not tracked'], seenAnyCase);
    const on = render(StageBar, { status: 'OUTREACH', trackedWords: true });
    expect(on).toContain('Compare, Not tracked yet');
    expect(on).toContain('Decide, Not tracked yet');
    expectNoForbidden(on, ['not needed'], seenAnyCase);
  });
});

describe('v18 Home, switch on', () => {
  it('draws two columns with cards and rows, and no Today card, lanes or Latest card', async () => {
    const { MoveView } = await load('app/account/move/move-view');
    const html = render(MoveView, {
      model: busy,
      startHref: '/plan',
      taskJourneys,
      home: homeOf(null),
    });
    expect(html).toContain('data-account="v18"');
    expect(html).toContain('>Needs you<');
    expect(html).toContain('In progress');
    expectNoForbidden(html, ['Needs your attention'], seen);
    expect(html).not.toMatch(/move-today|move-lanes/);
    expectNoForbidden(html, ['Waiting on others', 'Your most recent request'], seen);
    // One filled action, the other outlined; Title Case.
    expect(html).toContain(`class="button move18-btn" href="${busy.cards[0]!.href}"`);
    expect(html).toContain('class="button button-secondary move18-btn"');
    expect(html).toContain('Finish and Send');
    // The reference travels with the task; the route is words with flags, never an arrow glyph.
    expect(html).toContain('RQ-000112');
    expect(html).toContain('RQ-000108');
    expect(html).toContain('Bangladesh');
    expect(html).toContain('data-flag="bd"');
    expect(html).not.toMatch(/→|->|&rarr;/);
    // Journey words of the canvas, never the earlier ones.
    expect(html).toContain('Buying');
    expect(html).toContain('Selling');
    expectNoForbidden(html, ['Sourcing', 'Organising'], seen);
    // The mini bar is named and a stage with no record is never "not needed".
    expect(html).toContain('aria-label="Source suppliers in China"');
    expect(html).toContain('Not tracked yet');
    expectNoForbidden(html, ['not needed'], seenAnyCase);
    expect(html).toContain('Source suppliers in China');
  });

  it('applies the chosen business to cards, counts and rows, and says so', async () => {
    const { MoveView } = await load('app/account/move/move-view');
    const html = render(MoveView, {
      model: busy,
      startHref: '/plan',
      taskJourneys,
      home: homeOf({ id: acme.id, name: acme.name }),
    });
    expect(html).toContain('One thing needs you');
    expect(html).toContain('/account/drafts/' + acme.id);
    expect(html).not.toContain('/account/drafts/' + dhaka.id);
    expect(html).toContain('Source suppliers in China');
    expectNoForbidden(html, ['Sell in the UAE'], seen);
    expect(html).toContain('Showing <b dir="auto">Atelier Rahman</b>.');
    expect(html).toContain('Show All Businesses');
  });

  it('says a business has nothing, by name, with the way back, instead of a bare empty list', async () => {
    const { MoveView } = await load('app/account/move/move-view');
    const other = { id: '33333333-3333-4333-8333-333333333333', name: 'Karim Trading' };
    const html = render(MoveView, {
      model: busy,
      startHref: '/plan',
      taskJourneys,
      home: homeOf(other),
    });
    expect(html).toContain('Nothing here');
    expect(html).toContain('Karim Trading');
    expect(html).toContain('Show All Businesses');
    expect(html).toContain('Nothing else is in progress here.');
    expect(html).not.toMatch(/>0</);
    // A task the work list could not place in a business is counted, never silently hidden.
    const unplaced = render(MoveView, {
      model: busy,
      startHref: '/plan',
      home: { ...homeOf(other), taskWork: {} },
    });
    expect(unplaced).toContain('2 more things need you under All Businesses.');
    expect(unplaced).not.toMatch(/>0</);
  });

  it('keeps the all caught up state with Start a Request, and the honest unreadable lines', async () => {
    const { MoveView } = await load('app/account/move/move-view');
    const none = { business: null, taskWork: {}, progress: [], businessNames: {} };
    const calm = render(MoveView, { model: buildMoveModel(empty), startHref: '/plan', home: none });
    // The canvas words: nothing needs you, and a person with no request is told how to start one.
    expect(calm).toContain('Nothing needs you right now.');
    expect(calm).toContain('We will tell you here when something does.');
    expect(calm).toContain('No requests yet');
    expect(calm).toContain('Start one and it will show up here.');
    expect(calm).toContain('New Request');
    expectNoForbidden(calm, ['all caught up'], seen);
    const unread = render(MoveView, {
      model: buildMoveModel(empty),
      startHref: '/plan',
      home: none,
      unreadable: true,
    });
    expectNoForbidden(unread, ['all caught up'], seen);
    expect(unread).toContain('We cannot say yet what else is in progress.');
    // The error is an alert with the canvas words; nothing says there is no work.
    expect(unread).toContain('role="alert"');
    expect(unread).toContain('We could not load your work. Try again.');
    expectNoForbidden(unread, ['No requests yet'], seen);
    expect(unread).not.toMatch(/>0</);
  });

  it('opens three rows, with See All to My Work and the type chips over the list only', async () => {
    const { MoveView } = await load('app/account/move/move-view');
    const many = Array.from({ length: 7 }, (_, i) =>
      item({ key: `request:m${i}`, workspaceId: acme.id, at: `2026-11-2${i}T09:00:00Z` }),
    );
    const html = render(MoveView, {
      model: buildMoveModel(empty),
      startHref: '/plan',
      home: homeOf(null, many),
    });
    expect(html.match(/class="move18-row"/g)).toHaveLength(3);
    expect(html).toContain('href="/account?view=work"');
    expect(html).toContain('See All');
    expectNoForbidden(html, ['Show 2 More', 'Show 4 More'], seen);
    // Four chips in the canvas order; the pressed one is All. The journey filter row of Home is gone.
    const chips =
      html.match(/<button type="button" class="move18-chip"[^>]*>[^<]*<\/button>/g) ?? [];
    expect(chips.map((chip) => chip.replace(/<[^>]*>/g, ''))).toEqual([
      'All',
      'Buying',
      'Selling',
      'Delegations',
    ]);
    expect(chips[0]).toContain('aria-pressed="true"');
    expect(html).not.toContain('move-seg');
  });

  it('draws Next meeting only with a confirmed meeting, and Recent updates as one row per event', async () => {
    const { MoveView } = await load('app/account/move/move-view');
    const base = homeOf(null);
    const without = render(MoveView, {
      model: buildMoveModel(empty),
      startHref: '/plan',
      home: base,
    });
    expectNoForbidden(without, ['Next meeting'], seen);
    // No event, no row: one honest line, never a made-up update.
    expect(without).toContain('Recent updates');
    expect(without).toContain('Replies and reports from the Corridra team appear here.');
    const html = render(MoveView, {
      model: buildMoveModel(empty),
      startHref: '/plan',
      home: {
        ...base,
        nextMeeting: {
          name: 'Northgate Retail',
          when: '8 Dec 2026, 10:00 (Dhaka)',
          place: 'Video call',
          status: 'Scheduled',
          href: '/account/rooms/r2?view=meetings',
        },
        updates: [
          {
            key: 'reply:r2',
            title: 'The Corridra team replied',
            line: 'Sell in the UAE · 2 Dec 2026',
            href: '/account/requests/r2',
          },
        ],
      },
    });
    expect(html).toContain('Next meeting');
    expect(html).toContain('Northgate Retail');
    expect(html).toContain('Video call');
    expect(html).toContain('The Corridra team replied');
    expect(html).toContain('href="/account/requests/r2"');
    expectNoForbidden(html, ['Replies and reports from the Corridra team appear here.'], seen);
  });

  it('keeps the reading order the same at every width: Needs you, In progress, Next meeting, Recent updates', async () => {
    const { MoveView } = await load('app/account/move/move-view');
    const html = render(MoveView, {
      model: busy,
      startHref: '/plan',
      taskJourneys,
      home: {
        ...homeOf(null),
        nextMeeting: {
          name: 'Northgate',
          when: 'Tue',
          place: 'Video call',
          status: 'Scheduled',
          href: '/x',
        },
      },
    });
    const at = (word: string) => html.indexOf(`>${word}<`);
    expect(at('Needs you')).toBeGreaterThan(-1);
    expect(at('Needs you')).toBeLessThan(at('In progress'));
    expect(at('In progress')).toBeLessThan(at('Next meeting'));
    expect(at('Next meeting')).toBeLessThan(at('Recent updates'));
    const css = source('app/account/move/move-v18.css');
    expect(css).toContain('grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr)');
    expect(css).toContain('border: 2px solid var(--brand)');
    expect(css).toContain('var(--radius-card-v18)');
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|box-shadow: 0 0/);
  });

  it('greets with the business only when one is chosen', async () => {
    const { Greeting } = await load('app/account/move/greeting');
    expect(render(Greeting, { name: 'Amina Rahman', business: 'Atelier Rahman' })).toContain(
      ' · acting for <b class="move-greeting-business" dir="auto">Atelier Rahman</b>',
    );
    expectNoForbidden(render(Greeting, { name: 'Amina Rahman' }), ['acting for'], seen);
    // Canvas: the first name after the part of the day, and "Welcome back" when there is no name.
    expect(render(Greeting, { name: 'Amina Rahman', accountV18: true })).toMatch(
      /^(Hello|Good (morning|afternoon|evening)), Amina$/,
    );
    expect(render(Greeting, { name: null, accountV18: true })).toBe('Welcome back');
    expect(render(Greeting, { name: 'amina@example.com', accountV18: true })).toBe('Welcome back');
    expect(render(Greeting, { name: null })).toBe('Hello');
  });
});

describe('v18 Home data', () => {
  it('finds the work item of a task, and keeps tasks out of In progress', () => {
    const list = { items: requests };
    expect(workItemOfTask(list, { kind: 'move', id: 'x', requestId: 'r1' })?.reference).toBe(
      'RQ-000108',
    );
    const rows = inProgressOf(list, new Set(['request:r1']));
    expect(rows.map((row) => row.key)).toEqual(['request:r2']);
    expect(inProgressOf(list, new Set())[0]).toMatchObject({
      reference: 'RQ-000108',
      route: { from: 'BD', to: 'CN' },
    });
  });

  it('shows the work of the chosen business on /account Home and the way back', async () => {
    const { HomeWorkView } = await load('app/account/home-work');
    const list = {
      items: requests,
      unreadable: [],
      partial: false,
      skippedWorkspaces: 0,
      workspaces: [],
    };
    const own = render(HomeWorkView, { list, business: { id: acme.id, name: acme.name } });
    expect(own).toContain('Source suppliers in China');
    expectNoForbidden(own, ['Sell in the UAE'], seen);
    expect(own).toContain('Showing <b dir="auto">Atelier Rahman</b>.');
    const none = render(HomeWorkView, { list, business: { id: 'other', name: 'Karim Trading' } });
    expect(none).toContain('Nothing here for');
    expect(none).toContain('Show All Businesses');
    const all = render(HomeWorkView, { list });
    expect(all).toContain('Sell in the UAE');
    expectNoForbidden(all, ['Showing'], seen);
  });
});
