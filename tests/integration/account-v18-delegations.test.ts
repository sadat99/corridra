import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoForbidden, findForbidden } from './support/forbidden-words';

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
vi.mock('../../apps/web/components/customer-shell', () => ({
  CustomerShell: ({
    children,
    title,
    frame,
  }: {
    children: unknown;
    title: string;
    frame?: { context?: unknown; helper?: unknown };
  }) =>
    createElement(
      'main',
      { 'data-title': title },
      frame?.context as never,
      createElement('h1', null, title),
      frame?.helper as never,
      children as never,
    ),
}));
const participant = vi.hoisted(() => ({
  registrations: [] as Record<string, unknown>[],
  status: 'ready' as 'loading' | 'ready' | 'denied' | 'unavailable' | 'failed',
  visible: true,
}));
vi.mock('../../apps/web/app/account/delegations/participant-client', () => ({
  useParticipantView: () => ({
    status: participant.status,
    visible: participant.visible,
    busy: false,
    pending: null,
    notice: '',
    result: null,
    data:
      participant.status === 'ready'
        ? {
            registrations: participant.registrations,
            invitations: [],
            nextRegistrationAfter: null,
            nextInvitationAfter: null,
          }
        : null,
    load: () => {},
    send: () => {},
    deny: () => {},
  }),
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

// Words are checked on what is read, with generated ids (programme, registration and request ids such as "5fee39aa-...")
// and dates taken out first. Tags, classes, hrefs and the arrow glyph (`<details`, `ux-segment`, `join18`) stay plain markup
// checks: no id can spell them.
const seen = { html: true };
const seenAnyCase = { html: true, ignoreCase: true };

describe('the forbidden-word checks of this file', () => {
  it('catches a leaked word (mutant) and ignores a generated id', () => {
    const leak = '<p>Managed by Corridra</p><p>Step 2 of 6</p><button>Start a Request</button>';
    expect(findForbidden(leak, ['Managed by Corridra'], seen)).not.toEqual([]);
    expect(findForbidden(leak, [/\d+ of \d+/], seen)).not.toEqual([]);
    expect(findForbidden('<p>Not Signed In</p>', ['not signed in'], seenAnyCase)).not.toEqual([]);
    const id =
      '<a href="/account/delegations#registration-5fee39aa-1c2d-4e0b-9a42-0c6f1d8e2b37" id="registration-5fee39aa-1c2d-4e0b-9a42-0c6f1d8e2b37">Open</a>';
    expect(findForbidden(id, ['Managed by Corridra', 'Step ', 'fee'], seen)).toEqual([]);
  });
});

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
  const props = {
    partial: false,
    unread: false,
    startHref: '/account/request/abc?goal=delegation',
    stepsOn: false,
    subject: 's',
    issuer: 'i',
  };

  it('Taking part draws one card per registration: name, "Registration · date", Continue; no step is claimed without the reads', async () => {
    const { DelegationList } = await load('app/account/delegation-hub/delegation-list.tsx');
    const html = render(DelegationList, {
      ...props,
      tab: 'taking-part',
      rows: await rows(),
      joinHref: '/account/delegations?join=1',
    });
    expect(html).toContain('Dhaka buyers programme');
    expect(html).toMatch(/Registration · \d+ Nov 2026/);
    expect(html).toMatch(/href="\/account\/delegations#registration-[^"]+"[^>]*>Continue</);
    // The organised programme is on the other tab, and no step is drawn while nothing has read one.
    expectNoForbidden(html, ['Guangzhou buying trip', /\d+ of \d+/, 'No place yet'], seen);
    expect(html).not.toContain('deleg18-dots');
    // The way to an invitation code or link is one quiet link, not a card.
    expect(html).toMatch(
      /href="\/account\/delegations\?join=1"[^>]*>I have an invitation code or a link</,
    );
    expect(html).not.toMatch(/ — | – /);
  });

  it('Organising draws the programme with "Your programme" and Review Applications, and no status, places or count', async () => {
    const { DelegationList } = await load('app/account/delegation-hub/delegation-list.tsx');
    const html = render(DelegationList, { ...props, tab: 'organising', rows: await rows() });
    expect(html).toContain('Guangzhou buying trip');
    expect(html).toContain('Your programme');
    expect(html).toContain('Acme Textiles');
    expect(html).toMatch(
      new RegExp(`href="/account/delegations/${workspaceId}"[^>]*>Review Applications<`),
    );
    expectNoForbidden(
      html,
      [
        'Dhaka buyers programme',
        'Published',
        'applications ·',
        /\d+ places/,
        'Managed by Corridra',
      ],
      seen,
    );
  });

  it('says the empty sentence of each tab with one Start a Request action to the delegation goal', async () => {
    const { DelegationList } = await load('app/account/delegation-hub/delegation-list.tsx');
    const taking = render(DelegationList, { ...props, tab: 'taking-part', rows: [] });
    expect(taking).toContain('You are not taking part in a delegation yet.');
    expect(taking).toMatch(/href="\/account\/request\/abc\?goal=delegation"[^>]*>Start a Request</);
    const organising = render(DelegationList, { ...props, tab: 'organising', rows: [] });
    expect(organising).toContain('You are not organising a delegation yet.');
    expect(organising).toMatch(/>Start a Request</);
    expectNoForbidden(organising, ['not taking part'], seen);
  });

  it('with a read that failed and nothing to show, says so as an alert with a way to try again; with rows, a quiet status', async () => {
    const { DelegationList } = await load('app/account/delegation-hub/delegation-list.tsx');
    const failed = render(DelegationList, { ...props, tab: 'taking-part', rows: [], unread: true });
    expect(failed).toContain(
      '<p role="alert" lang="en">We could not load your delegations. Try again.</p>',
    );
    expect(failed).toMatch(/href="\/account\/delegation-hub\?tab=taking-part"[^>]*>Try Again</);
    expectNoForbidden(failed, ['not taking part'], seen);
    const some = render(DelegationList, {
      ...props,
      tab: 'taking-part',
      rows: await rows(),
      unread: true,
    });
    expect(some).toContain('Dhaka buyers programme');
    expect(some).toContain('This list may be longer than what we could read.');
    expect(some).not.toContain('role="alert"');
  });

  it('there is no filter, no Managed by Corridra segment and no bulk assign', async () => {
    const { DelegationList } = await load('app/account/delegation-hub/delegation-list.tsx');
    const html = render(DelegationList, { ...props, tab: 'taking-part', rows: await rows() });
    expect(html).not.toContain('ux-segment');
    expectNoForbidden(html, ['Managed by Corridra', 'Assign', 'Select all'], seenAnyCase);
    const css = source('app/account/delegation-hub/delegation-hub.css');
    expect(css).not.toMatch(/work18-pills/);
  });
});

describe('the tabs', () => {
  it('are two links of this page, named Delegations, the current one marked, and the address word is read through a closed list', async () => {
    const { DelegationTabs, parseDelegationTab } = await load(
      'app/account/delegation-hub/delegation-tabs.tsx',
    );
    const taking = render(DelegationTabs, { tab: 'taking-part' });
    expect(taking).toContain('aria-label="Delegations"');
    expect(taking).toContain(
      '<a href="/account/delegation-hub?tab=taking-part" aria-current="page">Taking part</a>',
    );
    expect(taking).toContain('<a href="/account/delegation-hub?tab=organising">Organising</a>');
    const organising = render(DelegationTabs, { tab: 'organising' });
    expect(organising).toContain(
      '<a href="/account/delegation-hub?tab=organising" aria-current="page">Organising</a>',
    );
    expect(organising).not.toContain('role="tab"');
    expect(parseDelegationTab('organising')).toBe('organising');
    for (const odd of [undefined, 'participate', '', ['organising', 'x'].join()])
      expect(parseDelegationTab(odd)).toBe('taking-part');
    expect(parseDelegationTab(['organising', 'taking-part'])).toBe('organising');
  });
});

describe('the taking part card', () => {
  it("reads the registration's own place and fee reads for its step, through the same API as the registration list", () => {
    const card = source('app/account/delegation-hub/taking-part-card.tsx');
    // The two reads live in one function that the card and the grouped list share.
    const reads = source('app/account/delegation-hub/taking-part-reads.ts');
    expect(reads).toContain("api.get({ view: 'place', registrationId: id }, signal)");
    expect(reads).toContain("api.get({ view: 'fees', registrationId: id }, signal)");
    expect(card).toContain('readRegistration(termsApi(subject, issuer)');
    expect(card).toContain('wayIn(place, fees)');
    expect(card).toContain('v18DelegationWords.stepOf(way.step, wayInSteps.length, way.name)');
    // The step is drawn only when known, and the dots are decoration.
    expect(card).toMatch(/\{way \? \(\s*<>\s*<span className="deleg18-dots" aria-hidden="true">/);
    expect(card).not.toContain('placeWords');
  });

  it('the step words are "Step N of 6: name" and nothing about a place being missing', async () => {
    const words = await load('lib/ux/account-v18-words.ts');
    expect(words.v18DelegationWords.stepOf(4, 6, 'Confirm your place')).toBe(
      'Step 4 of 6: Confirm your place',
    );
  });
});

describe('the new request goal', () => {
  it('is one query parameter on the existing New Request address, before any hash', async () => {
    const { withGoal, goalFrom, newRequestGoals } = await load('lib/ux/new-request-goal.ts');
    expect(newRequestGoals).toEqual(['source', 'sell', 'delegation']);
    expect(withGoal('/plan', 'delegation')).toBe('/plan?goal=delegation');
    expect(withGoal('/account/request/abc', 'delegation')).toBe(
      '/account/request/abc?goal=delegation',
    );
    expect(withGoal('/account?view=work#customer-workspaces', 'delegation')).toBe(
      '/account?view=work&goal=delegation#customer-workspaces',
    );
    expect(goalFrom('sell')).toBe('sell');
    expect(goalFrom(['source', 'sell'])).toBe('source');
    expect(goalFrom('nonsense')).toBeNull();
    expect(goalFrom(undefined)).toBeNull();
  });

  it('is chosen on the server from Acting for, and used by both Start a Request links', () => {
    const server = source('lib/ux/start-request-href.ts');
    expect(server).toContain('actingForView()');
    expect(server).toContain('newRequestFor(workspaces)');
    expect(source('app/account/delegation-hub/page.tsx')).toContain(
      "await startRequestHref('delegation')",
    );
    expect(source('app/account/delegations/page.tsx')).toContain('await startRequestHref()');
  });
});

describe('the hub page', () => {
  it('has the canvas title, the lead with its Start a Request link and the Organise a Delegation action, and does not exist with the switch at "false"', () => {
    const page = source('app/account/delegation-hub/page.tsx');
    expect(page).toContain("if (!uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')) notFound();");
    // Canvas 6 Dec 2026: with the Taking part switch on the page is named for its tab; off, it stays words.title.
    expect(page).toContain('title={title}');
    expect(page).toContain(': words.title;');
    expect(page).toContain('{words.leadBefore}');
    expect(page).toContain('{words.startRequest}');
    // Organise a Delegation keeps its words while the Organising list is off, and is New Programme (same address) while it is on.
    expect(page).toContain('organisingV2 ? organisingWords.newProgramme : words.organiseAction');
    expect(page).toContain('href="/account/delegations/organise"');
    expect(page).toContain('customerProgrammesEnabled() ?');
    const words = source('lib/ux/account-v18-words.ts');
    expect(words).toContain("title: 'Delegations',");
    expect(words).toContain("organiseAction: 'Organise a Delegation',");
    expect(words).toContain(
      "leadBefore: 'Programmes you take part in or organise. Want Corridra to run one for you? ',",
    );
    expect(words).toContain("loadError: 'We could not load your delegations. Try again.',");
    // The reads are the account's own: the work list and the participant read, never a query of their own.
    const read = source('app/account/delegation-hub/read-delegations.ts');
    expect(read).toContain('loadWorkItems(subject, issuer)');
    expect(read).toContain('services.customerParticipants.own(');
  });

  it('keeps New Programme visible under 640 px, full width at 44 px, and the segments, cards and buttons on tokens', () => {
    const css = source('app/account/delegation-hub/delegation-hub.css');
    expect(css).toMatch(
      /@media \(max-width: 39\.99rem\) \{\s*\.ux-frame-primary\s+> a\.deleg18-organise\.deleg18-organise\.deleg18-organise:not\(\.deleg18-organise--phone\) \{\s*display: none;\s*\}\s*\.deleg18-organise--phone \{\s*flex: 1 1 100%;\s*min-height: 44px;\s*border-radius: var\(--radius-sm\);\s*\}/,
    );
    // Only the Organising tab of the Organising list draws the phone button; the switch at "false" and Taking part keep it hidden.
    const page = source('app/account/delegation-hub/page.tsx');
    expect(page).toContain(
      "deleg18-organise${organisingV2 && tab === 'organising' ? ' deleg18-organise--phone' : ''}",
    );
    expect(css).not.toMatch(/\.deleg18-organise \{\s*display: none/);
    expect(css).toContain('border-radius: var(--radius-card-v18);');
    expect(css).toContain('border-radius: var(--radius-row-v18);');
    expect(css).toMatch(/\.deleg18-btn \{[^}]*border-radius: 999px;/);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|text-transform|box-shadow:[^;]*blur|glow/);
    expect(css).toMatch(
      /@media \(forced-colors: active\) \{\s*\.deleg18-seg \.ux-desk-segments a\[aria-current='page'\] \{\s*outline: 2px solid Highlight;/,
    );
  });

  it('wraps and centres the button label so it cannot overflow at 200% text at 320', () => {
    const hub = source('app/account/delegation-hub/delegation-hub.css');
    const btn = hub.match(/^\.deleg18-btn \{[^}]*\}/m)?.[0] ?? '';
    expect(btn).toContain('min-height: 44px;');
    expect(btn).toContain('white-space: normal;');
    expect(btn).toContain('text-align: center;');
    expect(btn).not.toContain('nowrap');
  });

  it('Organising list parts are English-only words, with the header Library link gated by the Library switch and the templates module', () => {
    const page = source('app/account/delegation-hub/page.tsx');
    expect(page).toMatch(
      /const libraryOn =\s+organisingV2 &&\s+customerProgrammesEnabled\(\) &&\s+customerProgrammeTemplatesEnabled\(\) &&\s+uxSwitchOn\('CORRIDRA_UX_LIBRARY'\);/,
    );
    const words = source('lib/ux/account-v18-words.ts');
    // The bottom Library card is gone (owner, 7 Dec 2026): its words are gone with it.
    expect(words).not.toContain('libraryCard');
    expect(words).toContain("howOpen: 'See How It Works',");
    expect(words).toContain("howClose: 'Hide How It Works',");
    const css = source('app/account/delegation-hub/organising-list.css');
    expect(css).not.toMatch(/!important|text-transform|#[0-9a-fA-F]{3,8}\b/);
  });

  it('the room guide is English-only words, and its styles are scoped, flat and token-only', () => {
    const words = source('lib/ux/account-v18-words.ts');
    expect(words).toContain('export const v18ProgrammeRoomWords = {');
    // "Your six steps" is gone (owner, 7 Dec 2026): each stage in the stage bar opens its view.
    expect(words).not.toContain('stepsTitle');
    expect(words).toContain('stageLinkName: (stage: string, state: string, view: string)');
    expect(words).toContain("shareAndMore: 'Share and More',");
    const css = source('app/account/delegations/programme-room-v18.css');
    const guide = css.slice(css.indexOf("/* The organising room's guide"));
    expect(guide).not.toContain('.programme-steps');
    expect(guide).not.toMatch(/!important|text-transform|box-shadow|#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    expect(guide).not.toMatch(/\d+px\b(?<!\b[12]px)/);
    const budget = source('app/account/delegations/programme-room-budget.css');
    expect(budget).not.toMatch(/!important|#[0-9a-fA-F]{3,8}\b/);
  });

  it('keeps the three-card file only so the catalogue keys stay used, and draws none of it', () => {
    expect(source('app/account/delegation-hub/delegation-cards.tsx')).toContain(
      'RETAINED, NOT DRAWN',
    );
    expect(source('app/account/delegation-hub/page.tsx')).not.toContain('DelegationCards');
  });

  it('records the hub in the UX baseline as exactly {pillControls: 6}, unchanged, and no other key', () => {
    const baseline = JSON.parse(source('../../tests/ux/ux-baseline.json')) as Record<
      string,
      Record<string, number>
    >;
    // The gate fails when a count rises above the baseline: the segments take the row radius (not a capsule) so the two
    // links add nothing, and the one capsule button of an empty tab needs a signed-in person, which the gate is not.
    expect(baseline['/account/delegation-hub']).toEqual({ pillControls: 6 });
    expect(Object.keys(baseline['/account/delegation-hub'] ?? {})).toEqual(['pillControls']);
  });

  it('leaves the other v18 route entries in the UX baseline as they were', () => {
    const baseline = JSON.parse(source('../../tests/ux/ux-baseline.json')) as Record<
      string,
      Record<string, number>
    >;
    for (const route of [
      '/account/companies',
      '/account/delegations',
      '/account/delegations/organise',
      '/account/delegations/assist',
      '/account/profile',
      '/account/service-requests',
    ]) {
      expect(baseline[route], route).toEqual({});
    }
    expect(baseline['/account/businesses']).toEqual({ pillControls: 12, 'redirectsTo:/signin': 1 });
  });
});

// ---- Participate: Join or continue (gap spec 10.1 to 10.5) ----

const place = (status: string, over: Record<string, unknown> = {}) => ({
  registrationId: regId,
  enrolment: { status, position: null, reasons: [] },
  terms: { feesApply: true },
  placesAvailable: true,
  waitlist: false,
  tasks: [],
  ...over,
});
const fees = (outstandingMinor: string | null) => ({
  amounts:
    outstandingMinor === null
      ? []
      : [
          {
            currency: 'BDT',
            exponent: 2,
            dueMinor: '6000000',
            recordedMinor: '0',
            outstandingMinor,
          },
        ],
});

describe('the way in', () => {
  it("names a step only when the registration's own place and fee reads say so", async () => {
    const { wayIn } = await load('app/account/delegations/participant-home-model.ts');
    // Nothing read yet, or the registration ended: no step is claimed.
    expect(wayIn(null, null)).toBeNull();
    expect(wayIn(place('NOT_ELIGIBLE'), null)).toBeNull();
    expect(wayIn(place('CANCELLED'), null)).toBeNull();
    expect(wayIn(place('NOT_APPLIED'), null)).toEqual({
      step: 4,
      name: 'Confirm your place',
      next: 'Fee and payment',
    });
    expect(wayIn(place('NOT_APPLIED', { terms: { feesApply: false } }), null)).toEqual({
      step: 4,
      name: 'Confirm your place',
      next: 'Take part and results',
    });
    expect(wayIn(place('WAITLISTED'), null)).toEqual({
      step: 4,
      name: 'Confirm your place',
      next: null,
    });
    expect(wayIn(place('PLACED'), fees('6000000'))).toEqual({
      step: 5,
      name: 'Fee and payment',
      next: 'Take part and results',
    });
    expect(wayIn(place('PLACED'), fees('0'))).toEqual({
      step: 6,
      name: 'Take part and results',
      next: null,
    });
    expect(wayIn(place('PLACED', { terms: { feesApply: false } }), null)).toMatchObject({
      step: 6,
    });
    // Fees apply but the fee read is missing: nothing is said about this step.
    expect(wayIn(place('PLACED'), null)).toBeNull();
  });

  it('is drawn as "Step N of 6: Name · Next: Name" with a six segment bar that is decoration only', async () => {
    const { WayInLine } = await load('app/account/delegations/join-cards-v18.tsx');
    const html = render(WayInLine, {
      way: { step: 4, name: 'Confirm your place', next: 'Fee and payment' },
    });
    expect(html).toContain('Step 4 of 6: Confirm your place · Next: Fee and payment');
    expect(html).toContain('class="join18-bar" aria-hidden="true"');
    expect(html.match(/<i /g)).toHaveLength(6);
    expect(html.match(/data-state="done"/g)).toHaveLength(3);
    expectNoForbidden(
      render(WayInLine, { way: { step: 6, name: 'Take part and results', next: null } }),
      ['Next:'],
      seen,
    );
  });
});

describe('Join or continue, on', () => {
  const props = { subject: 's', issuer: 'i', framed: true };
  const onProps = {
    ...props,
    v18: { startRequestHref: '/account/request/abc' },
  };

  it('draws the invitation code card (the existing field and command) and the link card, and no second Acting for chooser', async () => {
    const { ParticipantAccount } = await load('app/account/delegations/participant-account.tsx');
    participant.registrations = [];
    const html = render(ParticipantAccount, onProps);
    expect(html).toContain('I have an invitation code');
    expect(html).toContain('placeholder="Paste the code"');
    expect(html).toMatch(/Find the (Sample )?Programme/);
    expect(html).toContain('I have a link');
    expect(html).toContain(
      'Open the organiser&#x27;s public page. You can read everything before applying.',
    );
    // The top bar holds the one Acting for chooser: this page draws none (canvas, 3 Dec 2026).
    expectNoForbidden(html, ['Acting for', 'Now <strong', '>Change</a>'], seen);
    expect(html).toContain('<h2> Continue </h2>');
    // The disclosure of the earlier page is not drawn; a person with no registration sees no step.
    expect(html).not.toContain('<details');
    expectNoForbidden(html, ['Step ', 'No account is needed'], seen);
    expectNoForbidden(html, ['not signed in'], seenAnyCase);
    expect(html).not.toMatch(/ — | – /);
  });

  describe('the apply card (review fix F4: it does its own read, so it is drawn in every state of the registrations)', () => {
    const withApply = {
      ...props,
      v18: {
        startRequestHref: '/plan',
        apply: createElement('div', { 'data-apply': 'card' }, 'Apply card'),
      },
    };
    const { status, visible } = participant;
    afterEach(() => {
      participant.status = status;
      participant.visible = visible;
      participant.registrations = [];
    });
    const registered = {
      id: regId,
      programmeId: '33333333-3333-4333-8333-333333333333',
      status: 'REGISTERED',
      name: 'Dhaka buyers programme',
      displayLabel: 'Rahim Textiles',
      consentedAt: '2026-11-05T09:00:00Z',
    };
    it.each([
      ['loading', []],
      ['failed', []],
      ['unavailable', []],
      ['denied', []],
      ['ready', []],
      ['ready', [registered]],
    ] as const)(
      'state %s with %j registrations: the apply card is present',
      async (state, rows) => {
        const { ParticipantAccount } = await load(
          'app/account/delegations/participant-account.tsx',
        );
        participant.status = state;
        participant.registrations = [...rows];
        const html = render(ParticipantAccount, withApply);
        expect(html).toContain('data-apply="card"');
        expect(html).toContain('Apply card');
        // Only a ready read draws the Continue list.
        expect(html.includes('aria-label="Continue"')).toBe(state === 'ready');
      },
    );
    it('is still present when the programme details are hidden, and draws nothing of the list', async () => {
      const { ParticipantAccount } = await load('app/account/delegations/participant-account.tsx');
      participant.visible = false;
      const html = render(ParticipantAccount, withApply);
      expect(html).toContain('Your programme details are hidden.');
      expect(html).toContain('data-apply="card"');
      expect(html).not.toContain('aria-label="Continue"');
    });
    it('mutant: with no apply card handed in, none is drawn (the check can fail)', async () => {
      const { ParticipantAccount } = await load('app/account/delegations/participant-account.tsx');
      participant.status = 'failed';
      const html = render(ParticipantAccount, onProps);
      expect(html).not.toContain('data-apply="card"');
      expect(html).not.toContain('join18-lower');
    });
    it('off: the earlier page draws no join18 markup in any state', async () => {
      const { ParticipantAccount } = await load('app/account/delegations/participant-account.tsx');
      for (const state of ['loading', 'failed', 'ready'] as const) {
        participant.status = state;
        const html = render(ParticipantAccount, { subject: 's', issuer: 'i', framed: true });
        expect(html).not.toContain('join18');
      }
    });
  });

  it('has no Acting for card, in the component or its props', () => {
    const account = source('app/account/delegations/participant-account.tsx');
    expect(account).not.toContain('ActingCard');
    expect(account).not.toContain('acting');
    expect(source('app/account/delegations/join-cards-v18.tsx')).not.toContain('ActingCard');
    expect(source('app/account/delegations/join-cards-v18.tsx')).not.toContain('actingForId');
    expect(source('app/account/delegations/page.tsx')).not.toContain('actingFor');
  });

  it('never draws "No place yet" beside the step line', () => {
    const account = source('app/account/delegations/participant-account.tsx');
    expect(account).toContain(
      "{way && placeRead.place.enrolment.status === 'NOT_APPLIED' ? null : (",
    );
  });

  it('keeps the registration with its label editor, details and the Withdraw menu', async () => {
    const { ParticipantAccount } = await load('app/account/delegations/participant-account.tsx');
    participant.registrations = [
      {
        id: regId,
        programmeId: '33333333-3333-4333-8333-333333333333',
        status: 'REGISTERED',
        name: 'Dhaka buyers programme',
        reportingPurpose: 'Meet buyers in Dhaka',
        displayLabel: 'Rahim Textiles',
        consentedAt: '2026-11-05T09:00:00Z',
      },
    ];
    const html = render(ParticipantAccount, onProps);
    expect(html).toContain('Dhaka buyers programme');
    expect(html).toContain(`id="registration-${regId}"`);
    expect(html).toContain('Programme details, objectives and results');
    expect(html).toContain('More actions for Dhaka buyers programme');
    participant.registrations = [];
  });

  it('with a registration, draws no second "Start a Request" card (owner, 4 Dec 2026: the header and the sidebar carry it)', async () => {
    const { ParticipantAccount } = await load('app/account/delegations/participant-account.tsx');
    participant.registrations = [
      {
        id: regId,
        programmeId: '33333333-3333-4333-8333-333333333333',
        status: 'REGISTERED',
        name: 'Dhaka buyers programme',
        reportingPurpose: 'Meet buyers in Dhaka',
        displayLabel: 'Rahim Textiles',
        consentedAt: '2026-11-05T09:00:00Z',
      },
    ];
    const withOne = render(ParticipantAccount, onProps);
    expect(withOne).not.toContain('While you are on a programme');
    expect(withOne).not.toMatch(/>Start a Request</);
    participant.registrations = [];
    expectNoForbidden(render(ParticipantAccount, onProps), ['Start a Request'], seen);
  });

  it('uses the place and fee reads the registration already makes, and reads nothing more', () => {
    const account = source('app/account/delegations/participant-account.tsx');
    expect(account).toContain(
      'const placeRead = props.homeEnabled || v18 ? reads[r.id] : undefined;',
    );
    expect(account).toContain('wayIn(placeRead?.place ?? null, placeRead?.fees ?? null)');
    expect(account).toContain('onRead={props.homeEnabled || v18 ? handRead : undefined}');
    // The deadline is the next task's due date from the place read, never an invented one.
    expect(account).toContain('placeRead.place.tasks[0]?.dueOn');
  });
});

describe('Join or continue, off', () => {
  it('draws the earlier page: the disclosure for the code, "Your sample registrations" and no card', async () => {
    const { ParticipantAccount } = await load('app/account/delegations/participant-account.tsx');
    participant.registrations = [];
    const html = render(ParticipantAccount, { subject: 's', issuer: 'i', framed: true });
    expect(html).toMatch(/Your (sample )?registrations/);
    expect(html).toMatch(/Check an invitation|Inspect a sample invitation/);
    expect(html).toMatch(/Preview (Sample )?Invitation/);
    expect(html).not.toContain('join18');
    expectNoForbidden(html, ['Paste the code', /Find the (Sample )?Programme/, 'Continue'], seen);
  });

  it('the page keeps its earlier title, tab, helper and order when the switch is "false"', () => {
    const page = source('app/account/delegations/page.tsx');
    expect(page).toContain("const v18 = uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18');");
    expect(page).toContain("tab={v18 ? 'delegations' : 'work'}");
    expect(page).toContain("eyebrow={v18 ? 'DELEGATIONS' : 'REQUESTS'}");
    // The earlier words are the ones kept when the Taking part switch is off, and the earlier page when v18 is off.
    expect(page).toContain(
      "title={v18 ? (takingPartV2 ? joinWords.title : joinTitle) : 'Delegation registrations'}",
    );
    expect(page).toContain(': { helper: registrationsHelper() }');
    expect(page).toContain('{v18 ? null : applications}');
    expect(page).toContain('apply: applications,');
    expect(page).toContain('takingPart: takingPartV2,');
    const programmes = source('app/account/delegations/programme-applications.tsx');
    expect(programmes).toContain('{v18 && (\n                <dl className="join18-facts"');
  });
});

describe('the Join or continue page, on', () => {
  it('has the canvas title, the helper without the look-around line and the arrow context link', async () => {
    const copy = source('app/account/frame-copy.ts');
    expect(copy).toContain("export const joinTitle = 'Join or continue.';");
    expect(copy).toContain(
      "export const joinHelper = 'Start with a code or link, or pick up where you left off.';",
    );
    expect(copy).not.toContain('No account is needed to look around');
    const { DelegationContext } = await load('app/account/delegations/context-line.tsx');
    const html = render(DelegationContext, { here: 'Participate' });
    expect(html).toContain('href="/account/delegation-hub"');
    expect(html).toContain('corridra-icon');
    expect(html).toMatch(/Delegations<\/a> · Participate/);
    const frame = source('components/ux/page-frame.tsx');
    expect(frame).toContain('context?: ReactNode;');
    expect(frame).toContain('context={frame.context}');
    expect(source('app/account/delegations/page.tsx')).toContain(
      "<DelegationContext here={takingPartV2 ? 'Taking part' : 'Participate'} />",
    );
  });

  it('the cards are two columns from 64rem of content width and one below', () => {
    const css = source('app/account/delegations/join-v18.css');
    expect(css).toContain('@container join18 (min-width: 64rem)');
    expect(css).toContain('grid-template-columns: repeat(2, minmax(0, 1fr));');
    expect(css).toContain('grid-template-columns: minmax(0, 1fr);');
    expect(css).not.toContain('join18-now');
  });
});

describe('the apply card', () => {
  const target = {
    address: 'dhaka-buyers',
    version: 1,
    title: 'Dhaka buyers programme',
    organiser: 'Dhaka Chamber',
    open: true,
  };
  it('on, says what is shared and what is never shared; off, does not', async () => {
    const { ProgrammeApplications } = await load(
      'app/account/delegations/programme-applications.tsx',
    );
    const base = { subject: 's', issuer: 'i', target, asked: true };
    const on = render(ProgrammeApplications, { ...base, v18: true });
    expect(on).toContain('Shared with the organiser');
    expect(on).toContain('The name and statement you write here');
    expect(on).toContain('Never shared');
    expect(on).toContain('Your private requests, contacts and prices');
    expect(on).toContain('Send Application');
    const off = render(ProgrammeApplications, base);
    expectNoForbidden(off, ['Never shared'], seen);
    expect(off).toContain('Send Application');
  });

  it('is true: the application sent carries only the name, the statement and the consent', () => {
    const apply = source('app/account/delegations/programme-applications.tsx');
    const start = apply.indexOf("kind: 'application',\n        action: 'apply',");
    const body = `        ${apply.slice(start, apply.indexOf('},', start))}`;
    const keys = [...body.matchAll(/^\s+(\w+):/gm)].map((match) => match[1]);
    expect(keys).toEqual([
      'kind',
      'action',
      'commandId',
      'address',
      'version',
      'displayLabel',
      'statement',
      'consented',
    ]);
  });
});

// ---- Request assistance (gap spec 11.1 to 11.5) ----

describe('Request assistance', () => {
  const page = async () => {
    const { default: assist } = await load('app/account/delegations/assist/page.tsx');
    return renderToStaticMarkup(assist());
  };

  it('on, has the card with its words, the three steps and the honest line; no form and no old back link', async () => {
    const html = await page();
    expect(html).toContain('What this means');
    expect(html).toContain('<strong>You decide</strong>: you review their plan and price');
    expect(html).toContain('nothing starts until you accept.');
    for (const step of ['You describe it', 'The team proposes', 'You accept'])
      expect(html).toContain(`<h3>${step}</h3>`);
    expect(html).toContain('You read it in your request and can ask questions.');
    expectNoForbidden(html, ['Messages'], seen);
    expect(html).toContain('Sending this request from here is not available yet.');
    expect(html).toContain('href="/account/service-requests"');
    expect(html).toContain('href="/account/delegations/organise"');
    expect(html).toContain(
      'Scope and price of the managed service are for the Corridra team to quote. Nothing here is a commitment.',
    );
    // The form needs a server command (ADR-096, contract 7), so no control is drawn.
    expect(html).not.toMatch(/<(form|input|textarea|button)\b/);
    expect(html).not.toContain('← Delegations');
    // The context line replaces it: an arrow link to the hub, then where this page is.
    expect(html).toMatch(
      /href="\/account\/delegation-hub"[^>]*>.*Delegations<\/a> · Request assistance/,
    );
    expect(html.match(/<h1>/g)).toHaveLength(1);
    expect(html).not.toMatch(/ — | – /);
  });

  it('the frame carries the title sentence and the arrow context link back to Delegations', () => {
    const page = source('app/account/delegations/assist/page.tsx');
    expect(page).toContain('title={assistTitle}');
    expect(page).toContain('context: <DelegationContext here="Request assistance" />');
    expect(page).not.toContain('<h2>Ask Corridra to run a delegation.</h2>');
    expect(source('app/account/frame-copy.ts')).toContain(
      "export const assistTitle = 'Ask Corridra to run a delegation.';",
    );
  });

  it('the meaning card has a brand border and no tint; the steps are three columns from 64rem', () => {
    const css = source('app/account/delegations/assist/assist-v18.css');
    expect(css).toMatch(
      /\.assist18-means \{\s*border-color: var\(--brand\);\s*box-shadow: none;\s*\}/,
    );
    expect(css).toContain('@container assist18 (min-width: 64rem)');
    expect(css).toContain('grid-template-columns: repeat(3, minmax(0, 1fr));');
    expect(css).not.toMatch(/background:\s*var\(--selected-surface\)/);
  });

  it('does not exist with the switch at "false"', async () => {
    const { default: assist } = await load('app/account/delegations/assist/page.tsx');
    const before = process.env.CORRIDRA_UX_ACCOUNT_V18;
    process.env.CORRIDRA_UX_ACCOUNT_V18 = 'false';
    try {
      expect(() => assist()).toThrow();
    } finally {
      if (before === undefined) delete process.env.CORRIDRA_UX_ACCOUNT_V18;
      else process.env.CORRIDRA_UX_ACCOUNT_V18 = before;
    }
  });
});
