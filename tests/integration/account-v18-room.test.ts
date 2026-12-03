import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { expectNoForbidden, findForbidden } from './support/forbidden-words';

// Customer account v18 Request Room (canvas "Request room"; owner, 3 Dec 2026: "whatever you've shown me, it has to be
// exactly that"): the request title is the one h1; a way back to My Work; chips for the journey (Buying, Selling), the route
// with flags, the status words My Work uses and Sample or Real; a meta line with the reference; a horizontal six-segment
// stage bar whose stages with no record say "Not tracked yet"; one next-step band; four views as links (Overview, Results,
// Messages, Details); Details with the answers as sent and Withdraw this request; Meetings as label and value pairs.
// With CORRIDRA_UX_ACCOUNT_V18 at "false" the Room is drawn exactly as before.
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
    ...rest
  }: {
    children: unknown;
    href: string;
    className?: string;
    prefetch?: boolean;
    'aria-current'?: string;
  }) =>
    // The prefetch hint is Next's own and is not an attribute; aria-current is the Room's, so it is kept.
    createElement(
      'a',
      { href, className, 'aria-current': rest['aria-current'] },
      children as never,
    ),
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
    // The way back: a real link to My Work with the arrow. The reference is in the meta line with the date received.
    expect(html).toContain('<a class="room18-back" href="/account?view=work">');
    expect(html).toContain('My Work');
    expect(html).toMatch(/<span data-request-reference="true">RQ-000112<\/span> · Received /);
    // The chips: journey word, route with flags, My Work's status words, the data mode.
    expect(html).toContain('>Buying<');
    expect(html).toContain('ux-route-line');
    expect(html).toContain('Bangladesh');
    expect(html).not.toContain('→');
    expect(html).toContain('move18-pill');
    expect(html).toContain('>Visit<');
    expect(html).toContain('mr-mode');
    // The reference is only in the meta line.
    expect(count(html, /RQ-000112/g)).toBe(1);
  });

  it('leaves out what the list did not give: no reference, and the business only in Details', async () => {
    const html = await draw({ business: undefined, reference: undefined });
    expect(html).toContain('My Work');
    expect(html).not.toContain('data-request-reference');
    expectNoForbidden(html, ['Atelier Rahman', 'RQ-'], seen);
    // The business is a row of "Your answers, as sent", not of the header.
    expect(await draw({ tab: 'details' })).toContain(
      '<dt>Business</dt><dd dir="auto">Atelier Rahman</dd>',
    );
    expectNoForbidden(await draw(), ['Atelier Rahman'], seen);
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
    expect(page).toContain("const v18 = uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18');");
    expect(page).toContain('accountV18={v18}');
    expect(page).toContain('const context = v18 ? await requestContext(');
  });
});

