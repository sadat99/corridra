import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { expectNoForbidden, findForbidden } from './support/forbidden-words';

// Customer account v18 Request Room (canvas artboards 3 and 25; owner, 29 Nov 2026, relayed via G77): the request title is
// the one h1; a context line with a way back to My Work, the business and the reference; chips for the journey (Buying,
// Selling), the route with flags, the status words My Work uses and Sample or Real; Withdraw Request as an outlined pill
// button; a horizontal six-segment stage bar whose stages with no record say "Not tracked yet"; the views as an underlined
// tab row (Overview, Suppliers, Meetings, Evidence, Files, Messages, Details and changes); Details and changes as two cards
// and Meetings as label and value pairs. With CORRIDRA_UX_ACCOUNT_V18 at "false" the Room is drawn exactly as before.
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  type: unknown,
  props?: unknown,
  ...children: unknown[]
) => unknown;
const renderToStaticMarkup = web('react-dom/server').renderToStaticMarkup as (
  element: unknown,
) => string;

const room = vi.hoisted(() => ({
  state: 'ready' as string,
  detail: null as unknown,
}));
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
vi.mock('../../apps/web/app/account/rooms/[requestId]/room-data', () => ({
  useRoomDetail: () => ({ detail: room.detail, state: room.state, retry: () => {} }),
}));
vi.doMock(web.resolve('next/navigation'), () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/',
}));
const load = async (path: string) => await import(/* @vite-ignore */ `../../apps/web/${path}`);
const source = (path: string) => readFileSync(resolve('apps/web', path), 'utf8');
const roomDir = 'app/account/rooms/[requestId]';

const detail = (over: Record<string, unknown> = {}, original: Record<string, unknown> = {}) => ({
  id: '11111111-1111-4111-8111-111111111111',
  available: true,
  original: {
    objective: 'Source suppliers',
    market: 'China',
    experience: { companyCountry: 'Bangladesh', marketCode: 'CN' },
    ...original,
  },
  progress: {
    status: 'MEETINGS',
    receivedAt: '2026-11-25T09:00:00Z',
    replies: [
      { body: 'We have three supplier options for you.', createdAt: '2026-11-27T10:00:00Z' },
    ],
  },
  ...over,
});
const props = (over: Record<string, unknown> = {}) => ({
  requestId: '11111111-1111-4111-8111-111111111111',
  subject: 'subject-1',
  issuer: 'https://issuer.example',
  link: { reportAvailable: false, savedResourceId: null },
  lenses: true,
  trip: true,
  accountV18: true,
  reference: 'RQ-000112',
  business: 'Atelier Rahman',
  ...over,
});
async function draw(over: Record<string, unknown> = {}, d: unknown = detail(), state = 'ready') {
  room.detail = d;
  room.state = state;
  const { RoomView } = await load(`${roomDir}/room-view.tsx`);
  return renderToStaticMarkup(createElement(RoomView, props(over)));
}
const count = (html: string, pattern: RegExp) => (html.match(pattern) ?? []).length;
const tabWords = (html: string) =>
  [...html.matchAll(/role="tab"[^>]*><span[^>]*>([^<]*)<\/span>/g)].map((m) => m[1]);

// Words are checked on what is read, with generated ids taken out first: the tabs carry React useId values and the links carry
// request ids, so a plain substring search of the markup could meet a word inside one of them. Tags, classes, attributes and
// the arrow glyph (`<time`, `room18`, `aria-pressed`, `>Meetings<`) stay plain markup checks: no id can spell them.
const seen = { html: true };
const seenAnyCase = { html: true, ignoreCase: true };
const askTheTeam = 'Ask the Team About This Visit';

