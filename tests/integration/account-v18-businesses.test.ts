import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { expectNoForbidden, findForbidden } from './support/forbidden-words';

// Customer account v18 My Businesses (gap spec 12; canvas artboard 9; owner, 29 Nov 2026): the canvas title and helper,
// the shipped "What is a business here?" text, one row per business with its profile line, a role capsule and Manage,
// the word "business" for "workspace", the Invite a colleague card (Create Invitation Code is the existing command, no
// invented lifetime) and the Business profile card (the profile's real trust label only). The team table, the people
// count and "Who owns the work" are not drawn: the server lets only the owner read a team, and ownership transfer does not
// exist. With the v18 prop left out (every page except My Businesses) the list is the table it was.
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

describe('the profile line of a business', () => {
  it('is the Self-declared label for a profile a member wrote, one of the five fixed labels', async () => {
    const { businessProfileLine, businessProfileWords } = await load('lib/ux/business-profile.ts');
    const view = { workspaceId: id, provenance: 'SELF_REPORTED', verified: false, profile: {} };
    const line = businessProfileLine(view, id);
    expect(line).toEqual({ kind: 'label', label: 'Self-declared' });
    expect(businessProfileWords(line)).toBe('profile: Self-declared');
  });

  it('says there is no profile yet when none was written, and never invents a label', async () => {
    const { businessProfileLine, businessProfileWords } = await load('lib/ux/business-profile.ts');
    const line = businessProfileLine(
      { workspaceId: id, provenance: 'SELF_REPORTED', verified: false, profile: null },
      id,
    );
    expect(line).toEqual({ kind: 'none' });
    expect(businessProfileWords(line)).toBe('no profile yet');
  });

  it('reads nothing from an answer for another business, a verified claim or a malformed one', async () => {
    const { businessProfileLine } = await load('lib/ux/business-profile.ts');
    const good = { workspaceId: id, provenance: 'SELF_REPORTED', verified: false, profile: {} };
    expect(businessProfileLine({ ...good, workspaceId: 'other' }, id)).toBeNull();
    expect(businessProfileLine({ ...good, verified: true }, id)).toBeNull();
    expect(businessProfileLine({ ...good, provenance: 'DERIVED' }, id)).toBeNull();
    expect(businessProfileLine(null, id)).toBeNull();
    expect(businessProfileLine('x', id)).toBeNull();
  });
});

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

describe('the business rows', () => {
  const row = (over: Record<string, unknown> = {}) => ({
    id,
    name: 'Acme Textiles',
    role: 'owner',
    archived: false,
    profile: { kind: 'label', label: 'Self-declared' },
    link: null,
    menu: createElement(
      'button',
      { type: 'button', 'aria-label': 'Manage Acme Textiles' },
      'Manage',
    ),
    ...over,
  });

  it('draws the name, the profile line, the role capsule and Manage as rows, not a table', async () => {
    const { BusinessRows } = await load('app/account/businesses/business-list-v18.tsx');
    const html = render(
      createElement(BusinessRows, {
        rows: [row(), row({ id: 'b', name: 'Dhaka Sourcing Club', role: 'admin', profile: null })],
      }),
    );
    expect(html).not.toContain('<table');
    expect(html).toContain('Acme Textiles');
    expect(html).toContain('profile: Self-declared');
    expect(html).toContain('aria-label="Manage Acme Textiles"');
    expect(html).toMatch(/data-tone="positive"[^>]*><i[^>]*><\/i>Owner/);
    expect(html).toMatch(/data-tone="info"[^>]*><i[^>]*><\/i>Admin/);
    // A profile that could not be read has no second line, and no people count is ever drawn.
    expect(html.match(/profile: /g)).toHaveLength(1);
    expectNoForbidden(html, [/\d+ people/], { html: true });
  });

  it('marks an archived business and a member as a quiet capsule', async () => {
    const { BusinessRows } = await load('app/account/businesses/business-list-v18.tsx');
    const html = render(
      createElement(BusinessRows, { rows: [row({ archived: true, role: 'member' })] }),
    );
    expect(html).toContain('>Archived<');
    expect(html).toMatch(/data-tone="unknown"[^>]*><i[^>]*><\/i>Member/);
  });
});

