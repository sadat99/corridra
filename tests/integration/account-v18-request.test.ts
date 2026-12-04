import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectNoForbidden, findForbidden } from './support/forbidden-words';
import { pickDestination } from '../../apps/web/lib/ux/acting-for-choice';

// Customer account v18 New Request (gap spec 6.1 to 6.5; canvas artboard 4; owner, 29 Nov 2026): the signed-in request
// page keeps its question as the one h1 and its progress words, and gains the "Sending for" card (the person, the
// business of the address, "Change" opening Acting for). No Personal, no Reuse, no Add files (they need server
// records), and "No account needed to begin" is never said on a signed-in page. With CORRIDRA_UX_ACCOUNT_V18 at "false"
// the page is exactly as before.
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  type: unknown,
  props?: unknown,
  ...children: unknown[]
) => unknown;
const renderToStaticMarkup = web('react-dom/server').renderToStaticMarkup as (
  element: unknown,
) => string;
const render = (element: unknown) => renderToStaticMarkup(element);
const source = (path: string) => readFileSync(resolve('apps/web', path), 'utf8');

const business = '11111111-1111-4111-8111-111111111111';
let user: Record<string, unknown> = {};
let synthetic = true;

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
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  usePathname: () => '/',
}));
vi.mock('../../packages/config/src/index.ts', () => ({
  readNeonAuthConfig: () => ({ NEON_AUTH_BASE_URL: 'https://auth.example' }),
}));
vi.mock('../../apps/web/lib/neon-auth', () => ({
  neonAuth: () => ({
    getSession: async () => ({ data: { user: { id: 'user-1', emailVerified: true, ...user } } }),
  }),
}));
vi.mock('../../apps/web/lib/foundations', () => ({
  foundations: () => ({
    ready: Promise.resolve(),
    customerRequests: { list: async () => ({ requests: [] }) },
    customerWorkspaces: {
      list: async () => [
        { id: business, name: 'Atelier Rahman', role: 'owner', synthetic, archived: false },
      ],
    },
  }),
}));
vi.mock('server-only', () => ({}));
vi.mock('../../apps/web/components/workspace-shell', () => ({
  WorkspaceShell: ({ children }: { children: unknown }) => createElement('main', null, children),
}));
vi.mock('../../apps/web/components/customer-shell', () => ({
  CustomerShell: ({ title, children }: { title: string; children: unknown }) =>
    createElement('main', { 'data-title': title }, children as never),
}));
vi.mock('../../apps/web/app/account/request/private-request-intake', () => ({
  PrivateRequestIntake: ({ workspaceId }: { workspaceId: string }) =>
    createElement('form', { 'data-intake': workspaceId }),
}));

const names = [
  'DATA_ENVIRONMENT',
  'CORRIDRA_CUSTOMER_REQUESTS_ENABLED',
  'CORRIDRA_CUSTOMER_WORKSPACES_ENABLED',
  'CORRIDRA_UX_ACCOUNT_V18',
  'CORRIDRA_REAL_USE_ENABLED',
  'VERCEL_ENV',
] as const;
const saved = Object.fromEntries(names.map((name) => [name, process.env[name]]));
beforeEach(() => {
  process.env.DATA_ENVIRONMENT = 'synthetic';
  process.env.CORRIDRA_CUSTOMER_REQUESTS_ENABLED = 'true';
  process.env.CORRIDRA_CUSTOMER_WORKSPACES_ENABLED = 'true';
  delete process.env.CORRIDRA_UX_ACCOUNT_V18;
  delete process.env.VERCEL_ENV;
  delete process.env.CORRIDRA_REAL_USE_ENABLED;
  user = { name: 'Amira Test', email: 'amira@example.invalid' };
  synthetic = true;
});
afterEach(() => {
  for (const name of names)
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
});
const open = async (workspaceId = business) => {
  const { default: page } = await import('../../apps/web/app/account/request/[workspaceId]/page');
  return render(await page({ params: Promise.resolve({ workspaceId }) }));
};

// Words are checked on what is read, with generated ids taken out first (the business id sits in `data-intake` and in links).
// `<h1` and the class and element names stay plain markup checks: no id can spell them.
const seen = { html: true };

