import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { expectNoForbidden, findForbidden } from './support/forbidden-words';

// Customer account v18 My businesses (canvas, owner, 3 Dec 2026, "exactly that"): the way back to More, the title and lead,
// one row per business (logo letter, name, how many requests are active, Default on the one acted for, Manage), the word
// "business" for "workspace", and the Team card: Invite a colleague with the Coming soon capsule and no button (the owner's
// invitation code stays in Manage, Manage Team). The role capsule, the profile line and the Business profile card are not
// drawn; the company profile is in each row's Manage menu. With the v18 prop left out (every page except My businesses) the
// list is the table it was.

const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  type: unknown,
  props?: unknown,
  ...children: unknown[]
) => unknown;
const render = web('react-dom/server').renderToStaticMarkup as (element: unknown) => string;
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
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/',
}));
vi.mock('../../apps/web/lib/foundations', () => ({ foundations: () => null }));
const load = async (path: string) => await import(/* @vite-ignore */ `../../apps/web/${path}`);
const source = (path: string) => readFileSync(resolve('apps/web', path), 'utf8');

const id = '22222222-2222-4222-8222-222222222222';

// Words checked on what is read, with generated ids (a business id such as "5fee39aa-...") taken out first. Class names,
// tags and attributes that no id can spell (`<table`, `detail-card`, `biz18`) stay plain markup checks.
const createCode = 'Create Invitation Code';

describe('the forbidden-word checks of this file', () => {
  it('catches a leaked word (mutant) and ignores a generated id', () => {
    const leak = '<p>Invite for 7 days</p><button>Create Invitation Code</button>';
    expect(findForbidden(leak, ['7 days'], { html: true })).not.toEqual([]);
    expect(findForbidden(leak, [createCode], { html: true })).not.toEqual([]);
    const id = '<a href="/account/profile/5fee39aa-1c2d-4e0b-9a42-0c6f1d8e2b37">Edit</a>';
    expect(findForbidden(id, [createCode, 'fee'], { html: true })).toEqual([]);
  });
});

const wl = (counts: Record<string, unknown>) => ({
  items: Object.entries(counts).flatMap(([workspaceId, states]) =>
    (states as { kind: string; status: string }[]).map((state, index) => ({
      key: `${state.kind}:${workspaceId}:${index}`,
      kind: state.kind,
      id: String(index),
      workspaceId,
      family: 'SOURCE',
      title: 'x',
      status: state.status,
      at: '2026-12-01T00:00:00Z',
      atKind: 'created',
      href: '/x',
    })),
  ),
  unreadable: [] as string[],
  partial: false,
  skippedWorkspaces: 0,
  workspaces: [],
});

describe('what each row says about requests', () => {
  it('counts open requests, treats cancelled and closed as over, and counts a saved request as a request that is not active', async () => {
    const { countRequests, requestLine, countFor } = await load('lib/ux/business-requests.ts');
    const counts = countRequests(
      wl({
        a: [
          { kind: 'request', status: 'SUBMITTED' },
          { kind: 'request', status: 'IN_PROGRESS' },
          { kind: 'request', status: 'CLOSED' },
          { kind: 'draft', status: '' },
        ],
        b: [{ kind: 'request', status: 'CANCELLED' }],
        c: [{ kind: 'draft', status: '' }],
      }),
    );
    expect(counts.a).toEqual({ active: 2, total: 4 });
    expect(requestLine(countFor(counts, 'a'))).toBe('2 active requests');
    expect(requestLine({ active: 1, total: 1 })).toBe('1 active request');
    expect(requestLine(countFor(counts, 'b'))).toBe('No active requests');
    expect(requestLine(countFor(counts, 'c'))).toBe('No active requests');
    // A business with nothing at all has no request in the list.
    expect(requestLine(countFor(counts, 'd'))).toBe('No requests yet');
  });

  it('claims nothing when the list may be incomplete: no count and no "No requests yet"', async () => {
    const { countRequests, requestLine, countFor } = await load('lib/ux/business-requests.ts');
    for (const over of [
      { unreadable: ['requests'] },
      { partial: true },
      { skippedWorkspaces: 1 },
    ]) {
      const counts = countRequests({
        ...wl({ a: [{ kind: 'request', status: 'SUBMITTED' }] }),
        ...over,
      });
      expect(counts).toBeNull();
      expect(requestLine(countFor(counts, 'a'))).toBeNull();
    }
    expect(requestLine(null)).toBeNull();
  });
});

