import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { customerTabs } from '../../apps/web/lib/ux/customer-navigation';
import { customerSearchPages, type PageEntry } from '../../apps/web/lib/ux/customer-search-pages';

// The new designs of claude/home-v44 are live by default and keep an off switch (owner, 28 Nov 2026). Each switch
// set to exactly "false" returns its surface to what main drew before; unset, the new design is drawn.
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  type: unknown,
  props?: unknown,
  ...children: unknown[]
) => unknown;
const render = web('react-dom/server').renderToStaticMarkup as (element: unknown) => string;
const read = (path: string) => readFileSync(resolve(path), 'utf8');
const load = async (path: string) => await import(/* @vite-ignore */ `../../apps/web/${path}`);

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
  redirect: (to: string) => {
    throw new Error('redirect:' + to);
  },
  notFound: () => {
    throw new Error('notFound');
  },
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  usePathname: () => '/',
}));
vi.mock('../../packages/config/src/index.ts', () => ({
  readNeonAuthConfig: () => ({ NEON_AUTH_BASE_URL: 'https://auth.example' }),
}));
// My Businesses reads the business acted for through a server-only module; the off page never reaches that read.
vi.mock('server-only', () => ({}));
vi.mock('../../apps/web/lib/foundations', () => ({ foundations: () => ({}) }));
vi.mock('../../apps/web/lib/neon-auth', () => ({
  neonAuth: () => ({ getSession: async () => ({ data: { user: { id: 'user-1' } } }) }),
}));
vi.mock('../../apps/web/components/workspace-shell', () => ({
  WorkspaceShell: ({ children, title }: { children: unknown; title: string }) =>
    createElement('main', { 'data-shell': 'workspace', 'data-title': title }, children),
}));
vi.mock('../../apps/web/components/customer-shell', () => ({
  CustomerShell: ({ children, title }: { children: unknown; title: string }) =>
    createElement('main', { 'data-shell': 'customer', 'data-title': title }, children),
}));

const names = [
  'CORRIDRA_UX_ACCOUNT_V18',
  'CORRIDRA_UX_ACCESS_WINDOW_V11',
  'CORRIDRA_UX_WORK_SIGNIN_V12',
  'CORRIDRA_UX_PLAN_V10',
  'CORRIDRA_UX_START_V13',
  'CORRIDRA_UX_TYPE_SCALE_V1',
  'CORRIDRA_UX_TAKING_PART_V2',
  'CORRIDRA_UX_ORGANISING_V2',
  'CORRIDRA_UX_ROOM_V2',
  'CORRIDRA_UX_LIBRARY',
];
beforeEach(() => {
  for (const key of names) delete process.env[key];
});
afterEach(() => {
  for (const key of names) delete process.env[key];
});

const labels = (pages: PageEntry[]) => pages.map((p) => p.label);
const everything = {
  companies: true,
  move: false,
  billing: true,
  notificationSettings: true,
  organisationProfiles: true,
  workspaces: [{ id: 'w1', name: 'One' }],
};