describe('the forbidden-word checks of this file', () => {
  it('catches a leaked word (mutant) and ignores a generated id', () => {
    const leak =
      '<p>Stages can be skipped</p><button>Ask the Team About This Visit</button><p>Version 2</p>';
    expect(findForbidden(leak, ['Stages can be skipped', askTheTeam], seen)).toHaveLength(2);
    expect(findForbidden(leak, ['skipped', 'v2'], seenAnyCase)).toHaveLength(1);
    expect(findForbidden('<p>Version 2</p>', ['Version 2'], seen)).toHaveLength(1);
    const id =
      '<button id="room-tab-5fee39aa-1c2d-4e0b-9a42-0c6f1d8e2b37" aria-controls=":R5fee:" role="tab">Overview</button>';
    expect(findForbidden(id, ['fee', 'skipped', 'v2', 'Withdraw'], seenAnyCase)).toEqual([]);
  });
});

describe('the Room header on v18', () => {
  it('has the request title as the one h1, with the context line, chips and stage bar', async () => {
    const html = await draw();
    expect(count(html, /<h1[ >]/g)).toBe(1);
    expect(html).toContain('<h1 dir="auto">Source suppliers in China</h1>');
    // The context line: a real link to My Work with the arrow, the business and the reference.
    expect(html).toContain('<a class="room18-back" href="/account?view=work">');
    expect(html).toContain('My Work');
    expect(html).toContain('Atelier Rahman');
    expect(html).toContain('<span data-request-reference="true">RQ-000112</span>');
    // The chips: journey word, route with flags, My Work's status words, the data mode.
    expect(html).toContain('>Buying<');
    expect(html).toContain('ux-route-line');
    expect(html).toContain('Bangladesh');
    expect(html).not.toContain('→');
    expect(html).toContain('move18-pill');
    expect(html).toContain('>Visit<');
    expect(html).toContain('mr-mode');
    // The reference is only in the context line now.
    expect(count(html, /RQ-000112/g)).toBe(1);
  });

  it('leaves out what the list did not give: no business, no reference', async () => {
    const html = await draw({ business: undefined, reference: undefined });
    expect(html).toContain('My Work');
    expect(html).not.toContain('data-request-reference');
    expectNoForbidden(html, ['Atelier Rahman'], seen);
  });

  it('draws the stage bar as six named segments and says "Not tracked yet", never skipped or not needed', async () => {
    const html = await draw();
    expect(html).toContain('data-variant="row"');
    expect(count(html, /<li data-state=/g)).toBe(6);
    for (const stage of ['Define', 'Find', 'Compare', 'Visit', 'Decide', 'Follow through'])
      expect(html).toContain(`>${stage}<`);
    expect(count(html, /aria-current="step"/g)).toBe(1);
    expect(html).toContain('Compare, Not tracked yet');
    expect(html).toContain('Decide, Not tracked yet');
    expect(html).toContain('>Not tracked yet<');
    expectNoForbidden(html, ['not needed', 'skipped'], seenAnyCase);
    expect(html).not.toContain('data-shape="skipped"');
    // No vertical timeline wrapper and no heading of the earlier variant.
    expect(html).not.toContain('room-stage--timeline');
    expect(html).not.toContain('mr-stage-heading');
  });

  it('keeps the stage honest when the request is paused: no current segment, one plain line', async () => {
    const html = await draw({}, detail({ progress: { ...detail().progress, status: 'ON_HOLD' } }));
    expect(html).not.toContain('aria-current="step"');
    expect(html).toContain('mr-stage-line');
    expect(html).toContain('>Paused<');
  });

  it('is a single h1 while loading, denied or unavailable', async () => {
    for (const state of ['loading', 'denied', 'failed', 'unavailable']) {
      const html = await draw({}, null, state);
      expect(count(html, /<h1[ >]/g), state).toBe(1);
      expect(html, state).toContain('>Your request<');
    }
    const gone = await draw({}, { id: 'x', available: false, original: null, progress: null });
    expect(count(gone, /<h1[ >]/g)).toBe(1);
  });

  it('hands the frame no h1 of its own when v18 is on, and keeps its sr-only title when off', () => {
    const page = source(`${roomDir}/page.tsx`);
    expect(page).toContain(
      'title={v18 ? null : <span className="sr-only">Your request, in one place.</span>}',
    );
    expect(page).toContain('quietTitle={v18 ? true : undefined}');
    expect(page).toContain("accountV18={uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')}");
    expect(page).toContain('const context = v18 ? await requestContext(');
  });
});

