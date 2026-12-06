import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  libraryEntryHref,
  libraryHref,
  libraryViewForOldHash,
  libraryViewForOldTab,
  parseLibraryView,
} from '../../apps/web/app/account/delegation-hub/library/library-views';
import { moreGroups } from '../../apps/web/lib/ux/more-cards';

// The Library (owner, 6 Dec 2026): templates, fee schedules, series and exports on one page under Delegations, Organising.
// The page checks the person, offers the four views and the person's workspaces, and lets the panels check each role.
// Every old workspace-page tab address lands on the matching view; with the switch set to "false" nothing moves.
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  type: unknown,
  props?: unknown,
  ...children: unknown[]
) => unknown;
const render = web('react-dom/server').renderToStaticMarkup as (element: unknown) => string;

const store = vi.hoisted(() => ({
  session: undefined as unknown,
  workspaces: [] as { id: string; name: string }[],
  items: [] as unknown[],
  pricing: true,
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
vi.doMock(web.resolve('next/navigation'), () => ({
  redirect: (to: string) => {
    throw new Error('redirect:' + to);
  },
  notFound: () => {
    throw new Error('notFound');
  },
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('../../packages/config/src/index.ts', () => ({
  readNeonAuthConfig: () => ({ NEON_AUTH_BASE_URL: 'https://auth.example' }),
}));
vi.mock('../../packages/auth/src/customer-programmes.ts', () => ({
  customerProgrammesEnabled: () => true,
}));
vi.mock('../../packages/auth/src/customer-programme-templates.ts', () => ({
  customerProgrammeTemplatesEnabled: () => true,
}));
vi.mock('../../packages/auth/src/customer-programme-pricing.ts', () => ({
  customerProgrammePricingEnabled: () => store.pricing,
}));
vi.mock('server-only', () => ({}));
vi.mock('../../apps/web/lib/neon-auth', () => ({
  neonAuth: () => ({ getSession: async () => store.session }),
}));
vi.mock('../../apps/web/lib/work-items/load', () => ({
  loadWorkItems: async () => ({ workspaces: store.workspaces, items: store.items }),
}));
vi.mock('../../apps/web/components/customer-shell', () => ({
  CustomerShell: ({
    children,
    title,
    frame,
  }: {
    children: unknown;
    title: string;
    frame?: { context?: unknown };
  }) => createElement('main', { 'data-title': title }, frame?.context as never, children as never),
}));
vi.mock('../../apps/web/app/account/delegation-hub/library/library-client', () => ({
  LibraryClient: (props: Record<string, unknown>) =>
    createElement('div', { 'data-library': JSON.stringify(props) }),
}));

const w1 = '11111111-1111-4111-8111-111111111111';
const w2 = '22222222-2222-4222-8222-222222222222';
const signedIn = { data: { user: { id: 'user-1', emailVerified: true } } };
const programme = (id: string, workspaceId: string, title: string, archived = false) => ({
  key: 'programme:' + id,
  kind: 'programme',
  id,
  workspaceId,
  title,
  href: '/x',
  archived,
});

type Node = { type?: unknown; props?: { children?: unknown } } | null | undefined;
/** The page draws its body in an async component; find it in the tree and await it, as the server does. */
async function body(element: unknown): Promise<string> {
  const find = (node: unknown): Node => {
    if (!node || typeof node !== 'object') return null;
    const item = node as Node;
    if (typeof item?.type === 'function' && item.type.name === 'Body') return item;
    const children = item?.props?.children;
    for (const child of Array.isArray(children) ? children : [children]) {
      const hit = find(child);
      if (hit) return hit;
    }
    return null;
  };
  const found = find(element);
  if (!found) throw new Error('no body');
  const draw = found.type as (props: unknown) => Promise<unknown>;
  return render(await draw(found.props));
}
const load = async () =>
  (await import('../../apps/web/app/account/delegation-hub/library/page')) as unknown as {
    default: (props: { searchParams?: Promise<Record<string, string>> }) => Promise<unknown>;
  };
const page = async (query: Record<string, string> = {}) =>
  (await load()).default({ searchParams: Promise.resolve(query) });
const data = (html: string) =>
  JSON.parse(/data-library="([^"]*)"/.exec(html)![1]!.replaceAll('&quot;', '"')) as Record<
    string,
    unknown
  >;

beforeEach(() => {
  store.session = signedIn;
  store.workspaces = [{ id: w1, name: 'First Co' }];
  store.items = [programme('p1', w1, 'Spring Trip'), programme('p2', w1, 'Old Trip', true)];
  store.pricing = true;
});
afterEach(() => {
  delete process.env.CORRIDRA_UX_LIBRARY;
  delete process.env.CORRIDRA_UX_ACCOUNT_V18;
});

describe('the Library page', () => {
  it('is titled Library, names Delegations and Organising, and offers four views', async () => {
    const element = await page();
    const html = render(element);
    expect(html).toContain('data-title="Library"');
    expect(html).toContain('Delegations');
    expect(html).toContain('Organising');
    const rows = await body(element);
    for (const label of ['Templates', 'Fee Schedules', 'Series', 'Exports'])
      expect(rows).toContain(`>${label}</a>`);
    expect(rows).toContain('aria-current="page"');
    expect(data(rows).view).toBe('templates');
  });
  it('chooses a view from the address and keeps the workspace in every view link', async () => {
    const rows = await body(await page({ view: 'series', workspace: w1 }));
    expect(data(rows).view).toBe('series');
    expect(rows).toContain(
      `href="/account/delegation-hub/library?workspace=${w1}&amp;view=exports"`,
    );
  });
  it('shows Templates for an unknown view, and only Templates while fee schedules are off', async () => {
    expect(data(await body(await page({ view: 'nonsense' }))).view).toBe('templates');
    store.pricing = false;
    const rows = await body(await page({ view: 'series' }));
    expect(data(rows).view).toBe('templates');
    expect(rows).not.toContain('Fee Schedules');
  });
  it('gives the panels the workspace programmes that are not archived, and only a workspace the person has', async () => {
    store.workspaces = [
      { id: w1, name: 'First Co' },
      { id: w2, name: 'Second Co' },
    ];
    store.items = [...store.items, programme('p3', w2, 'Autumn Trip')];
    const first = data(await body(await page({ workspace: w1 })));
    expect(first.programmes).toEqual([{ id: 'p1', name: 'Spring Trip' }]);
    expect(first.workspaces).toHaveLength(2);
    const second = data(await body(await page({ workspace: w2, view: 'exports' })));
    expect(second.workspaceId).toBe(w2);
    expect(second.programmes).toEqual([{ id: 'p3', name: 'Autumn Trip' }]);
    const stranger = data(
      await body(await page({ workspace: '33333333-3333-4333-8333-333333333333' })),
    );
    expect(stranger.workspaceId).toBe(w1);
  });
  it('says there is no workspace instead of guessing one', async () => {
    store.workspaces = [];
    store.items = [];
    const rows = await body(await page());
    expect(rows).toContain('No workspace to show');
    expect(rows).toContain('Go to Organising');
    expect(rows).not.toContain('data-library');
  });
  it('sends a person without a session to sign in and returns here, and draws nothing when the account cannot be checked', async () => {
    store.session = { data: null };
    await expect(body(await page({ view: 'exports' }))).rejects.toThrow(
      'redirect:/signin?next=' + encodeURIComponent('/account/delegation-hub/library?view=exports'),
    );
    store.session = undefined;
    expect(await body(await page())).toBe('');
    store.session = { error: { message: 'down' } };
    const html = await body(await page());
    expect(html).toContain('role="alert"');
    expect(html).toContain('Try Again');
  });
  it('sends an unverified email to verify first', async () => {
    store.session = { data: { user: { id: 'user-1', emailVerified: false } } };
    await expect(body(await page())).rejects.toThrow('redirect:/verify-email');
  });
  it('does not exist with the Library switch set to "false", or without customer account v18', async () => {
    process.env.CORRIDRA_UX_LIBRARY = 'false';
    await expect(page()).rejects.toThrow('notFound');
    delete process.env.CORRIDRA_UX_LIBRARY;
    process.env.CORRIDRA_UX_ACCOUNT_V18 = 'false';
    await expect(page()).rejects.toThrow('notFound');
  });
});

describe('the Library addresses', () => {
  it('reads and writes the four views', () => {
    expect(parseLibraryView(['series', 'x'])).toBe('series');
    expect(parseLibraryView(undefined)).toBe('templates');
    expect(libraryHref('fee-schedules', w1)).toBe(
      `/account/delegation-hub/library?workspace=${w1}&view=fee-schedules`,
    );
    expect(libraryHref('templates', w1, 'p1')).toContain('&capture=p1');
    expect(libraryEntryHref()).toBe('/account/delegation-hub/library');
    expect(libraryEntryHref(w1)).toBe(`/account/delegation-hub/library?workspace=${w1}`);
  });
  it('lands every old workspace tab address on the matching view', () => {
    expect(libraryViewForOldTab('templates', undefined)).toBe('templates');
    expect(libraryViewForOldTab('pricing', undefined)).toBe('fee-schedules');
    expect(libraryViewForOldTab('pricing', 'series')).toBe('series');
    expect(libraryViewForOldTab('pricing', 'exports')).toBe('exports');
    expect(libraryViewForOldTab('programmes', undefined)).toBeNull();
    expect(libraryViewForOldTab('new', undefined)).toBeNull();
    expect(libraryViewForOldTab(undefined, undefined)).toBeNull();
  });
  it('lands the old fragments on the matching view and leaves any other fragment alone', () => {
    expect(libraryViewForOldHash('#pricing-panel-pricing')).toBe('fee-schedules');
    expect(libraryViewForOldHash('#pricing-panel-series')).toBe('series');
    expect(libraryViewForOldHash('#pricing-panel-exports')).toBe('exports');
    expect(libraryViewForOldHash('#templates')).toBe('templates');
    expect(libraryViewForOldHash('#new')).toBeNull();
    expect(libraryViewForOldHash('')).toBeNull();
  });
  it('points the More row at the Library with the switch on, and keeps the earlier address without it', () => {
    const base = {
      businesses: true,
      billing: true,
      programmes: true,
      notifications: true,
      allTools: true,
    };
    const row = (library?: boolean) =>
      moreGroups({ ...base, library })
        .flatMap((group) => group.rows)
        .find((item) => item.id === 'templates');
    expect(row(true)).toMatchObject({ href: '/account/delegation-hub/library', label: 'Library' });
    expect(row(false)).toMatchObject({
      href: '/account/delegations/organise',
      label: 'Delegation Templates and Series',
    });
    expect(row()).toMatchObject({ href: '/account/delegations/organise' });
  });
});