describe('customer account v18 switch', () => {
  it('unset, the sidebar is Home, My Work, Companies, Delegations, More', () => {
    expect(customerTabs({ companies: true, move: false }).map((t) => t.label)).toEqual([
      'Home',
      'My Work',
      'Companies',
      'Delegations',
      'More',
    ]);
  });
  it('false, the sidebar is the earlier Home, Requests, Companies, Meetings, Reports', () => {
    expect(
      customerTabs({ companies: true, move: false, v18: false }).map((t) => [
        t.key,
        t.label,
        t.href,
        t.icon,
        t.labelKey,
      ]),
    ).toEqual([
      ['home', 'Home', '/account', 'home', 'wse.nav.home'],
      ['requests', 'Requests', '/account?view=work', 'work', 'wse.nav.work'],
      ['companies', 'Companies', '/account/companies', 'company', 'wse.nav.companies'],
      ['meetings', 'Meetings', '/account/meetings', 'calendar', undefined],
      ['reports', 'Reports', '/account?view=results', 'library', 'wse.nav.results'],
    ]);
  });
  it('Search finds Meetings and Reports either way, and lists no My Work tab when off', () => {
    const on = labels(customerSearchPages(everything));
    expect(on).toEqual(expect.arrayContaining(['My Work', 'Meetings', 'Reports']));
    const off = labels(customerSearchPages({ ...everything, v18: false }));
    expect(off).toEqual(expect.arrayContaining(['Requests', 'Meetings', 'Reports']));
    expect(off).not.toContain('My Work');
    expect(off).not.toContain('Delegations');
  });
  it('off, the shell has no Acting for, the account has no My Work tabs or More list, and Listen stays', () => {
    const shell = read('apps/web/components/customer-shell.tsx');
    expect(shell).toContain("const v18 = uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18');");
    expect(shell).toContain('{v18 ? <ActingFor /> : null}');
    expect(shell).toContain('accountV18={v18}');
    const account = read('apps/web/app/account/page.tsx');
    // Three v18 sections, the More cards, the Security panel's Sign Out (drawn only while v18 is off) and the tab block
    // that is drawn only while v18 is off.
    expect(account.match(/uxSwitchOn\('CORRIDRA_UX_ACCOUNT_V18'\) && \(/g)).toHaveLength(5);
    expect(read('apps/web/app/account/meetings/page.tsx')).toContain(
      '{uxSwitchOn(\'CORRIDRA_UX_ACCOUNT_V18\') && <MyWorkTabs current="meetings" meetings />}',
    );
  });
  it('off, the Delegations and My Businesses pages do not exist; unset, they do', async () => {
    const { default: hub } = await load('app/account/delegation-hub/page.tsx');
    const { default: businesses } = await load('app/account/businesses/page.tsx');
    process.env.CORRIDRA_UX_ACCOUNT_V18 = 'false';
    await expect(hub()).rejects.toThrow('notFound');
    await expect(businesses()).rejects.toThrow('notFound');
    delete process.env.CORRIDRA_UX_ACCOUNT_V18;
    // The page is named for its tab (owner, 6 Dec 2026): Taking part by default, with the two tab links under it.
    const html = render(await hub());
    expect(html).toContain('data-title="Taking part"');
    expect(html).toContain('aria-label="Delegations"');
    process.env.CORRIDRA_UX_TAKING_PART_V2 = 'false';
    expect(render(await hub())).toContain('data-title="Delegations"');
    delete process.env.CORRIDRA_UX_TAKING_PART_V2;
  });
  it('Taking part v2 off, the programme page does not exist and the hub draws its earlier tabs; unset, the page checks the person', async () => {
    const { default: programme } = await load(
      'app/account/delegation-hub/[registrationId]/page.tsx',
    );
    const { default: hub } = await load('app/account/delegation-hub/page.tsx');
    const params = Promise.resolve({ registrationId: '11111111-1111-4111-8111-111111111111' });
    process.env.CORRIDRA_UX_TAKING_PART_V2 = 'false';
    await expect(programme({ params })).rejects.toThrow('notFound');
    const html = render(await hub());
    expect(html).toContain('aria-label="Delegations"');
    expect(html).not.toContain('Join a Delegation');
    delete process.env.CORRIDRA_UX_TAKING_PART_V2;
  });
  it('Organising v2 off, the Organising tab keeps its earlier lead and button words; unset, it is the grouped list', async () => {
    const { default: hub } = await load('app/account/delegation-hub/page.tsx');
    const organising = () => Promise.resolve({ tab: 'organising' });
    // The page is named for its tab either way (owner, 6 Dec 2026); the switch decides the list, the lead and the button words.
    expect(render(await hub({ searchParams: organising() }))).toContain('data-title="Organising"');
    process.env.CORRIDRA_UX_ORGANISING_V2 = 'false';
    expect(render(await hub({ searchParams: organising() }))).toContain('data-title="Organising"');
    delete process.env.CORRIDRA_UX_ORGANISING_V2;
    const page = read('apps/web/app/account/delegation-hub/page.tsx');
    expect(page).toContain("takingPartV2 && uxSwitchOn('CORRIDRA_UX_ORGANISING_V2')");
    expect(page).toContain('organisingV2 ? organisingWords.newProgramme : words.organiseAction');
    expect(page).toContain("organisingV2 && tab === 'organising'");
    // Off, no organising props reach the list, so the earlier card list is drawn; the button still opens the workspace chooser.
    expect(page).toContain('organisingV2\n          ? {');
    expect(page).toContain('href="/account/delegations/organise"');
  });
  it('Organising v2 and Library at exactly "false" give back the earlier tab: no summary, bars, disclosure or Join removal, and only the one header Library link', () => {
    const page = read('apps/web/app/account/delegation-hub/page.tsx');
    // The Library link has one condition that starts at the Organising list switch and the Library switch.
    expect(page).toContain("uxSwitchOn('CORRIDRA_UX_LIBRARY');");
    expect(page).toContain("libraryOn && tab === 'organising' ? (");
    expect(page).not.toContain('libraryOn={libraryOn}');
    // Join leaves the Organising tab only while the Organising list is on; Taking part keeps it.
    expect(page).toContain("!(organisingV2 && tab === 'organising')");
    // The new list parts are drawn only from the props that are absent when the list is off.
    const list = read('apps/web/app/account/delegation-hub/delegation-list.tsx');
    expect(list).toContain(
      '{organising && tab === \'organising\' ? <p lang="en">{organisingWords.emptyHelp}</p> : null}',
    );
  });
  it('the organising room switch at exactly "false" gives back the earlier room: no purposes, no six steps, the old checklist, New Programme and the old back line', () => {
    const room = read('apps/web/app/account/delegations/programme-room.tsx');
    // Stages hang on roomV2 (the room switch with the account design); off, the five views, the old checklist and no purposes.
    expect(room).not.toContain('room-group-purpose');
    expect(room).toContain('<RoomStages');
    expect(room).not.toContain('SixSteps');
    // The checklist is drawn by the earlier room's glance and facts only; the organising room's stages hold no checklist.
    expect(room).toContain('checklist.length > 0 ? <Checklist rows={checklist} /> : null');
    expect(room).not.toContain('inRoomV2');
    // The earlier room keeps its view buttons and its Reload and Refresh buttons.
    expect(room).toContain('aria-label="Programme views"');
    expect(room).toContain('onRefresh={reading ? refresh : undefined}');
    expect(room).toContain('<Checklist rows={checklist} />');
    const list = read('apps/web/app/account/delegations/customer-programmes.tsx');
    expect(list).toContain(
      '{room2 && (\n                        <p className="programme-planning-note">',
    );
    expect(list).toContain('!(room2 && chosenProgramme && !creating)');
    expect(list).toContain('!(room2 && chosenProgramme)');
    const page = read('apps/web/app/account/delegations/[workspaceId]/page.tsx');
    expect(page).toContain("const organisingRoom = v18 && uxSwitchOn('CORRIDRA_UX_ROOM_V2');");
    expect(page).toContain("here={business ? `Organise · For ${business}` : 'Organise'}");
    expect(page).toContain("roomV2={v18 && uxSwitchOn('CORRIDRA_UX_ROOM_V2')}");
    // The way back to the Organising tab is the organising room's only; off, the hub link stays.
    expect(page).toContain('organisingRoom ? (');
  });
  it('the room switch at "false" keeps the three task lists and the earlier finances heading', () => {
    const dir = 'apps/web/app/account/delegations/';
    // The table, the owner portals and the agenda portals hang on the slots the room offers, which only the organising room gives.
    expect(read(dir + 'programme-room.tsx')).toContain('<RoomV2Provider');
    expect(read(dir + 'programme-room.tsx')).toContain(') : (\n    room\n  );');
    expect(read(dir + 'programme-coordination.tsx')).toContain("part === 'tasks' ? room?.tasks");
    expect(read(dir + 'programme-reminders.tsx')).toContain('<h5>Who does what</h5>');
    expect(read(dir + 'programme-projections.tsx')).toContain('Edit Schedule for {row.title}');
    expect(read(dir + 'programme-economics.tsx')).toContain("? 'Programme finances'");
    // Charge Participants is its own section in Plan the days; it draws where it is put, with no slot to find.
    expect(read(dir + 'programme-charge.tsx')).toContain('return charge;');
  });
  it('the phone New Programme button is drawn only on the Organising tab with the Organising list on', () => {
    const hub = read('apps/web/app/account/delegation-hub/page.tsx');
    expect(hub).toContain(
      "deleg18-organise${organisingV2 && tab === 'organising' ? ' deleg18-organise--phone' : ''}",
    );
    const css = read('apps/web/app/account/delegation-hub/delegation-hub.css');
    // Without the modifier (switch at "false", or Taking part) the button stays hidden on phones, as before.
    expect(css).toContain(
      'a.deleg18-organise.deleg18-organise.deleg18-organise:not(.deleg18-organise--phone) {\n    display: none;',
    );
    expect(css).not.toMatch(/\.deleg18-organise \{[^}]*display: none/);
  });
  it('Request assistance explains the three steps and says plainly that sending is not available yet', async () => {
    const { default: assist } = await load('app/account/delegations/assist/page.tsx');
    const html = render(assist());
    // The frame title is the canvas sentence (customer account v18 Request assistance, gap spec 11.1).
    expect(html).toContain('data-title="Ask Corridra to run a delegation."');
    for (const step of ['You describe it', 'The team proposes', 'You accept'])
      expect(html).toContain(step);
    expect(html).toContain('is not available yet');
    expect(html).not.toContain('<button');
    // The hub no longer carries the Request Assistance card: asking Corridra to run one is Start a Request.
    const { default: hub } = await load('app/account/delegation-hub/page.tsx');
    expect(render(await hub())).not.toContain('/account/delegations/assist');
  });
  it('the request page has the four views of the canvas: Overview, Results, Messages, Details', () => {
    const words = read('apps/web/lib/ux/account-v18-words.ts');
    expect(words).toContain(
      "tabs: { overview: 'Overview', results: 'Results', messages: 'Messages', details: 'Details' }",
    );
    expect(read('apps/web/lib/ux/room-tabs.ts')).toContain(
      "export const roomTabIds = ['overview', 'results', 'messages', 'details'] as const;",
    );
  });
  it('off, Request assistance does not exist; unset, it does', async () => {
    const { default: assist } = await load('app/account/delegations/assist/page.tsx');
    process.env.CORRIDRA_UX_ACCOUNT_V18 = 'false';
    expect(() => assist()).toThrow('notFound');
    delete process.env.CORRIDRA_UX_ACCOUNT_V18;
    expect(render(assist())).toContain('data-title="Ask Corridra to run a delegation."');
  });
  it('off, the company page does not exist: a 404 before any session or read; unset, it is drawn', async () => {
    const { default: detail } = await load('app/account/companies/[companyId]/page.tsx');
    const params = Promise.resolve({ companyId: 'a'.repeat(64) });
    process.env.CORRIDRA_UX_ACCOUNT_V18 = 'false';
    await expect(detail({ params })).rejects.toThrow('notFound');
    delete process.env.CORRIDRA_UX_ACCOUNT_V18;
    // Unset, the switch no longer stops it: the page answers (here the module is off, so with its unavailable words).
    expect(render(await detail({ params }))).toContain('Approved companies are unavailable.');
  });
  it('off, the request page has its earlier views, Compare Quotes and no Withdraw request', () => {
    const view = read('apps/web/app/account/rooms/[requestId]/room-view.tsx');
    // Exactly "false" draws the earlier Room: four lenses at most, Compare Quotes, and no Withdraw request anywhere in it.
    expect(view).toContain(
      'return props.accountV18 === false ? <EarlierRoom {...props} /> : <RoomV18View {...props} />;',
    );
    expect(view).toContain("compare: 'Compare Quotes'");
    const earlier = view.slice(view.indexOf('function EarlierRoom'));
    expect(earlier).not.toMatch(/RoomWithdraw|Withdraw|room18|files|'details'/);
    const page = read('apps/web/app/account/rooms/[requestId]/page.tsx');
    expect(page).toContain("const v18 = uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18');");
    expect(page).toContain('accountV18={v18}');
    // The earlier Room carries no v18 marker, so the v18 phone rules of the segmented control never reach it.
    expect(earlier).not.toContain('data-account');
    const css = read('apps/web/app/account/rooms/[requestId]/room-frame.css');
    expect(css).toContain(".room[data-room='request'][data-account='v18'] .room-lenses {");
    expect(css).not.toMatch(/\.room\[data-room='request'\] \.room-lenses \{\s*flex-wrap: wrap/);
    // The help page and the retired saved request page keep their earlier behaviour with the switch at "false".
    expect(read('apps/web/app/account/rooms/[requestId]/help/page.tsx')).toContain(
      "if (!uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18'))",
    );
  });
  it('off, Home and Participate keep their earlier words', () => {
    expect(read('apps/web/app/account/move/page.tsx')).toContain(
      "accountV18={uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')}",
    );
    // Join or continue (customer account v18, gap spec 10.1): the title, tab and helper are the earlier ones when off.
    const participate = read('apps/web/app/account/delegations/page.tsx');
    expect(participate).toContain("const v18 = uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18');");
    expect(participate).toContain(
      "title={v18 ? (takingPartV2 ? joinWords.title : joinTitle) : 'Delegation registrations'}",
    );
    expect(participate).toContain(': { helper: registrationsHelper() }');
  });
  it('off, New Request keeps its earlier address; unset, one workspace opens at once', () => {
    const rail = read('apps/web/components/ux/customer-rail.tsx');
    expect(rail).toContain(
      'href={v18 ? newRequestFor(active) : newRequestHref(active.length > 0)}',
    );
    expect(rail).toContain('readCustomerAccountV18');
  });
  it('off, the company list keeps its earlier words and columns', () => {
    const source = read('apps/web/app/account/companies/company-portfolio.tsx');
    expect(source).toContain("'Your submitted information. These companies come from your saved");
    // On v18 the table is a card of rows with the evidence label (canvas, 3 Dec 2026); off, the table is the earlier three
    // columns.
    expect(source).toContain('{shown.length > 0 && !v18 && (');
    expect(source).toContain('{shown.length > 0 && v18 && (');
    expect(source).not.toContain('filterDrawn');
    expect(read('apps/web/app/account/companies/page.tsx')).toContain(
      "v18={uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')}",
    );
  });
});

describe('sign-up window switch', () => {
  it('off, /signup is the earlier account page; unset, the window', async () => {
    const { SignupAccess } = await load('app/signup/signup-access.tsx');
    expect(render(createElement(SignupAccess))).toMatch(/class="operator-page aw[ "]/);
    process.env.CORRIDRA_UX_ACCESS_WINDOW_V11 = 'false';
    const before = render(createElement(SignupAccess));
    expect(before).toContain('data-shell="workspace"');
    expect(before).toContain('data-title="Create your account."');
    expect(before).toContain(
      '<section class="ux-account-access" aria-label="Customer account access">',
    );
    expect(before).not.toContain('operator-page aw');
  });
});

describe('work sign-in window switch', () => {
  it('off, /contributor/signin is the earlier workspace page; unset, the window', async () => {
    const { default: page } = await load('app/contributor/signin/page.tsx');
    const on = render(await page({ searchParams: Promise.resolve({}) }));
    expect(on).toMatch(/class="operator-page aw[ "]/);
    expect(on).toContain('Helper sign-in.');
    process.env.CORRIDRA_UX_WORK_SIGNIN_V12 = 'false';
    const before = render(await page({ searchParams: Promise.resolve({}) }));
    expect(before).toContain('data-title="Sign in to your assigned tasks."');
    expect(before).toContain('href="/operator/forgot-password?for=helper"');
    expect(before).not.toContain('operator-page aw');
  });
  it('off, /operator/signin and /access/team draw the earlier pages', () => {
    const operator = read('apps/web/app/operator/signin/page.tsx');
    expect(operator).toContain("if (uxSwitchOn('CORRIDRA_UX_WORK_SIGNIN_V12'))");
    expect(operator).toContain('title="Sign in to your workspace."');
    const team = read('apps/web/app/access/team/page.tsx');
    expect(team).toMatch(
      /if \(!uxSwitchOn\('CORRIDRA_UX_WORK_SIGNIN_V12'\)\)\s+return <TeamDoorBefore offerInterest=\{offerInterest\} \/>;/,
    );
    expect(team).toContain('<AccessPage id="team"');
  });
});