describe('the business rows', () => {
  const row = (over: Record<string, unknown> = {}) => ({
    id,
    name: 'Acme Textiles',
    archived: false,
    requests: { active: 2, total: 3 },
    isDefault: true,
    link: null,
    menu: createElement(
      'button',
      { type: 'button', 'aria-label': 'Manage Acme Textiles' },
      'Manage',
    ),
    ...over,
  });

  it('draws the logo letter, the name, the request line, Default and Manage as rows, not a table', async () => {
    const { BusinessRows } = await load('app/account/businesses/business-list-v18.tsx');
    const html = render(
      createElement(BusinessRows, {
        rows: [
          row(),
          row({
            id: 'b',
            name: 'nila Home Goods',
            isDefault: false,
            requests: { active: 0, total: 0 },
          }),
        ],
      }),
    );
    expect(html).not.toContain('<table');
    expect(html).toContain('aria-label="Your businesses"');
    expect(html).toContain('<span class="biz18-logo" aria-hidden="true">A</span>');
    expect(html).toContain('<span class="biz18-logo" aria-hidden="true">N</span>');
    expect(html).toContain('Acme Textiles');
    expect(html).toContain('2 active requests');
    expect(html).toContain('No requests yet');
    expect(html).toContain('aria-label="Manage Acme Textiles"');
    // Default is on one row only, as a capsule with its word.
    expect(html.match(/<i[^>]*><\/i>Default/g)).toHaveLength(1);
    // The role capsule and the profile line are gone, and no people count is ever drawn.
    expectNoForbidden(html, ['Owner', 'Admin', 'Member', 'profile:', /\d+ people/], { html: true });
  });

  it('says nothing about requests when they were not read, and marks an archived business', async () => {
    const { BusinessRows } = await load('app/account/businesses/business-list-v18.tsx');
    const html = render(
      createElement(BusinessRows, {
        rows: [row({ archived: true, requests: null, isDefault: false })],
      }),
    );
    expect(html).toContain('>Archived<');
    expectNoForbidden(
      html,
      ['active request', 'No requests yet', 'No active requests', 'Default'],
      {
        html: true,
      },
    );
  });

  it('takes the logo letter from the first letter or digit of the name, and none from a name with neither', async () => {
    const { logoLetter } = await load('app/account/businesses/business-list-v18.tsx');
    expect(logoLetter('  acme')).toBe('A');
    expect(logoLetter('(madeup) Zed')).toBe('M');
    expect(logoLetter('7 Seas')).toBe('7');
    expect(logoLetter('Éclair')).toBe('É');
    expect(logoLetter('***')).toBe('');
  });
});

describe('the Team card', () => {
  it('says Invite a colleague is coming, with the Coming soon capsule and no button or link', async () => {
    const { TeamCard } = await load('app/account/businesses/business-list-v18.tsx');
    const html = render(
      createElement(TeamCard, {
        note: createElement('span', null, 'The owner issues a code from Manage Team.'),
        label: createElement('span', null, 'Invite by email'),
      }),
    );
    expect(html).toContain('>Team</h2>');
    expect(html).toContain('Invite a colleague');
    expect(html).toContain('Shown here only when it works.');
    expect(html).toContain('The owner issues a code from Manage Team.');
    expect(html).toMatch(
      /data-tone="unknown"[^>]*><i[^>]*><\/i><span class="sr-only"><span>Invite by email<\/span>: <\/span>Coming soon/,
    );
    expectNoForbidden(html, [createCode, /<(button|a|input)\b/], { html: true });
  });

  it('is drawn by the list only when the person has a business, and the invitation code stays in Manage Team', () => {
    const component = source('app/account/customer-workspaces.tsx');
    expect(component).toContain(
      '{v18 && rows.length > 0 && <TeamCard note={teamNote} label={teamLabel} />}',
    );
    expect(component).toContain('Manage Team');
    expect(component).not.toContain('InviteCard');
    expect(component).not.toContain('ProfileCard');
    expect(source('app/account/businesses/business-list-v18.tsx')).not.toContain(createCode);
  });
});