describe('Withdraw Request on v18', () => {
  it('is an outlined pill button in the header, and the form keeps its reason, command and messages', () => {
    const view = source(`${roomDir}/room-view.tsx`);
    expect(view).toMatch(/<header className="room18-head">[\s\S]*?<RoomWithdraw [^>]*outlined/);
    const withdraw = source(`${roomDir}/room-withdraw.tsx`);
    expect(withdraw).toContain("outlined ? 'button button-secondary' : 'text-link'");
    expect(withdraw).toContain("outlined ? 'room-withdraw room18-withdraw' : 'room-withdraw'");
    // Unchanged: the command, the reason limits and the words.
    expect(withdraw).toContain('/api/customer-request-withdrawals');
    expect(withdraw).toContain('minReason = 10');
    expect(withdraw).toContain('maxReason = 500');
    expect(withdraw).toContain('Withdraw Request');
    expect(withdraw).toContain('Keep the Request');
    expect(withdraw).toContain('if (!open) return null');
  });
  it('sits top right from 64rem and after the chips below it, as plain tokens', () => {
    const css = source(`${roomDir}/room-v18.css`);
    expect(css).toMatch(
      /@media \(min-width: 64rem\) \{\s*\.room18-head \{\s*grid-template-columns: minmax\(0, 1fr\) auto;/,
    );
    expect(css).toMatch(/'id'\s*'withdraw'\s*'stage'/);
    expect(css).not.toMatch(
      /#[0-9a-fA-F]{3,8}\b|rgb\(|text-transform:\s*(capitalize|uppercase)[^}]*button/,
    );
  });
});

describe('the tabs on v18', () => {
  it('are the seven views of the canvas, in its order, as an underlined tab row with real tab semantics', async () => {
    const html = await draw();
    expect(tabWords(html)).toEqual([
      'Overview',
      'Suppliers',
      'Meetings',
      'Evidence',
      'Files',
      'Messages',
      'Details and changes',
    ]);
    expect(html).toContain('role="tablist"');
    expect(count(html, /role="tab"/g)).toBe(7);
    expect(count(html, /aria-selected="true"/g)).toBe(1);
    expect(count(html, /aria-selected="false"/g)).toBe(6);
    // One tab in the tab order; the others are reached with the arrow keys.
    expect(count(html, /role="tab"[^>]*tabindex="0"/g)).toBe(1);
    expect(count(html, /role="tab"[^>]*tabindex="-1"/g)).toBe(6);
    expect(html).not.toContain('aria-pressed');
    expect(html).not.toContain('room-lens');
    // The one panel is named by the selected tab, and every tab controls it.
    const selected = html.match(
      /id="([^"]+)" type="button" role="tab"[^>]*aria-selected="true"/,
    )?.[1];
    expect(selected).toBeTruthy();
    expect(html).toContain(`role="tabpanel"`);
    expect(html).toContain(`aria-labelledby="${selected}"`);
    const panel = html.match(/id="([^"]+-panel)" class="room18-panel"/)?.[1];
    expect(html).toContain(`aria-controls="${panel}"`);
  });

  it('call the buying room visits Meetings and keep Buyers in a selling room, in the same order', async () => {
    const buying = await draw();
    expect(tabWords(buying)).toContain('Meetings');
    expect(tabWords(buying)).not.toContain('Visit');
    const selling = await draw({}, detail({}, { objective: 'Sell in a new market', market: 'ES' }));
    expect(tabWords(selling)).toEqual([
      'Overview',
      'Buyers',
      'Meetings',
      'Evidence',
      'Files',
      'Messages',
      'Details and changes',
    ]);
    expect(selling).toContain('>Selling<');
  });

  it('leave out Meetings when the trip switch is off, and the tabs when the lenses are off', async () => {
    expect(tabWords(await draw({ trip: false }))).toEqual([
      'Overview',
      'Suppliers',
      'Evidence',
      'Files',
      'Messages',
      'Details and changes',
    ]);
    const plain = await draw({ lenses: false });
    expect(plain).not.toContain('role="tablist"');
    expect(plain).not.toContain('role="tabpanel"');
  });

  it('move with the arrow keys, Home and End, and mirror in a right to left page', async () => {
    const { roomTabAfterKey } = await load(`${roomDir}/room-v18.tsx`);
    const ids = ['overview', 'compare', 'trip', 'evidence'];
    expect(roomTabAfterKey(ids, 'overview', 'ArrowRight', false)).toBe('compare');
    expect(roomTabAfterKey(ids, 'evidence', 'ArrowRight', false)).toBe('overview');
    expect(roomTabAfterKey(ids, 'overview', 'ArrowLeft', false)).toBe('evidence');
    expect(roomTabAfterKey(ids, 'compare', 'ArrowRight', true)).toBe('overview');
    expect(roomTabAfterKey(ids, 'compare', 'Home', false)).toBe('overview');
    expect(roomTabAfterKey(ids, 'compare', 'End', false)).toBe('evidence');
    expect(roomTabAfterKey(ids, 'compare', 'a', false)).toBeNull();
  });
});