describe('the forbidden-word checks of this file', () => {
  it('catches a leaked word (mutant) and ignores a generated id', () => {
    const leak = '<section><p>Sending for Atelier</p><p>Personal</p></section>';
    expect(findForbidden(leak, ['Sending for', 'Personal'], seen)).toHaveLength(2);
    const promise = '<p>Shown again before you send. You can correct it.</p>';
    expect(
      findForbidden(promise, ['Shown again before you send', 'You can correct it'], seen),
    ).toHaveLength(2);
    const id =
      '<form data-intake="5fee39aa-1c2d-4e0b-9a42-0c6f1d8e2b37"><a href="/account/request/5fee39aa-1c2d-4e0b-9a42-0c6f1d8e2b37">Go</a></form>';
    expect(findForbidden(id, ['Sending for', 'Personal', 'fee'], seen)).toEqual([]);
  });
});

describe('the "Sending for" card', () => {
  it('on, says who and for which business, with Change, above the form', async () => {
    const html = await open();
    expect(html).toContain('Sending for');
    expect(html).toContain('You are <strong dir="auto">Amira Test</strong> · signed in');
    expect(html).toContain('On behalf of <strong dir="auto">Atelier Rahman</strong>');
    // The card never promises a second look that the page does not draw (the intake shows the business once above the form).
    expectNoForbidden(html, ['Shown again before you send', 'You can correct it'], seen);
    expect(html).toMatch(/<a class="text-link" href="\/account\/businesses">Change<\/a>/);
    expect(html.indexOf('Sending for')).toBeLessThan(html.indexOf('data-intake'));
    // The question stays the one page title; the card brings no second one, no Personal, Reuse or Add files.
    expect(html).toContain('data-title="What do you want to achieve?"');
    expect(html).toContain('data-intake="' + business + '"');
    expect(html).not.toMatch(/<h1/);
    expectNoForbidden(html, ['Personal', 'Reuse', 'Add files', 'No account needed'], seen);
    expect(html).not.toMatch(/ — | – /);
  });

  it('falls back to the sign-in address when the account has no display name, and to nothing when it has neither', async () => {
    user = { name: '   ', email: 'amira@example.invalid' };
    expect(await open()).toContain('<strong dir="auto">amira@example.invalid</strong> · signed in');
    user = { name: '', email: '' };
    const html = await open();
    expectNoForbidden(html, ['You are'], seen);
    expect(html).toContain('On behalf of');
  });

  it('marks a made-up example business "(madeup)" in a live account, and leaves a real business and a sample account alone', async () => {
    // A live account (real data) with a made-up example business: the card says so.
    process.env.DATA_ENVIRONMENT = 'real';
    process.env.CORRIDRA_REAL_USE_ENABLED = 'true';
    expect(await open()).toContain(
      'On behalf of <strong dir="auto">Atelier Rahman (madeup)</strong>',
    );
    // A real business is never marked.
    synthetic = false;
    const real = await open();
    expect(real).toContain('On behalf of <strong dir="auto">Atelier Rahman</strong>');
    expectNoForbidden(real, ['(madeup)'], seen);
    // A sample account keeps the plain name: everything in it is a sample already.
    synthetic = true;
    process.env.DATA_ENVIRONMENT = 'synthetic';
    delete process.env.CORRIDRA_REAL_USE_ENABLED;
    expectNoForbidden(await open(), ['(madeup)'], seen);
    // With the switch at "false" the page is as before, with no mark.
    process.env.DATA_ENVIRONMENT = 'real';
    process.env.CORRIDRA_REAL_USE_ENABLED = 'true';
    process.env.CORRIDRA_UX_ACCOUNT_V18 = 'false';
    expectNoForbidden(await open(), ['(madeup)'], seen);
  });

  it('the mark is added once, where the header list is produced, and never twice', async () => {
    const { markedBusinessName } = await import('../../apps/web/lib/business-name-mark');
    process.env.DATA_ENVIRONMENT = 'real';
    process.env.CORRIDRA_REAL_USE_ENABLED = 'true';
    expect(markedBusinessName('Atelier', true)).toBe('Atelier (madeup)');
    expect(markedBusinessName('Atelier (madeup)', true)).toBe('Atelier (madeup)');
    expect(markedBusinessName('Atelier', false)).toBe('Atelier');
    expect(markedBusinessName('Atelier', undefined)).toBe('Atelier');
    // The header list carries the same mark, so the header, the card and the form name the business alike.
    const { actingForWorkspaces } = await import('../../apps/web/lib/acting-for-workspaces');
    synthetic = true;
    expect((await actingForWorkspaces()).map((w) => w.name)).toEqual(['Atelier Rahman (madeup)']);
    synthetic = false;
    expect((await actingForWorkspaces()).map((w) => w.name)).toEqual(['Atelier Rahman']);
  });

  it('Change opens the one Acting for menu of the header and draws no second menu', () => {
    const card = source('app/account/request/[workspaceId]/sending-for.tsx');
    expect(card).toContain('document.getElementById(actingForId)');
    expect(card).toContain('menu.open = true;');
    expect(card).toContain('event.preventDefault();');
    expect(card).not.toMatch(/ActingForMenu|acting-for-panel/);
    const menu = source('components/ux/acting-for-menu.tsx');
    expect(menu).toContain("export const actingForId = 'acting-for';");
    expect(menu).toMatch(/<details\s+id=\{actingForId\}\s+className="acting-for"/);
  });

  it('a pick in Acting for opens the request page of the chosen business, so the card, the header and the form agree', () => {
    const leave = '/account?view=work#customer-workspaces';
    const other = '22222222-2222-4222-8222-222222222222';
    const onRequest = { pathname: '/account/request/' + business, search: '', leave };
    expect(pickDestination({ ...onRequest, id: other })).toBe('/account/request/' + other);
    // All Businesses has no request page: it goes where the business is chosen for a new request.
    expect(pickDestination({ ...onRequest, id: null })).toBe(leave);
    // Mutant: a pick that only reads the page again (null) would leave the card on the old business.
    expect(pickDestination({ ...onRequest, id: other })).not.toBeNull();
    const menu = source('components/ux/acting-for-menu.tsx');
    expect(menu).toContain('pickDestination({');
    expect(menu).toContain('router.replace(to, { scroll: false });');
  });

  it('keeps the question and the progress words (the form is not changed)', () => {
    const page = source('app/account/request/[workspaceId]/page.tsx');
    expect(page).toContain('title="What do you want to achieve?"');
    const form = source('app/account/request/private-request-intake.tsx');
    expect(form).toContain('<Intake');
    expect(source('app/plan/plan-progress.tsx')).toContain('plan-progress-line');
  });
});

