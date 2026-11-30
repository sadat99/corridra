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
  const props = { organisePartial: false, participatePartial: false, unread: false };

  it('draws the pill filter with counts and no Managed by Corridra segment', async () => {
    const { DelegationList } = await load('app/account/delegation-hub/delegation-list.tsx');
    const html = render(DelegationList, { ...props, rows: await rows() });
    expect(html).toMatch(/All<span class="ux-segment-count"> 2<\/span>/);
    expect(html).toMatch(/I organise<span class="ux-segment-count"> 1<\/span>/);
    expect(html).toMatch(/I take part<span class="ux-segment-count"> 1<\/span>/);
    expectNoForbidden(html, ['Managed by Corridra'], seen);
    expect(html).toContain('Guangzhou buying trip');
    expect(html).toContain('Dhaka buyers programme');
    expect(html).toContain('>Organise<');
    expect(html).toContain('>Participate<');
    expect(html).toContain('Acme Textiles');
    expectNoForbidden(html, [/\d+ of \d+/], seen);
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

  it('says "N+" on the take-part and All pills when the registrations could not be read (never an exact 0)', async () => {
    const { DelegationList } = await load('app/account/delegation-hub/delegation-list.tsx');
    const html = render(DelegationList, {
      ...props,
      participatePartial: true,
      unread: true,
      rows: (await rows()).filter((row: { role: string }) => row.role === 'organise'),
    });
    expect(html).toMatch(/I take part<span class="ux-segment-count"> 0\+<\/span>/);
    expect(html).toMatch(/All<span class="ux-segment-count"> 1\+<\/span>/);
    // Mutant: the old props (partial false) drew exact numbers on a failed read.
    const exact = render(DelegationList, {
      ...props,
      unread: true,
      rows: (await rows()).filter((row: { role: string }) => row.role === 'organise'),
    });
    expect(exact).toMatch(/I take part<span class="ux-segment-count"> 0<\/span>/);
  });

  it('with nothing to list, says so; when a read failed, says that and offers a retry', async () => {
    const { DelegationList } = await load('app/account/delegation-hub/delegation-list.tsx');
    const empty = render(DelegationList, { ...props, rows: [] });
    expect(empty).toContain('You are not organising or taking part in a delegation yet.');
    expect(empty).not.toContain('ux-segment');
    const failed = render(DelegationList, { ...props, rows: [], unread: true });
    expect(failed).toContain('We could not check everything just now.');
    expect(failed).toContain('Try again');
    expectNoForbidden(failed, ['not organising or taking part'], seen);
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
    expectNoForbidden(html, ['Open Organise', 'Open Participate', 'Read how it works'], seen);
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

  it('keeps its buttons and filter as pills (owner, 30 Nov 2026) with no radius override, and the other v18 CSS is unchanged', () => {
    const hub = source('app/account/delegation-hub/delegation-hub.css');
    expect(hub).toMatch(/\.deleg18-btn \{[^}]*border-radius: 999px;/);
    expect(hub).not.toMatch(/radius-sm|radius-full|radius-pill/);
    expect(hub).not.toContain('Owner to decide');
    expect(hub).toContain('Pills: owner, 30 Nov 2026');
    // The filter is drawn by My Work's rules alone: the hub no longer restyles it.
    expect(hub).not.toMatch(/\.deleg18 \.work18-pills \.ux-segments?(-row)? \{/);
    for (const file of [
      'app/account/my-work-v18.css',
      'app/account/move/move-v18.css',
      'app/account/delegations/organise-v18.css',
      'app/account/delegations/join-v18.css',
      'app/account/more-v18.css',
      'app/account/businesses/businesses-v18.css',
    ]) {
      expect(source(file), file).toContain('border-radius: 999px;');
    }
    expect(source('app/account/my-work-v18.css')).toMatch(
      /\.work18-pills \.ux-segment,[^{]*\{\s*border-radius: 999px;/,
    );
  });

  it('wraps and centres the button label so Request Assistance cannot overflow at 200% text at 320', () => {
    const hub = source('app/account/delegation-hub/delegation-hub.css');
    const btn = hub.match(/^\.deleg18-btn \{[^}]*\}/m)?.[0] ?? '';
    expect(btn).toContain('min-height: 44px;');
    expect(btn).toContain('padding-inline: var(--space-6);');
    expect(btn).toContain('white-space: normal;');
    expect(btn).toContain('text-align: center;');
    expect(btn).not.toContain('nowrap');
    // Below 30rem the shared pill filter lets its segments share and wrap a row.
    expect(source('app/account/my-work-v18.css')).toMatch(
      /@media \(max-width: 29\.99rem\) \{\s*\.work18-pills \.ux-segments-row \{\s*border-radius: var\(--radius-lg\);[\s\S]*?\.work18-pills \.ux-segment \{\s*flex: 1 1 auto;/,
    );
  });

  it('shows the selected filter segment in forced colours with a system colour outline of at least 2px', () => {
    const hub = source('app/account/delegation-hub/delegation-hub.css');
    expect(hub).toMatch(
      /@media \(forced-colors: active\) \{\s*\.deleg18 \.work18-pills \.ux-segment:has\(input:checked\) \{\s*outline: 2px solid Highlight;/,
    );
  });

  it('marks the English-only filter lang="en" and labels the list by the hidden Your delegations heading', async () => {
    const { DelegationList } = await load('app/account/delegation-hub/delegation-list');
    const html = render(DelegationList, {
      rows: [
        {
          key: 'k1',
          role: 'organise',
          href: '/account/delegations/d1',
          title: 'Trade mission',
          titleLang: 'en',
          line: 'Acme',
        },
      ],
      organisePartial: false,
      participatePartial: false,
      unread: false,
    });
    expect(html).toMatch(/<div class="work18-pills" lang="en">/);
    expect(html).toContain(
      '<h2 id="deleg18-list-title" class="sr-only" lang="en">Your delegations</h2>',
    );
    expect(html).toContain('<ul class="deleg18-rows" aria-labelledby="deleg18-list-title">');
  });

  it('records the hub in the UX baseline as exactly {pillControls: 6} (owner, "Pills, move the baseline", 30 Nov 2026) and no other key', () => {
    const baseline = JSON.parse(source('../../tests/ux/ux-baseline.json')) as Record<
      string,
      Record<string, number>
    >;
    // 6 is the count the UX gate measured across its six widths with the pill buttons and filter; the gate fails at 5.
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
    v18: { acting: 'Acme Textiles', startRequestHref: '/account/request/abc' },
  };

  it('draws the invitation code card (the existing field and command), the link card and the Acting for card', async () => {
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
    expect(html).toContain('Acting for');
    expect(html).toContain('Now <strong dir="auto">Acme Textiles</strong>');
    expect(html).toContain('>Change</a>');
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
        acting: null,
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

  it('draws no Acting for card when the person has no business to change', async () => {
    const { ParticipantAccount } = await load('app/account/delegations/participant-account.tsx');
    const html = render(ParticipantAccount, {
      ...props,
      v18: { acting: null, startRequestHref: '/plan' },
    });
    expectNoForbidden(html, ['Acting for'], seen);
    expect(html).toContain('I have a link');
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

  it('with a registration, adds the "Start a Request" link card to the New Request address', async () => {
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
    expect(withOne).toContain('While you are on a programme');
    expect(withOne).toMatch(/href="\/account\/request\/abc"[^>]*>Start a Request</);
    participant.registrations = [];
    // With no registration there is no programme to be on, so no card.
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
    expect(page).toContain("title={v18 ? joinTitle : 'Delegation registrations'}");
    expect(page).toContain(': { helper: registrationsHelper() }');
    expect(page).toContain('{v18 ? null : applications}');
    expect(page).toContain(
      'v18={v18 ? { ...(await actingFor()), apply: applications } : undefined}',
    );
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
      'context: <DelegationContext here="Participate" />',
    );
  });

  it('the cards are three columns from 64rem of content width and one below', () => {
    const css = source('app/account/delegations/join-v18.css');
    expect(css).toContain('@container join18 (min-width: 64rem)');
    expect(css).toContain('grid-template-columns: repeat(3, minmax(0, 1fr));');
    expect(css).toContain('grid-template-columns: minmax(0, 1fr);');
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