describe('Details and changes on v18', () => {
  it('is two cards: every answer as sent, and one real history row, with the honest line and no change button', async () => {
    const html = await draw(
      { initialLens: 'details' },
      detail(
        {},
        {
          moq: '5000 m',
          experience: {
            companyCountry: 'Bangladesh',
            marketCode: 'CN',
            requirements: { budgetMinor: '250000', currency: 'USD', budgetBasis: 'total' },
          },
        },
      ),
    );
    expect(html).toContain('Your answers · as sent');
    expect(html).toContain('>History<');
    expect(count(html, /class="room18-card"/g)).toBe(2);
    expect(html).toContain('<dt>Goal</dt>');
    expect(html).toContain('Source suppliers');
    expect(html).toContain('<dt>Route</dt>');
    expect(html).toContain('Minimum order quantity (MOQ)');
    expect(html).toContain('5000 m');
    // The original budget keeps its own currency and no conversion.
    expect(html).toContain('<dt>Budget</dt>');
    expect(html).toMatch(/USD|\$2,500/);
    // History: one row, the original as sent, with its date.
    expect(html).toMatch(/<dt>Sent · [^<]*2026[^<]*<\/dt><dd>Original request, kept as sent<\/dd>/);
    expect(html).toContain(
      'Changing your answers and a version history are not available yet. Your original is kept as sent.',
    );
    expectNoForbidden(html, ['Change Your Answers', 'Version 2', 'v2'], seenAnyCase);
    expect(count(html, /<button/g)).toBe(7);
    // The footer line.
    expect(html).toContain(
      'Withdrawing can be undone from My Work, Withdrawn. Your answers are not checked by Corridra. A request is not a contract, a confirmed meeting or a deal.',
    );
    expect(html).not.toMatch(/[\u2013\u2014]/);
    expectNoForbidden(html, ['Stages can be skipped'], seen);
  });

  it('writes "Not provided" for a missing goal and draws no route when the request names no places', async () => {
    const html = await draw(
      { initialLens: 'details' },
      detail({}, { objective: '', market: undefined, experience: undefined }),
    );
    expect(html).toContain('<dd dir="auto">Not provided</dd>');
    expect(html).not.toContain('<dt>Route</dt>');
  });

  it('lays the cards out in two columns from 64rem and one below', () => {
    const css = source(`${roomDir}/room-v18.css`);
    expect(css).toMatch(/\.room18-cards \{[^}]*grid-template-columns: minmax\(0, 1fr\);/);
    expect(css).toMatch(
      /@media \(min-width: 64rem\) \{\s*\.room18-cards \{\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/,
    );
  });
});

describe('Meetings on v18', () => {
  const meeting = (over: Record<string, unknown> = {}) => ({
    label: 'Foshan Textile Co.',
    status: 'SCHEDULED',
    startsAt: '2027-01-14T10:00:00Z',
    endsAt: null,
    timezone: 'Asia/Shanghai',
    location: 'Foshan, China',
    scheduleChanged: false,
    ...over,
  });
  const list = async (over: Record<string, unknown> = {}) => {
    const { TripListV18 } = await load(`${roomDir}/trip-list-v18.tsx`);
    return renderToStaticMarkup(
      createElement(TripListV18, {
        itinerary: [meeting()],
        locale: 'en',
        noun: 'Visit',
        helpHref: '/account/service-requests/new?kind=request&ref=r1',
        ...over,
      }),
    );
  };

  it('draws one card of label and value pairs, the help button and the quiet line', async () => {
    const html = await list();
    expect(html).toContain('Meetings for this request');
    expect(html).toContain('<dt>Visit</dt>');
    expect(html).toContain('Foshan Textile Co.');
    expect(html).toContain('<dt>Status</dt>');
    expect(html).toContain('Time confirmed');
    expect(html).toContain('<dt>Where</dt>');
    expect(html).toContain('Foshan, China');
    expect(html).toContain('Ask the Team About This Visit');
    expect(html).toContain('href="/account/service-requests/new?kind=request&amp;ref=r1"');
    expect(html).toContain('This is the same meeting as in My Work, Meetings.');
    // The meeting record names no attendees, so none are drawn.
    expectNoForbidden(html, ['Who comes'], seen);
    expect(html).toContain('Nothing is booked from this page.');
  });

  it('shows the help button only where the help link applies', async () => {
    const html = await list({ helpHref: null });
    expectNoForbidden(html, [askTheTeam], seen);
    expect(html).toContain('<dt>Visit</dt>');
  });

  it('calls a meeting of a selling request a Meeting', async () => {
    expect(await list({ noun: 'Meeting' })).toContain('<dt>Meeting</dt>');
  });

  it('keeps a changed meeting honest: the badge and the line, never the old time or place', async () => {
    const html = await list({ itinerary: [meeting({ scheduleChanged: true })] });
    expect(html).toContain('Date changed');
    expect(html).toContain('We do not show the old time.');
    expect(html).not.toContain('<time');
    expectNoForbidden(html, ['Foshan, China'], seen);
  });

  it('says so when a meeting has no time yet', async () => {
    const html = await list({ itinerary: [meeting({ startsAt: null, status: 'PROPOSED' })] });
    expect(html).toContain('No confirmed time yet.');
    expect(html).not.toContain('<time');
  });

  it('has an honest empty line and no quiet line when there are no meetings', async () => {
    const html = await list({ itinerary: [] });
    expect(html).toContain(
      'No meetings yet. The Corridra team adds them here when they are set up.',
    );
    expectNoForbidden(html, ['This is the same meeting', askTheTeam], seen);
  });

  it('is only used by the Room on v18; the earlier list is drawn off', () => {
    const view = source(`${roomDir}/room-view.tsx`);
    expect(view).toMatch(/accountV18 \? \(\s*<TripListV18[\s\S]*?\) : \(\s*<TripList itinerary/);
    expect(view).toContain('helpHref={serviceRequestsEnabled ? helpHref : null}');
  });
});

describe('Your next step on v18', () => {
  const nextStep = (html: string) =>
    html.slice(
      html.indexOf('<section class="room-next"'),
      html.indexOf('</section>', html.indexOf('<section class="room-next"')),
    );

  it('keeps the earlier words and the destination, with the label before the title and the action as a button', async () => {
    const html = nextStep(await draw());
    expect(html).toContain('aria-label="Your next step"');
    expect(html.indexOf('<small>Your next step</small>')).toBeGreaterThan(-1);
    expect(html.indexOf('<small>')).toBeLessThan(html.indexOf('<b>'));
    expect(html).toContain('<b>Meetings are being arranged or held.</b>');
    // With nothing to ask of the person the action is still Open the Request, to the same address, now a light button.
    expect(html).toMatch(
      /<a class="button button-primary" href="\/account\/requests\/11111111-1111-4111-8111-111111111111">Open the Request<\/a>/,
    );
    expect(html).not.toMatch(/class="text-link" href="\/account\/requests\//);
    expect(html).not.toMatch(/ — | – /);
  });

  it('is a navy card with a small caps label, the serif title and a white pill, as v18 rules only', () => {
    const css = source(`${roomDir}/room-v18.css`);
    const scope = ".room[data-room='request'][data-account='v18']";
    const rule = (selector: string) =>
      css.match(new RegExp(`${selector.replace(/[.[\]()'=]/g, '\\$&')} \\{([^}]*)\\}`))?.[1] ?? '';
    expect(rule(`${scope} .room-next`)).toContain('display: grid;');
    expect(rule(`${scope} .room-next-words > small`)).toMatch(/font-family: var\(--font-mono\);/);
    expect(rule(`${scope} .room-next-words > small`)).toContain('text-transform: uppercase;');
    expect(rule(`${scope} .room-next-words > b`)).toContain('font-size: var(--text-h2);');
    expect(rule(`${scope} .room-next-words > b`)).toContain('font-family: var(--serif);');
    expect(rule(`${scope} .room-next-actions .button-primary`)).toContain('border-radius: 999px;');
    // 44 px on a phone, 48 px from 40rem; the white fill on navy is the Room's own rule (room-frame.css).
    expect(rule(`${scope} .room-next-actions :is(.button, .text-link)`)).toContain(
      'min-height: 44px;',
    );
    expect(css).toMatch(
      /@media \(min-width: 40rem\) \{[^@]*\.room-next-actions \.button \{\s*min-height: 3rem;/,
    );
    const frame = source(`${roomDir}/room-frame.css`);
    expect(frame).toMatch(
      /\.room \.room-next \.button-primary \{\s*color: var\(--brand-deep\);\s*background: var\(--on-brand\);/,
    );
    // No raw colour or pixel type in the new rules.
    const block = css.slice(
      css.indexOf('/* Your next step'),
      css.indexOf('/* Header: context line'),
    );
    expect(block).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|font-size: \d+px/i);
  });

  it('keeps the earlier text link and strip when the switch is at "false"', async () => {
    const html = nextStep(await draw({ accountV18: false }));
    expect(html).toMatch(
      /<a class="text-link" href="\/account\/requests\/11111111-1111-4111-8111-111111111111">Open the Request<\/a>/,
    );
    expect(html).not.toContain('button button-primary" href="/account/requests/');
    expect(source(`${roomDir}/room-view.tsx`)).toContain(
      "next.act === 'request' && !accountV18 ? 'text-link' : 'button button-primary'",
    );
  });
});

describe('the Room with CORRIDRA_UX_ACCOUNT_V18 at "false"', () => {
  it('is drawn as before: no h1 of its own, the earlier header, the segmented lenses with Visit and Compare Quotes', async () => {
    const html = await draw({ accountV18: false, business: undefined });
    expect(html).not.toContain('<h1');
    expect(html).not.toContain('room18');
    expect(html).not.toContain('role="tablist"');
    expect(html).toContain('<header class="room-head">');
    expect(html).toContain('<h2 dir="auto">');
    expect(html).toContain('room-stage--timeline');
    expect(html).toContain('data-variant="room"');
    expect(html).toContain('mr-stage-heading');
    expect(html).toContain('Step 4 of 6');
    expectNoForbidden(html, ['Withdraw'], seen);
    expect(html).not.toContain('move18-pill');
    expect(html).toContain('aria-pressed');
    expect(html).toContain('>Compare Quotes<');
    expect(html).toContain('>Visit<');
    expect(html).not.toContain('>Meetings<');
    // The reference sits beside the title as before.
    expect(html).toContain('data-request-reference');
    expect(html).toContain('>Sourcing<');
    expect(html).not.toContain('>Buying<');
  });

  it('keeps the earlier lens order (Visit last) and the earlier three views without the board tabs', async () => {
    const html = await draw({ accountV18: false });
    expect(count(html, /class="room-lens"/g)).toBe(4);
    const names = [
      ...html.matchAll(
        /<span lang="[^"]*">([^<]*)<\/span><\/button>|<span>([^<]*)<\/span><\/button>/g,
      ),
    ];
    expect(names.map((m) => m[1] ?? m[2])).toEqual([
      'Overview',
      'Compare Quotes',
      'Evidence',
      'Visit',
    ]);
    expect(html).not.toContain('>Files<');
    expect(html).not.toContain('>Details and changes<');
  });

  it('draws the earlier Details view when the address names it', async () => {
    const html = await draw({ accountV18: false, initialLens: 'details' });
    expect(html).not.toContain('room18');
    expect(html).not.toContain('role="tabpanel"');
  });

  it('draws no new class from the v18 files and loads the page frame title as before', () => {
    const page = source(`${roomDir}/page.tsx`);
    expect(page).toContain('<span className="sr-only">Your request, in one place.</span>');
    expect(source(`${roomDir}/room-view.tsx`)).toContain(
      "...(accountV18 ? (['files', 'messages', 'details'] as Lens[]) : [])",
    );
  });
});

describe('the stage bar row variant', () => {
  it('draws the earlier bar when no variant is given and names a skipped stage only when the record gives the word', async () => {
    const { StageBar } = await load('components/mr/stage-bar.tsx');
    const plain = renderToStaticMarkup(createElement(StageBar, { status: 'ACTIVE' }));
    expect(plain).not.toContain('data-variant');
    const row = renderToStaticMarkup(createElement(StageBar, { status: 'ACTIVE', variant: 'row' }));
    expect(row).toContain('data-variant="row"');
    expect(row).not.toContain('data-shape="skipped"');
    // The hook for a future skipped-stage record, not built: nothing in the Room passes it today.
    const hooked = renderToStaticMarkup(
      createElement(StageBar, {
        status: 'ACTIVE',
        variant: 'row',
        skipped: { steps: ['visit'], word: 'From the record' },
      }),
    );
    expect(hooked).toContain('data-shape="skipped"');
    expect(hooked).toContain('Visit, From the record');
    expect(source(`${roomDir}/room-view.tsx`)).not.toContain('skipped=');
  });
  it('wraps to three by two on a phone with every name shown, and never hides a name', () => {
    const css = source('components/mr/stage-bar-row.css');
    expect(css).toMatch(
      /@media \(max-width: 40rem\) \{\s*\.mr-stage-wrap\[data-variant='row'\] \.mr-stage \{\s*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/,
    );
    expect(css).not.toMatch(/mr-stage-name\s*\{[^}]*display:\s*none/);
  });
});

describe('the request context read', () => {
  it('answers from the own list only: the reference when it has the shape, the business when it has a name', async () => {
    vi.resetModules();
    vi.doMock(resolve('apps/web/lib/work-items/load.ts'), () => ({
      loadWorkItems: async () => ({
        items: [
          { kind: 'request', id: 'r1', workspaceId: 'w1', reference: 'RQ-000112' },
          { kind: 'request', id: 'r2', workspaceId: 'w2', reference: 'not a reference' },
        ],
        workspaces: [
          { id: 'w1', name: ' Atelier Rahman ' },
          { id: 'w2', name: '' },
        ],
      }),
    }));
    const { requestContext } = await load('lib/work-items/request-context.ts');
    expect(await requestContext('s', 'i', 'r1')).toEqual({
      reference: 'RQ-000112',
      business: 'Atelier Rahman',
    });
    expect(await requestContext('s', 'i', 'r2')).toEqual({});
    expect(await requestContext('s', 'i', 'unknown')).toEqual({});
    vi.doUnmock(resolve('apps/web/lib/work-items/load.ts'));
  });
});