describe('request window switch', () => {
  it('is passed to the form by /plan and the private request page', () => {
    expect(read('apps/web/app/plan/page.tsx')).toContain(
      "windowDesign={uxSwitchOn('CORRIDRA_UX_PLAN_V10')}",
    );
    expect(read('apps/web/app/account/request/[workspaceId]/page.tsx')).toContain(
      "windowDesign={uxSwitchOn('CORRIDRA_UX_PLAN_V10')}",
    );
  });
  it('off, the form has no window panes and keeps the earlier side summary', () => {
    const intake = read('apps/web/app/plan/intake.tsx');
    expect(intake).toContain(
      "className={windowDesign ? 'guide-plan-body pv-window' : 'guide-plan-body'}",
    );
    expect(intake).toContain('{!windowDesign && !finished && (');
    expect(intake).toContain('className="ux-brief-summary"');
    expect(intake).toContain('<h2 id="pending-request-title">{say(\'form.pending.title\')}</h2>');
  });
  it('scopes every window rule, so the stylesheet changes nothing while off', () => {
    const css = read('apps/web/app/plan/plan-v10.css').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const match of css.matchAll(/([^{}]+)\{/g)) {
      const selector = match[1]!.trim();
      if (selector.startsWith('@') || /^(from|to|\d+%)$/.test(selector)) continue;
      for (const part of selector.split(','))
        expect(part, part).toMatch(/\.pv-|\[data-plan-v10\]|\.hv7/);
    }
  });
});

