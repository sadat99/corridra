import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

// Customer account v18 Delegations (gap spec 8, 10 and 11; canvas artboards 6, 14, 8 and 15; owner, 29 Nov 2026, relayed
// via G77: back-arrow context links, pill filters and buttons, progress bars with their words). The hub has the canvas
// title, three cards, the pill filter All, I organise and I take part with counts and one row per delegation that the
// existing reads return. Managed by Corridra, places counts, stages and statuses the reads do not hold are not drawn.
// With CORRIDRA_UX_ACCOUNT_V18 at "false" the three pages are as they were.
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
vi.doMock(web.resolve('next/navigation'), () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/',
}));
const load = async (path: string) => await import(/* @vite-ignore */ `../../apps/web/${path}`);
const render = (type: unknown, props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(createElement(type, props));
const source = (path: string) => readFileSync(resolve('apps/web', path), 'utf8');

const workspaceId = '22222222-2222-4222-8222-222222222222';
const list = (items: Record<string, unknown>[] = []) => ({
  items,
  unreadable: [],
  partial: false,
  skippedWorkspaces: 0,
  workspaces: [{ id: workspaceId, name: 'Acme Textiles' }],
});
const programme = (id: string, title: string | null) => ({
  key: `programme:${id}`,
  kind: 'programme',
  id,
  workspaceId,
  family: 'ORGANISE',
  title,
  status: '',
  at: '2026-11-03T09:00:00Z',
  atKind: 'created',
  href: `/account/delegations/${workspaceId}`,
});
const registration = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  status: 'REGISTERED',
  name: 'Dhaka buyers programme',
  displayLabel: 'Rahim Textiles',
  consentedAt: '2026-11-05T09:00:00Z',
  programmeId: '33333333-3333-4333-8333-333333333333',
  ...over,
});
const regId = '44444444-4444-4444-8444-444444444444';

describe('the hub rows', () => {
  it('lists the programmes the work list holds and the current registrations, and nothing else', async () => {
    const { organiseRows, participateRows } = await load(
      'app/account/delegation-hub/delegation-rows.ts',
    );
    const organise = organiseRows(
      list([
        programme('p1', 'Guangzhou buying trip'),
        { ...programme('p2', null), kind: 'request', key: 'request:p2' },
      ]),
    );
    expect(organise).toHaveLength(1);
    expect(organise[0]).toMatchObject({
      role: 'organise',
      title: 'Guangzhou buying trip',
      line: 'Acme Textiles',
      href: `/account/delegations/${workspaceId}`,
      dateWords: 'Created',
    });
    expect(organise[0].date).toMatch(/Nov 2026/);
    const own = participateRows([
      registration(regId),
      registration('55555555-5555-4555-8555-555555555555', {
        status: 'WITHDRAWN',
        name: undefined,
      }),
      registration('66666666-6666-4666-8666-666666666666', { status: 'REVOKED', name: undefined }),
    ]);
    expect(own).toHaveLength(1);
    expect(own[0]).toMatchObject({
      role: 'participate',
      title: 'Dhaka buyers programme',
      line: 'Rahim Textiles',
      href: `/account/delegations#registration-${regId}`,
      dateWords: 'Registered',
    });
    // A row carries no stage, status or places count: the reads do not hold one.
    for (const row of [...organise, ...own]) {
      expect(row).not.toHaveProperty('status');
      expect(row).not.toHaveProperty('places');
    }
  });

  it('gives a programme with no name the plain word, never an empty title', async () => {
    const { organiseRows } = await load('app/account/delegation-hub/delegation-rows.ts');
    expect(organiseRows(list([programme('p1', null)]))[0].title).toBe('Programme');
  });
});