describe('the four views on v18', () => {
  const links = (html: string) =>
    [...html.matchAll(/<a class="room18-tab"([^>]*?) href="([^"]*)">([^<]*)<\/a>/g)].map((m) => ({
      href: m[2],
      current: m[1]!.includes('aria-current="page"'),
      word: m[3],
    }));

  it('are four links in one navigation landmark, in the canvas order, with the current one named by aria-current', async () => {
    const html = await draw();
    expect(html).toContain('<nav class="room18-tabs" aria-label="Request views"');
    expect(links(html)).toEqual([
      {
        href: '/account/rooms/11111111-1111-4111-8111-111111111111',
        current: true,
        word: 'Overview',
      },
      {
        href: '/account/rooms/11111111-1111-4111-8111-111111111111?tab=results',
        current: false,
        word: 'Results',
      },
      {
        href: '/account/rooms/11111111-1111-4111-8111-111111111111?tab=messages',
        current: false,
        word: 'Messages',
      },
      {
        href: '/account/rooms/11111111-1111-4111-8111-111111111111?tab=details',
        current: false,
        word: 'Details',
      },
    ]);
    expect(count(html, /aria-current="page"/g)).toBe(1);
    // Links, not a tab widget: no tab roles, no panel role, no arrow key handling.
    for (const gone of [
      'role="tab"',
      'role="tablist"',
      'role="tabpanel"',
      'aria-selected',
      'aria-pressed',
    ])
      expectNoForbidden(html, [gone], seen);
  });

  it('mark the view the address names, and fall back to the Overview for a view that does not exist', async () => {
    for (const tab of ['results', 'messages', 'details'])
      expect(
        links(await draw({ tab }))
          .find((link) => link.current)
          ?.word.toLowerCase(),
      ).toBe(tab);
    const { roomTabFor } = await load('lib/ux/room-tabs.ts');
    expect(roomTabFor('zzz')).toEqual({ tab: 'overview', redirect: false });
    expect(roomTabFor(['results', 'details'])).toEqual({ tab: 'overview', redirect: false });
    expect(roomTabFor(undefined)).toEqual({ tab: 'overview', redirect: false });
  });

  it('send every earlier name to the view that now holds it, and say the address should be replaced', async () => {
    const { roomTabFor } = await load('lib/ux/room-tabs.ts');
    for (const [old, now] of [
      ['suppliers', 'results'],
      ['meetings', 'results'],
      ['files', 'messages'],
      ['saved', 'details'],
    ] as const) {
      expect(roomTabFor(old), old).toEqual({ tab: now, redirect: true });
    }
    // The earlier Meetings and comparison links from My Work (`?view=`) land on Results too.
    expect(roomTabFor(undefined, 'meetings')).toEqual({ tab: 'results', redirect: true });
    expect(roomTabFor(undefined, 'compare')).toEqual({ tab: 'results', redirect: true });
    // A current name wins over an earlier `view`.
    expect(roomTabFor('details', 'meetings')).toEqual({ tab: 'details', redirect: false });
  });

  it('are redirected by the page before anything is read, only while the account switch is on', () => {
    const page = source(`${roomDir}/page.tsx`);
    expect(page).toContain('const wanted = roomTabFor(query.tab, query.view);');
    expect(page).toMatch(/if \(v18 && wanted\.redirect\)\s*redirect\(/);
    expect(page.indexOf('wanted.redirect')).toBeLessThan(page.indexOf('await loadRoomLink('));
    expect(page).toContain('tab={wanted.tab}');
    expect(page).toContain("landed={query.sent === '1'}");
  });

  it('retire the saved request page into Details with a redirect, and keep it as it was with the switch at "false"', () => {
    const page = source('app/account/requests/[requestId]/page.tsx');
    expect(page).toMatch(
      /if \(uxSwitchOn\('CORRIDRA_UX_ACCOUNT_V18'\) && uxSwitchOn\('CORRIDRA_UX_ROAD'\)\)\s*redirect\(roomTabHref\(parsed\.data, 'details'\)\);/,
    );
    // The redirect sits before the session is read: the Room asks for the sign-in itself.
    expect(page.indexOf("roomTabHref(parsed.data, 'details')")).toBeLessThan(
      page.indexOf('const session = await auth'),
    );
    expect(page).toContain('<CustomerRequestDetail');
  });

  it('draw the Room only inside the shared navigation and keep the tab styles to the current link and tokens', () => {
    const css = source(`${roomDir}/room-v18.css`);
    expect(css).toMatch(
      /\.room18-tab\[aria-current='page'\] \{\s*box-shadow: inset 0 -2px 0 var\(--brand\);/,
    );
    expect(css).not.toMatch(
      /#[0-9a-fA-F]{3,8}\b|rgb\(|text-transform:\s*(capitalize|uppercase)[^}]*button/,
    );
    expect(css).not.toContain("role='tab'");
  });
});