describe('start page switch', () => {
  it('unset, /start offers the three choices; off, it does not exist', async () => {
    const { default: page } = await load('app/start/page.tsx');
    const html = render(page());
    expect(html).toContain('How would you like to continue?');
    expect(html).toContain('href="/plan"');
    process.env.CORRIDRA_UX_START_V13 = 'false';
    expect(() => page()).toThrow('notFound');
  });
  it('off, the sign-in window sends No account yet to /plan', () => {
    expect(read('apps/web/components/account-access.tsx')).toContain(
      "href={uxSwitchOn('CORRIDRA_UX_START_V13') ? '/start' : '/plan'}",
    );
  });
});

describe('request page withdrawal', () => {
  it('offers Withdraw request only through the withdrawal command, with a reason of 10 to 500 characters', () => {
    const source = read('apps/web/app/account/rooms/[requestId]/room-withdraw.tsx');
    expect(source).toContain('/api/customer-request-withdrawals');
    expect(source).toContain("action: 'withdraw'");
    expect(source).toContain('open: value.open === true');
    expect(source).toContain('if (!withdrawal.open && !withdrawal.withdrawn) return null');
    expect(source).toContain('const minReason = 10;');
    expect(source).toContain('const maxReason = 500;');
    expect(read('apps/web/app/account/rooms/[requestId]/room-v18-view.tsx')).toContain(
      '<RoomWithdrawCard',
    );
  });
});