describe('the unavailable branches', () => {
  const stranger = '33333333-3333-4333-8333-333333333333';

  it('on, a closed gate and an unconfirmed business are drawn in the customer frame with the same words', async () => {
    process.env.CORRIDRA_CUSTOMER_REQUESTS_ENABLED = 'false';
    const closed = await open();
    expect(closed).toContain('data-title="Private sample request"');
    expect(closed).toContain('Private sample requests are unavailable.');
    expect(closed).toContain('<a class="text-link" href="/account">Return to your account</a>');
    process.env.CORRIDRA_CUSTOMER_REQUESTS_ENABLED = 'true';
    const unconfirmed = await open(stranger);
    expect(unconfirmed).toContain('data-title="Private sample request"');
    expect(unconfirmed).toContain(
      'Private request access for this workspace could not be confirmed.',
    );
    expect(unconfirmed).not.toContain('data-intake');
  });

  it('off, the same branches keep the older workspace frame (no customer frame title)', async () => {
    process.env.CORRIDRA_UX_ACCOUNT_V18 = 'false';
    process.env.CORRIDRA_CUSTOMER_REQUESTS_ENABLED = 'false';
    const closed = await open();
    expect(closed).not.toContain('data-title');
    expect(closed).toContain('Private sample requests are unavailable.');
    process.env.CORRIDRA_CUSTOMER_REQUESTS_ENABLED = 'true';
    expect(await open(stranger)).not.toContain('data-title');
  });

  it('the page source draws the customer frame only behind the v18 switch', () => {
    const page = source('app/account/request/[workspaceId]/page.tsx');
    expect(page).toMatch(
      /if \(uxSwitchOn\('CORRIDRA_UX_ACCOUNT_V18'\)\)\s+return \(\s+<CustomerShell tab="work" eyebrow="REQUESTS" title=\{title\}>/,
    );
    expect(page).toContain('<WorkspaceShell eyebrow="YOUR ACCOUNT" title={title} compact>');
  });
});

describe('with CORRIDRA_UX_ACCOUNT_V18 at "false"', () => {
  it('the page is exactly as before: no card, no new words', async () => {
    process.env.CORRIDRA_UX_ACCOUNT_V18 = 'false';
    const html = await open();
    expectNoForbidden(html, ['Sending for', 'signed in', 'On behalf of', 'Change'], seen);
    expect(html).toContain('data-intake="' + business + '"');
    // The one switch read gates both the card and the wizard, so "false" draws the earlier card-less five-step form.
    const page = source('app/account/request/[workspaceId]/page.tsx');
    expect(page).toContain("const v18 = uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18');");
    expect(page).toContain('{v18 && <SendingFor');
    expect(page).toContain('{v18 && realMode ? (');
  });
});