describe('the hub list', () => {
  const rows = async () => {
    const { organiseRows, participateRows } = await load(
      'app/account/delegation-hub/delegation-rows.ts',
    );
    return [
      ...organiseRows(list([programme('p1', 'Guangzhou buying trip')])),
      ...participateRows([registration(regId)]),
    ];
  };
  const props = { organisePartial: false, participatePartial: false, unread: false };

  it('draws the pill filter with counts and no Managed by Corridra segment', async () => {
    const { DelegationList } = await load('app/account/delegation-hub/delegation-list.tsx');
    const html = render(DelegationList, { ...props, rows: await rows() });
    expect(html).toMatch(/All<span class="ux-segment-count"> 2<\/span>/);
    expect(html).toMatch(/I organise<span class="ux-segment-count"> 1<\/span>/);
    expect(html).toMatch(/I take part<span class="ux-segment-count"> 1<\/span>/);
    expect(html).not.toContain('Managed by Corridra');
    expect(html).toContain('Guangzhou buying trip');
    expect(html).toContain('Dhaka buyers programme');
    expect(html).toContain('>Organise<');
    expect(html).toContain('>Participate<');
    expect(html).toContain('Acme Textiles');
    expect(html).not.toMatch(/\d+ of \d+/);
    expect(html).not.toMatch(/ — | – /);
  });

  it('says "N+" while a list may be longer than what was read', async () => {
    const { DelegationList } = await load('app/account/delegation-hub/delegation-list.tsx');
    const html = render(DelegationList, {
      ...props,
      organisePartial: true,
      rows: await rows(),
    });
    expect(html).toContain(' 2+');
    expect(html).toContain(' 1+');
    // The participant list was read to its end, so its count has no plus.
    expect(html).toMatch(/I take part<span class="ux-segment-count"> 1<\/span>/);
  });

  it('with nothing to list, says so; when a read failed, says that and offers a retry', async () => {
    const { DelegationList } = await load('app/account/delegation-hub/delegation-list.tsx');
    const empty = render(DelegationList, { ...props, rows: [] });
    expect(empty).toContain('You are not organising or taking part in a delegation yet.');
    expect(empty).not.toContain('ux-segment');
    const failed = render(DelegationList, { ...props, rows: [], unread: true });
    expect(failed).toContain('We could not check everything just now.');
    expect(failed).toContain('Try again');
    expect(failed).not.toContain('not organising or taking part');
  });
});

describe('the hub cards', () => {
  it('are the three canvas cards; only Organise is filled; every action is Title Case', async () => {
    const { DelegationCards } = await load('app/account/delegation-hub/delegation-cards.tsx');
    const html = render(DelegationCards, {
      organiseHref: '/account/delegations/organise',
      participateHref: '/account/delegations',
    });
    for (const text of [
      'Organise a delegation',
      'Invite companies, confirm places, set fees, plan the days and report. Owners and admins of a business.',
      'Participate in a delegation',
      'Apply, confirm your place, declare payment and see results. Open to anyone with the invitation or public page.',
      'Ask Corridra to run one',
      'A managed delegation request with a Corridra team, like any other request.',
    ])
      expect(html).toContain(text);
    expect(html).toMatch(/class="button deleg18-btn"[^>]*>Organise</);
    expect(html).toMatch(
      /class="button button-secondary deleg18-btn"[^>]*href="\/account\/delegations"[^>]*>Join or Continue</,
    );
    expect(html).toContain('href="/account/delegations/assist"');
    expect(html).toContain('>Request Assistance<');
    expect(html.match(/class="button deleg18-btn"/g)).toHaveLength(1);
    expect(html).not.toMatch(/Open Organise|Open Participate|Read how it works/);
    expect(html).not.toMatch(/ — | – /);
  });

  it('keeps "Coming soon" instead of a link for a page that is switched off', async () => {
    const { DelegationCards } = await load('app/account/delegation-hub/delegation-cards.tsx');
    const html = render(DelegationCards, {});
    expect(html).toContain('Coming soon');
    expect(html).not.toContain('href="/account/delegations/organise"');
    expect(html).toContain('href="/account/delegations/assist"');
  });
});

describe('the hub page', () => {
  it('has the canvas title and helper, three cards then the list, and does not exist with the switch at "false"', () => {
    const page = source('app/account/delegation-hub/page.tsx');
    expect(page).toContain("if (!uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')) notFound();");
    expect(page).toContain('title={delegationsTitle}');
    expect(page).toContain('frame={{ helper: delegationsHelper }}');
    const copy = source('app/account/frame-copy.ts');
    expect(copy).toContain("export const delegationsTitle = 'Delegations.';");
    expect(copy).toContain(
      'Group trips and programmes. Organise your own, take part in one, or ask Corridra to run one for you.',
    );
    // The reads are the account's own: the work list and the participant read, never a query of their own.
    const read = source('app/account/delegation-hub/read-delegations.ts');
    expect(read).toContain('loadWorkItems(subject, issuer)');
    expect(read).toContain('services.customerParticipants.own(');
  });

  it('three cards are one column below 64rem of content width and three from it', () => {
    const css = source('app/account/delegation-hub/delegation-hub.css');
    expect(css).toContain('@container deleg18 (min-width: 64rem)');
    expect(css).toContain('grid-template-columns: repeat(3, minmax(0, 1fr));');
  });
});