describe('the list on and off', () => {
  const props = { subject: 's', issuer: 'https://x.test/auth' };

  it('with the v18 prop it is the Your businesses list; the noun is business', async () => {
    const { CustomerWorkspaces } = await load('app/account/customer-workspaces.tsx');
    const html = render(createElement(CustomerWorkspaces, { ...props, framed: true, v18: true }));
    expect(html).toMatch(/<h2[^>]*class="sr-only"[^>]*>Your businesses<\/h2>/);
    expect(html).toContain('aria-label="Businesses"');
    expect(html).toContain('Loading your businesses…');
    expect(html).toContain('biz18');
    expect(html).not.toContain('detail-card');
    expectNoForbidden(html, ['A workspace is where you prepare'], { html: true });
  });

  it('without it the list is as it was: the Workspaces card, its intro and its words', async () => {
    const { CustomerWorkspaces } = await load('app/account/customer-workspaces.tsx');
    const html = render(createElement(CustomerWorkspaces, { ...props, framed: true }));
    expect(html).toMatch(/<h2[^>]*class="sr-only"[^>]*>Workspaces<\/h2>/);
    expect(html).toContain('class="detail-card ux-account-missions"');
    expect(html).toContain('aria-label="Workspaces"');
    expect(html).toContain('A workspace is where you prepare and send requests.');
    expect(html).toContain('Loading your workspaces…');
    expect(html).not.toContain('biz18');
    expectNoForbidden(html, ['Your businesses'], { html: true });
  });

  it('only the My Businesses page asks for the v18 list; the account page keeps the table', () => {
    expect(source('app/account/businesses/page.tsx')).toMatch(/\n\s+v18\n/);
    expect(source('app/account/page.tsx')).not.toMatch(/<CustomerWorkspaces[^>]*\bv18\b/s);
    const component = source('app/account/customer-workspaces.tsx');
    expect(component).toContain('v18 = false,');
    expect(component).toContain('<table className="ux-ws-table">');
  });

  it('the page has the canvas crumb, title, lead and Team card, keeps the catalogue rows, and does not exist with the switch at "false"', () => {
    const words = source('lib/ux/account-v18-words.ts');
    for (const line of [
      "title: 'My businesses',",
      "crumb: 'More',",
      "lead: 'The businesses you act for. Pick one in the top bar to work as that business.',",
      "add: 'Add a Business',",
      "inviteTitle: 'Invite a colleague',",
      "inviteLine: 'Shown here only when it works.',",
      "loadError: 'We could not load your businesses. Try again.',",
      "emptyTitle: 'No businesses yet',",
    ])
      expect(words, line).toContain(line);
    const page = source('app/account/businesses/page.tsx');
    expect(page).toContain('title={words.title}');
    expect(page).toContain('<BackContext href="/account?view=more" label={words.crumb} />');
    expect(page).toContain('helper: words.lead');
    // The catalogue words stay in use: the Coming soon rows, and the by-email note the Team card carries.
    expect(page).toContain("biz.invite'");
    expect(page).toContain("biz.invite.note'");
    expect(page).toContain("biz.owned'");
    expect(page).toContain("if (!uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')) notFound();");
    expect(page).not.toContain('biz18-intro');
  });

  it('writes no em or en dash in the new files', () => {
    for (const path of [
      'app/account/businesses/business-list-v18.tsx',
      'app/account/businesses/businesses-v18.css',
      'lib/ux/business-requests.ts',
    ])
      expect(source(path), path).not.toMatch(/[–—]/);
  });
});

describe('My businesses draws each business once', () => {
  it('has no second Requests block repeating the businesses, Start a Request and Open My Work below the cards', () => {
    // Owner, 8 Dec 2026: the lower "Requests" section repeated every business card and the My Work link. The business card is the
    // one place; New Request starts a request and My Work lists them.
    const page = source('app/account/businesses/page.tsx');
    expect(page).not.toContain('<BusinessRequests');
    expect(page).not.toContain("from './business-requests'");
  });
});