describe('the Invite a colleague card', () => {
  const card = async (props: Record<string, unknown>) => {
    const { InviteCard } = await load('app/account/businesses/business-list-v18.tsx');
    return render(
      createElement(InviteCard, {
        byEmail: createElement('p', null, 'Invite by email Coming soon'),
        target: null,
        ownsMany: false,
        ownsNone: false,
        onCreate: () => {},
        ...props,
      }),
    );
  };

  it('keeps the honest by-email row and offers Create Invitation Code for the business it is about', async () => {
    const html = await card({ target: { id, name: 'Acme Textiles' } });
    expect(html).toContain('Invite a colleague');
    expect(html).toContain('Invite by email Coming soon');
    expect(html).toContain('>Create Invitation Code<');
    expect(html).toContain('Create a code for Acme Textiles');
    // The server's real lifetime is not stated here, so none is claimed.
    expectNoForbidden(html, ['7 days', 'used once', 'Reissue'], { html: true });
  });

  it('draws no button for a person who owns nothing, or owns several with none chosen', async () => {
    const none = await card({ ownsNone: true });
    expectNoForbidden(none, [createCode], { html: true });
    expect(none).toContain('Only the owner of a business can create an invitation code.');
    const many = await card({ ownsMany: true });
    expectNoForbidden(many, [createCode], { html: true });
    expect(many).toContain('Choose the business you act for');
  });
});

describe('the Business profile card', () => {
  const card = async (props: Record<string, unknown>) => {
    const { ProfileCard } = await load('app/account/businesses/business-list-v18.tsx');
    return render(
      createElement(ProfileCard, {
        name: 'Acme Textiles',
        profile: { kind: 'label', label: 'Self-declared' },
        href: `/account/profile/${id}`,
        canEdit: true,
        ...props,
      }),
    );
  };

  it('shows the real trust label and links the existing profile page', async () => {
    const html = await card({});
    expect(html).toContain('Business profile');
    expect(html).toContain('Self-declared');
    expectNoForbidden(html, ['Evidence supported', 'Independently reviewed'], { html: true });
    expect(html).toContain(`href="/account/profile/${id}"`);
    expect(html).toContain('>Edit Company Profile<');
  });

  it('says View for a member, and says so plainly when no profile was written or the read failed', async () => {
    expect(await card({ canEdit: false })).toContain('>View Company Profile<');
    expect(await card({ profile: { kind: 'none' } })).toContain('No profile has been written yet.');
    expect(await card({ profile: null })).toContain('could not be read just now');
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

  it('the page has the canvas title, the shipped card text and the existing Coming soon row', async () => {
    const copy = await load('app/account/frame-copy.ts');
    expect(copy.businessesTitle).toBe('My businesses.');
    expect(copy.businessesHelper).toBe(
      'Acting for a company is a choice at the top of every page.',
    );
    expect(copy.businessIntroTitle).toBe('What is a business here?');
    expect(copy.businessIntro).toBe(
      'A business is a company you act for. It holds the team, the company profile, the requests sent for it, its invoices and its delegations. You can belong to several. What you can do depends on your role: owner, admin or member.',
    );
    const page = source('app/account/businesses/page.tsx');
    expect(page).toContain("biz.invite'");
    expect(page).toContain("biz.owned'");
    expect(page).toContain("if (!uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')) notFound();");
  });

  it('writes no em or en dash in the new files', () => {
    for (const path of [
      'app/account/businesses/business-list-v18.tsx',
      'app/account/businesses/business-profiles.ts',
      'app/account/businesses/businesses-v18.css',
      'lib/ux/business-profile.ts',
    ])
      expect(source(path), path).not.toMatch(/[–—]/);
  });
});