describe('Your next step on v18', () => {
  const band = (html: string) =>
    html.slice(
      html.indexOf('<section class="room18-band"'),
      html.indexOf('</section>', html.indexOf('<section class="room18-band"')),
    );

  it('is one band named by its headline: the label, the headline and the one sentence of a request just received', async () => {
    const html = band(
      await draw({}, detail({ progress: { ...detail().progress, status: 'DRAFT' } })),
    );
    expect(html).toMatch(
      /<section class="room18-band" data-tone="dark" aria-labelledby="[^"]+" lang="en">/,
    );
    expect(html).toContain('<small>Your next step</small>');
    expect(html).toMatch(/<h2 id="[^"]+">Nothing for you to do yet\.<\/h2>/);
    expect(html).toContain(
      '<p>We are reviewing your request. We will tell you here when something needs you.</p>',
    );
    expect(html).not.toMatch(/ — | – /);
    expect(count(band(await draw()), /<h2/g)).toBe(1);
  });

  it('draws no Ask a Question button while messages are not open, so no button leads nowhere', async () => {
    const html = band(
      await draw({}, detail({ progress: { ...detail().progress, status: 'DRAFT' } })),
    );
    expect(html).not.toContain('<a ');
    expect(html).not.toContain('<button');
    expect(source(`${roomDir}/room-v18-view.tsx`)).toMatch(
      /\{messages\.open \? \(\s*<Link prefetch=\{false\} className="button" href=\{askHref\}>/,
    );
    expect(source(`${roomDir}/room-v18-view.tsx`)).toContain(
      "const askHref = `${roomTabHref(requestId, 'messages')}#compose`;",
    );
  });

  it('names the stage the team is at, from the record, for a request past its first step', async () => {
    const html = band(await draw());
    expect(html).toContain('Meetings are being arranged or held.');
    expect(html).toContain('The Corridra team will tell you here when something needs you.');
  });

  it('says a report is ready, with the real count of buyers or suppliers found, and one Review Report link to Results', async () => {
    const { RoomBand } = await load(`${roomDir}/room-v18.tsx`);
    const { v18RoomWords } = await load('lib/ux/account-v18-words.ts');
    expect(v18RoomWords.band.report.found(3, 'buyer')).toBe('Review the report: 3 buyers found.');
    expect(v18RoomWords.band.report.found(1, 'supplier')).toBe(
      'Review the report: 1 supplier found.',
    );
    const html = renderToStaticMarkup(
      createElement(
        RoomBand,
        {
          id: 'b',
          tone: 'light',
          eyebrow: 'Your next step',
          title: v18RoomWords.band.report.found(3, 'buyer'),
          body: v18RoomWords.band.report.body,
        },
        createElement('a', { href: '/x' }, 'Review Report'),
      ),
    );
    expect(html).toContain('data-tone="light"');
    expect(html).toContain('Each fact in the report shows how it is known.');
    expect(html).toContain('>Review Report<');
    const view = source(`${roomDir}/room-v18-view.tsx`);
    expect(view).toContain("href={roomTabHref(requestId, 'results')}");
    // Without a report that was read, no count is claimed.
    expect(view).toMatch(
      /companies\.length\s*\? words\.band\.report\.found\(companies\.length, noun\)\s*: words\.band\.report\.ready/,
    );
  });

  it('is grey for a withdrawn request, with the canvas words and Undo Withdrawal only while the command is open', () => {
    const view = source(`${roomDir}/room-v18-view.tsx`);
    expect(view).toContain("bandKind === 'withdrawn'");
    expect(view).toMatch(
      /\{withdrawal\.state\.open \? \(\s*<button[\s\S]*?words\.band\.withdrawn\.action/,
    );
    const words = source('lib/ux/account-v18-words.ts');
    for (const line of [
      "eyebrow: 'Withdrawn'",
      "title: 'You withdrew this request.'",
      "body: 'The team has stopped work. You can undo this from My Work, Closed.'",
      "action: 'Undo Withdrawal'",
    ])
      expect(words).toContain(line);
  });

  it('is a dark, light or grey card by token, with the one action as a capsule', () => {
    const css = source(`${roomDir}/room-v18.css`);
    const rule = (selector: string) =>
      css.match(new RegExp(`${selector.replace(/[.[\]()'=]/g, '\\$&')} \\{([^}]*)\\}`))?.[1] ?? '';
    expect(rule('.room18-band')).toContain('display: grid;');
    expect(rule('.room18-band')).toContain('padding: var(--band-pad-v18);');
    expect(rule('.room18-band')).toContain('border-radius: var(--radius-card-v18);');
    expect(rule(".room18-band[data-tone='light']")).toContain('background: var(--surface-subtle);');
    expect(rule('.room18-band-words > h2')).toContain('font-size: var(--text-h2);');
    expect(rule('.room18-band-words > h2')).toContain('font-family: var(--serif);');
    expect(css).toMatch(
      /\.room18-band-action :is\(\.button, \.button-secondary\) \{[^}]*border-radius: 999px;/,
    );
    const block = css.slice(css.indexOf('/* The next-step band'), css.indexOf('/* Header:'));
    expect(block).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|font-size: \d+px/i);
  });

  it('puts a green status line on top once, only when the address says the request was just sent', async () => {
    const landed = await draw({ landed: true });
    expect(landed).toContain('role="status"');
    expect(landed).toContain('Request sent. RQ-000112 is now in My Work.');
    expectNoForbidden(await draw(), ['Request sent.'], seen);
    const { v18RoomWords } = await load('lib/ux/account-v18-words.ts');
    expect(v18RoomWords.sent(undefined)).toBe('Request sent. It is now in My Work.');
  });
});

describe('the Overview and Results on v18', () => {
  it('shows What happens next and Need hands-on help for a request nobody has answered yet, and no help card without the service switch', async () => {
    const received = detail({ progress: { ...detail().progress, status: 'DRAFT' } });
    const html = await draw({ serviceRequestsEnabled: true }, received);
    expect(html).toContain('>What happens next<');
    for (const line of [
      'We review your request',
      'This is where you are now.',
      'We send you a report',
      'Suppliers, meetings and evidence, all in this room.',
      'You decide',
      'Visit, compare, or ask for more.',
      'Need hands-on help?',
      'Paid local help',
      'A quote lists every cost and everything left out. Nothing is charged until you accept.',
    ])
      expect(html).toContain(line);
    expect(html).toMatch(
      /<a class="button button-secondary" href="\/account\/rooms\/[^"]+\/help">Get Paid Local Help<\/a>/,
    );
    // Only a request just received is "here" at the first step: the stage bar's step and the first step of the card.
    expect(count(html, /aria-current="step"/g)).toBe(2);
    // A request further along does not claim to be at the first step.
    expectNoForbidden(
      await draw({ serviceRequestsEnabled: true }),
      ['This is where you are now.'],
      seen,
    );
    const off = await draw({ serviceRequestsEnabled: false }, received);
    expectNoForbidden(off, ['Get Paid Local Help', 'Need hands-on help?'], seen);
  });

  it('says plainly there is nothing to review in Results until a report exists, with no button', async () => {
    const html = await draw({ tab: 'results' });
    expect(html).toContain('>Nothing to review yet<');
    expect(html).toContain(
      'When the team delivers a report, suppliers, meetings and evidence appear here automatically. You do not need to save anything.',
    );
    expect(html).not.toContain('role="tabpanel"');
  });

  it('offers the delivered report in Results with the existing acknowledgement, never a silent save', async () => {
    const task = {
      kind: 'save',
      report: {
        assignmentId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        savedResourceId: null,
        title: 'Report',
        expiresAt: '2027-01-01T00:00:00Z',
      },
    };
    const html = await draw({
      tab: 'results',
      link: { reportAvailable: true, savedResourceId: null },
      task,
    });
    expect(html).toContain('>Your report is ready<');
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('Save and Open Approved Report');
    // The save is only ever sent by the form: nothing in the view calls the command on its own.
    expect(source(`${roomDir}/room-v18-view.tsx`)).not.toContain('acceptAssignedMission');
  });

  it('lists the companies with the label that says how each is known, and what the labels mean, from the report only', () => {
    const sections = source(`${roomDir}/room-sections.tsx`);
    expect(sections).toContain('factNameFor(company.verification)');
    expect(sections).toContain('factLabels.slice(0, 3)');
    expect(sections).toContain('<summary>{copy.legend}</summary>');
    expect(sections).toContain("evidenceNames = ['Evidence available', 'Verified']");
    const words = source('lib/ux/account-v18-words.ts');
    expect(words).toContain("legend: 'What the labels mean'");
    expect(source(`${roomDir}/room-view.tsx`)).not.toContain('invented');
  });

  it('counts only what the report holds: with evidence out of the companies, never a made-up total', async () => {
    const { withEvidence } = await load(`${roomDir}/room-sections.tsx`);
    const company = (verification: string) => ({ verification });
    expect(
      withEvidence([company('VERIFIED'), company('EVIDENCE_AVAILABLE'), company('SELF_DECLARED')]),
    ).toBe(2);
    expect(withEvidence([])).toBe(0);
  });

  it('lists a meeting a company proposed, read only: there is no Accept without a meeting command', async () => {
    const { proposedMeetings } = await load(`${roomDir}/room-sections.tsx`);
    const meeting = (over: Record<string, unknown>) => ({
      label: 'Northgate Retail',
      status: 'PROPOSED',
      startsAt: '2026-12-08T04:00:00Z',
      endsAt: null,
      timezone: 'Asia/Dhaka',
      location: 'Video call',
      scheduleChanged: false,
      ...over,
    });
    expect(
      proposedMeetings([
        meeting({}),
        meeting({ status: 'SCHEDULED' }),
        meeting({ startsAt: null }),
        meeting({ scheduleChanged: true }),
      ]),
    ).toHaveLength(1);
    const sections = source(`${roomDir}/room-sections.tsx`);
    expect(sections).not.toMatch(/Accept|fetch\(/);
  });
});

describe('Messages on v18', () => {
  const closed = { loaded: true, open: false, reasonShared: false };
  const open = { loaded: true, open: true, reasonShared: false };
  const messages = async (state: unknown, replies: unknown[] = []) => {
    const { RoomMessages } = await load(`${roomDir}/room-messages.tsx`);
    return renderToStaticMarkup(
      createElement(RoomMessages, {
        requestId: '11111111-1111-4111-8111-111111111111',
        scope: { subject: 's', issuer: 'i' },
        state,
        earlierReplies: replies,
      }),
    );
  };

  it('shows one plain "not available yet" line and no composer, no attach button and no question card while the module is closed', async () => {
    const html = await messages(closed);
    expect(html).toContain('Messages with the Corridra team');
    expect(html).toContain('Messages are not available yet.');
    for (const dead of ['<textarea', '<button', 'Attach a File', 'Ask a question', 'type="file"'])
      expectNoForbidden(html, [dead], seenAnyCase);
  });

  it('keeps the team replies already sent readable while the module is closed', async () => {
    const html = await messages(closed, [
      { body: 'We have three supplier options for you.', createdAt: '2026-11-27T10:00:00Z' },
    ]);
    expect(html).toContain('We have three supplier options for you.');
    expect(html).toContain('Corridra team');
    expect(html).toContain('Messages are not available yet.');
    expectNoForbidden(html, ['<textarea'], seen);
  });

  it('draws nothing until the module state is known, then shows the composer and the question card when it is open', async () => {
    const waiting = await messages({ loaded: false, open: false, reasonShared: false });
    expect(waiting).toContain('aria-busy="true"');
    expectNoForbidden(waiting, ['<textarea'], seen);
    const html = await messages(open);
    expect(html).toContain('No replies yet. Write below and the team answers here.');
    expect(html).toContain('>Write to the Corridra team</label>');
    expect(html).toContain('rows="3"');
    expect(html).toContain('>Attach a File<');
    expect(html).toContain('accept=".pdf,.png,.jpg,.jpeg,.docx,.xlsx,.csv,.txt"');
    expect(html).toContain('The team replies here. You will see it on Home.');
    expect(html).toContain('>Ask a question<');
    expect(html).toContain('>Ask a Question<');
  });

  it('greys Send with its reason as visible text and keeps it focusable', async () => {
    const html = await messages(open);
    expect(html).toMatch(
      /<button type="submit" class="button" aria-disabled="true">Send<\/button>/,
    );
    expect(html).toContain('Write a message to send it.');
    expect(html).toContain(
      'PDF, PNG, JPG, DOCX, XLSX, CSV or TXT. Up to 4 MB each, 5 per message.',
    );
  });

  it('never says a file was scanned or safe, and never claims a size the server does not take', async () => {
    const { v18RoomWords } = await load('lib/ux/account-v18-words.ts');
    // Every sentence of the Messages words, with the functions called, so only what a person reads is checked.
    const read = (value: unknown): string[] =>
      typeof value === 'string'
        ? [value]
        : typeof value === 'function'
          ? read((value as (...args: string[]) => unknown)('file.pdf', 'x'))
          : value && typeof value === 'object'
            ? Object.values(value).flatMap(read)
            : [];
    const said = read(v18RoomWords.messages).join('\n');
    expectNoForbidden(said, ['scanned', 'virus', 'safe', 'clean', '10 MB'], seenAnyCase);
    expectNoForbidden(await messages(open), ['scanned', 'safe', 'clean', '10 MB'], seenAnyCase);
  });

  it('checks a file in the browser with the same limits as the server, and says why one is refused', async () => {
    const { messageFileProblem, messageFileBytesMax, messageFilesMax } =
      await load('lib/ux/message-files.ts');
    expect(messageFilesMax).toBe(5);
    expect(messageFileBytesMax).toBe(4194304);
    expect(messageFileProblem({ name: 'quote.pdf', size: 1000 })).toBeNull();
    expect(messageFileProblem({ name: 'QUOTE.XLSX', size: messageFileBytesMax })).toBeNull();
    expect(messageFileProblem({ name: 'big.pdf', size: messageFileBytesMax + 1 })).toBe(
      'big.pdf is over 4 MB.',
    );
    expect(messageFileProblem({ name: 'setup.exe', size: 10 })).toBe(
      'setup.exe is not a supported file.',
    );
    expect(messageFileProblem({ name: 'noextension', size: 10 })).toBe(
      'noextension is not a supported file.',
    );
    expect(messageFileProblem({ name: 'empty.txt', size: 0 })).toBe(
      'empty.txt is not a supported file.',
    );
  });

  it('sends each file in its own request with its own command id, then the message, over the existing routes only', () => {
    const view = source(`${roomDir}/room-messages.tsx`);
    expect(view).toContain("const messageEndpoint = '/api/customer-request-messages';");
    expect(view).toContain("const fileEndpoint = '/api/customer-request-message-files';");
    expect(view).toContain("'Content-Type': 'application/octet-stream'");
    expect(view).toContain("'x-command-id': item.commandId");
    expect(view).toContain("kind: 'message'");
    expect(view).toContain("kind: 'question'");
    // A retry of a lost answer sends the same command again: the id is cleared only on a confirmed send.
    expect(view).toContain('messageCommand.current ??= crypto.randomUUID();');
    expect(view).toContain('messageCommand.current = null;');
  });

  it('is read once for the Room, and a failed or missing module is a closed one', () => {
    const view = source(`${roomDir}/room-messages.tsx`);
    expect(view).toMatch(
      /open: value\?\.open === true,\s*reasonShared: value\?\.reasonShared === true/,
    );
    expect(view).toContain('setState({ loaded: true, open: false, reasonShared: false })');
  });
});

describe('Details and Withdraw on v18', () => {
  it('is the answers as sent, with the business, the original kept line and no change button', async () => {
    const html = await draw(
      { tab: 'details' },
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
    expect(html).toContain('>Your answers, as sent<');
    expect(count(html, /class="room18-card"/g)).toBe(1);
    expect(html).toContain('<dt>Goal</dt>');
    expect(html).toContain('Source suppliers');
    expect(html).toContain('<dt>Route</dt>');
    expect(html).toContain('Minimum order quantity (MOQ)');
    expect(html).toContain('5000 m');
    // The original budget keeps its own currency and no conversion.
    expect(html).toContain('<dt>Budget</dt>');
    expect(html).toMatch(/USD|\$2,500/);
    expect(html).toContain('<dt>Business</dt>');
    expect(html).toContain('Your original is kept exactly as sent.');
    expect(html).toContain('A request is not a contract, a confirmed meeting or a deal.');
    expectNoForbidden(html, ['Change Your Answers', 'Version 2', 'v2', 'History'], seenAnyCase);
    expect(html).not.toMatch(/[–—]/);
  });

  it('writes "Not provided" for a missing goal and draws no route when the request names no places', async () => {
    const html = await draw(
      { tab: 'details' },
      detail({}, { objective: '', market: undefined, experience: undefined }),
    );
    expect(html).toContain('<dd dir="auto">Not provided</dd>');
    expect(html).not.toContain('<dt>Route</dt>');
  });

  it('offers Withdraw this request only when the withdrawal command is open, and Undo only when it is withdrawn and open', async () => {
    const { RoomWithdrawCard } = await load(`${roomDir}/room-withdraw.tsx`);
    const card = (withdrawal: unknown) =>
      renderToStaticMarkup(
        createElement(RoomWithdrawCard, {
          withdrawal,
          reasonShared: false,
          onWithdraw: async () => ({ ok: true }),
          onUndo: () => {},
          undoing: false,
        }),
      );
    const openCard = card({ open: true, withdrawn: false, at: null });
    expect(openCard).toContain('>Withdraw this request<');
    expect(openCard).toContain(
      'The team stops work on it. You can undo this from My Work, Closed.',
    );
    expect(openCard).toContain('>Withdraw Request<');
    expect(openCard).toContain('room18-danger-outline');
    expectNoForbidden(openCard, ['Undo Withdrawal'], seen);
    // Closed: nothing at all, not even a heading.
    expect(card({ open: false, withdrawn: false, at: null })).toBe('');
    const done = card({ open: true, withdrawn: true, at: '2026-12-03T07:13:00Z' });
    expect(done).toContain('Withdrawn on 3 Dec 2026. Your reason is kept with the request.');
    expect(done).toContain('id="room18-undo"');
    expect(done).toContain('>Undo Withdrawal<');
    expectNoForbidden(done, ['>Withdraw Request<'], seen);
    // Withdrawn while the command is closed: the date is true, and no button would work, so none is drawn.
    const stuck = card({ open: false, withdrawn: true, at: '2026-12-03T07:13:00Z' });
    expect(stuck).toContain('Withdrawn on 3 Dec 2026.');
    expectNoForbidden(stuck, ['Undo Withdrawal'], seen);
  });

  it('keeps the existing command, the 10 to 500 character reason, one command id per decision and the canvas words', () => {
    const withdraw = source(`${roomDir}/room-withdraw.tsx`);
    expect(withdraw).toContain("const endpoint = '/api/customer-request-withdrawals';");
    expect(withdraw).toContain('const minReason = 10;');
    expect(withdraw).toContain('const maxReason = 500;');
    expect(withdraw).toContain('commands.current[action] ??= crypto.randomUUID();');
    expect(withdraw).toContain('commands.current[action] = null;');
    expect(withdraw).toContain("'withdraw' | 'restore'");
    expect(withdraw).toContain('returnFocusTo');
    expect(withdraw).toContain('data-autofocus');
    expect(withdraw).toContain("aria-disabled={busy || problem !== ''}");
    expect(withdraw).toContain('if (busy || problem) return;');
    const words = source('lib/ux/account-v18-words.ts');
    for (const line of [
      "title: 'Withdraw this request?'",
      "body: 'Tell the team why, in a few words. They will stop work. You can undo this later.'",
      "label: 'Reason (10 to 500 characters)'",
      "keep: 'Keep Request'",
      "withdraw: 'Withdraw Request'",
      "short: 'Add at least 10 characters.'",
      "long: 'Shorten to 500 characters.'",
    ])
      expect(words).toContain(line);
  });

  it('says the team will read the reason only while the message module says the reason is shared', async () => {
    const withdraw = source(`${roomDir}/room-withdraw.tsx`);
    expect(withdraw).toContain(
      '{reasonShared ? <p className="room18-sheet-note">{words.reasonShared}</p> : null}',
    );
    expect(source('lib/ux/account-v18-words.ts')).toContain(
      "reasonShared: 'The team will read your reason.'",
    );
    // The flag comes from GET /api/customer-request-messages with no request id, and anything unclear is false.
    const messages = source(`${roomDir}/room-messages.tsx`);
    expect(messages).toContain('fetch(messageEndpoint, {');
    expect(messages).toContain('reasonShared: value?.reasonShared === true');
    expect(source(`${roomDir}/room-v18-view.tsx`)).toContain(
      'reasonShared={messages.reasonShared}',
    );
  });

  it('draws the sheet as a bottom sheet on a phone and a centred one from 40rem, by token', () => {
    const css = source(`${roomDir}/room-v18.css`);
    expect(css).toMatch(
      /dialog\.ux-dialog:has\(\.room18-sheet\) \{[^}]*border-radius: var\(--radius-sheet-v18\) var\(--radius-sheet-v18\) 0 0;/,
    );
    expect(css).toMatch(
      /@media \(min-width: 40rem\) \{\s*dialog\.ux-dialog:has\(\.room18-sheet\) \{[^}]*border-radius: var\(--radius-sheet-v18\);/,
    );
    expect(css).toContain('inline-size: min(30rem, 100vw);');
  });
});

describe('Get paid local help on v18', () => {
  it('uses the three services of the catalogue, preselects one from the request type and sends the existing create command', () => {
    const help = source(`${roomDir}/room-help.tsx`);
    expect(help).toContain(
      "const offered = ['managed-sourcing', 'managed-market-access', 'managed-delegation'] as const;",
    );
    expect(help).toContain("SOURCE: 'managed-sourcing'");
    expect(help).toContain("SELL: 'managed-market-access'");
    expect(help).toContain("ORGANISE: 'managed-delegation'");
    expect(help).toContain("action: 'create'");
    expect(help).toContain("contextKind: 'request'");
    expect(help).toContain('contextRef: requestId');
    // One command id for a retry, so a lost answer cannot create a second request.
    expect(help).toContain('const body = pending.current ??');
    expect(help).not.toMatch(/fetch\(/);
    const words = source('lib/ux/account-v18-words.ts');
    for (const line of [
      "h1: 'Get paid local help'",
      "group: 'Which help do you need?'",
      "send: 'Request a Quote'",
      "sentDone: 'Quote requested. The reply arrives in this request.'",
      "'managed-sourcing': 'Matched to your request. Priced for a fixed scope.'",
    ])
      expect(words).toContain(line);
  });

  it('is a page of the Room, behind the account switch, and the earlier help form when the switch is "false"', () => {
    const page = source(`${roomDir}/help/page.tsx`);
    expect(page).toContain("if (!uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18'))");
    expect(page).toContain(
      'redirect(`/account/service-requests/new?kind=request&ref=${parsed.data}`)',
    );
    expect(page).toContain('serviceRequestSession');
    expect(page).toContain('workspaceId={context.workspaceId}');
  });

  it('draws its card on the Overview only where the service request flow is on', () => {
    const view = source(`${roomDir}/room-v18-view.tsx`);
    expect(view).toContain(
      '{serviceRequestsEnabled ? <RoomHelpCard requestId={requestId} /> : null}',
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

  it('is only used by the Results view on v18, read only; the earlier list is drawn off', () => {
    const sections = source(`${roomDir}/room-sections.tsx`);
    expect(sections).toMatch(
      /<TripListV18\s+itinerary=\{itinerary\}\s+locale=\{locale\}\s+noun=\{meetingNoun\}\s+helpHref=\{null\}/,
    );
    const view = source(`${roomDir}/room-view.tsx`);
    expect(view).toContain('<TripList itinerary={itinerary} locale={locale} />');
    expect(view).not.toContain('TripListV18');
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

  it('does not draw the four views, the band or the Withdraw sheet, whatever the address names', async () => {
    const html = await draw({ accountV18: false, initialLens: 'trip' });
    expect(html).not.toContain('room18');
    expect(html).not.toContain('role="tabpanel"');
    // The views of v18 are not reachable: an address naming one opens the earlier Overview.
    const named = await draw({ accountV18: false, tab: 'details' });
    expect(named).not.toContain('room18');
    expect(named).not.toContain('Your answers, as sent');
  });

  it('draws no new class from the v18 files and loads the page frame title as before', () => {
    const page = source(`${roomDir}/page.tsx`);
    expect(page).toContain('<span className="sr-only">Your request, in one place.</span>');
    const view = source(`${roomDir}/room-view.tsx`);
    expect(view).toContain(
      'return props.accountV18 === false ? <EarlierRoom {...props} /> : <RoomV18View {...props} />;',
    );
    // The earlier Room has no file of v18 in it: no band, tab links, withdraw card or message composer.
    for (const v18Only of ['RoomBand', 'RoomTabLinks', 'RoomWithdraw', 'RoomMessages', 'room18'])
      expect(view.slice(view.indexOf('function EarlierRoom')), v18Only).not.toContain(v18Only);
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
    // The workspace id is for the help request: it is the business the request was sent for.
    expect(await requestContext('s', 'i', 'r1')).toEqual({
      reference: 'RQ-000112',
      business: 'Atelier Rahman',
      workspaceId: 'w1',
    });
    expect(await requestContext('s', 'i', 'r2')).toEqual({ workspaceId: 'w2' });
    expect(await requestContext('s', 'i', 'unknown')).toEqual({});
    vi.doUnmock(resolve('apps/web/lib/work-items/load.ts'));
  });
});