describe('calm type scale switch', () => {
  it('unset the page carries data-type-scale, "false" leaves it off and the :root sizes are the off state', () => {
    const layout = read('apps/web/app/layout.tsx');
    expect(layout).toContain(
      "const typeScale = uxSwitchOn('CORRIDRA_UX_TYPE_SCALE_V1') ? 'v1' : undefined;",
    );
    expect(layout).toContain('data-type-scale={typeScale}');
    const css = read('apps/web/app/globals.css');
    // Every calm value sits behind the attribute; the :root values are still today's.
    expect(css).toContain("html[data-type-scale='v1'] {");
    expect(css).toContain('--text-2xl: 1.5rem;');
    expect(css).toContain('--text-display: clamp(1.75rem, 0.9rem + 3.2vw, 3.5rem);');
    expect(css).toContain('--guided-body: 1.125rem;');
    expect(css).toContain('--text-base: 1rem;');
    // The calm block leaves --text-display alone and sets the 15 px public base and the Home headline token.
    const calm = css.slice(css.indexOf("html[data-type-scale='v1'] {"));
    const block = calm.slice(0, calm.indexOf('}'));
    expect(block).not.toContain('--text-display');
    expect(block).toContain('--text-base: 0.9375rem;');
    expect(block).toContain('--text-hero: clamp(2.5rem, 1.6rem + 3vw, 4rem);');
    // Form controls stay 16 px under the scale (no focus zoom on phones): the token is reset on the control itself, outside the block.
    expect(css).toContain(
      "html[data-type-scale='v1'] :is(input, select, textarea) {\n  --text-base: 1rem;\n}",
    );
    expect(block).not.toMatch(/\b(input|select|textarea)\b/);
    // The off state: --text-hero is never a :root value, so the hero keeps its --text-display size.
    expect(css.slice(0, css.indexOf("html[data-type-scale='v1'] {"))).not.toMatch(
      /^\s*--text-hero:/m,
    );
    expect(read('apps/web/components/home-v7.css')).toContain(
      "[data-type-scale='v1'] .hv7-hero h1 {\n  font-size: var(--text-hero);",
    );
    // The live (translated) customer shell adds the account class the calm account rules are scoped to.
    const shell = read('apps/web/components/customer-shell.tsx');
    expect(shell).toContain("className={v18 ? 'ux-account-v18' : undefined}");
  });
});
