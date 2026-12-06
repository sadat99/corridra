import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Library (owner, 6 Dec 2026): the old Templates and Pricing, Series and Exports tab addresses of a workspace land on the
// Library view of the same name, and with the switch set to "false" they are left alone, so the earlier tabs show.
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  type: unknown,
  props?: unknown,
  ...children: unknown[]
) => unknown;
vi.doMock(web.resolve('next/navigation'), () => ({
  redirect: (to: string) => {
    throw new Error('redirect:' + to);
  },
  notFound: () => {
    throw new Error('notFound');
  },
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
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
vi.mock('server-only', () => ({}));
vi.mock('../../apps/web/lib/neon-auth', () => ({
  neonAuth: () => ({
    getSession: async () => ({ data: { user: { id: 'user-1', emailVerified: true } } }),
  }),
}));
vi.mock('../../apps/web/lib/ux/acting-for-server', () => ({
  actingForView: async () => ({ workspaces: [] }),
}));
vi.mock('../../apps/web/components/customer-shell', () => ({
  CustomerShell: ({ children }: { children: unknown }) =>
    createElement('main', {}, children as never),
}));
vi.mock('../../apps/web/components/workspace-shell', () => ({
  WorkspaceShell: ({ children }: { children: unknown }) =>
    createElement('main', {}, children as never),
}));
vi.mock('../../apps/web/app/account/delegations/customer-programmes', () => ({
  CustomerProgrammes: () => null,
}));

const id = '11111111-1111-4111-8111-111111111111';
const load = async () =>
  (await import('../../apps/web/app/account/delegations/[workspaceId]/page')) as unknown as {
    default: (props: unknown) => Promise<unknown>;
  };
/** The props the page gives the workspace panel, found in the tree it returns. */
const visit = async (query: Record<string, string | undefined> = {}) => {
  const tree = await (
    await load()
  ).default({ params: Promise.resolve({ workspaceId: id }), searchParams: Promise.resolve(query) });
  const find = (node: unknown): Record<string, unknown> | undefined => {
    if (!node || typeof node !== 'object') return undefined;
    const props = (node as { props?: Record<string, unknown> }).props;
    if (props && 'libraryEnabled' in props) return props;
    const children = props?.children;
    for (const child of Array.isArray(children) ? children : [children]) {
      const hit = find(child);
      if (hit) return hit;
    }
    return undefined;
  };
  return find(tree);
};
const library = (view: string) =>
  `redirect:/account/delegation-hub/library?workspace=${id}&view=${view}`;

afterEach(() => {
  delete process.env.CORRIDRA_UX_LIBRARY;
});

describe('the old workspace tab addresses', () => {
  it.each([
    [{ tab: 'templates' }, 'templates'],
    [{ tab: 'pricing' }, 'fee-schedules'],
    [{ tab: 'pricing', section: 'series' }, 'series'],
    [{ tab: 'pricing', section: 'exports' }, 'exports'],
  ])('%j lands on the Library %s view of the same workspace', async (query, view) => {
    await expect(visit(query)).rejects.toThrow(library(view));
  });
  it('leaves the programmes tab, the create view and a plain address on the workspace page, with the tabs gone', async () => {
    for (const query of [{}, { tab: 'programmes' }, { tab: 'new' }]) {
      expect((await visit(query))?.libraryEnabled, JSON.stringify(query)).toBe(true);
    }
  });
  it('with the switch set to "false" leaves every old address alone and keeps the earlier tabs', async () => {
    process.env.CORRIDRA_UX_LIBRARY = 'false';
    for (const query of [
      { tab: 'templates' },
      { tab: 'pricing' },
      { tab: 'pricing', section: 'exports' },
    ]) {
      expect((await visit(query))?.libraryEnabled, JSON.stringify(query)).toBe(false);
    }
  });
  it('catches the old #pricing-panel hashes in the browser, and only on the page that has the Library', () => {
    const page = readFileSync(
      resolve('apps/web/app/account/delegations/[workspaceId]/page.tsx'),
      'utf8',
    );
    expect(page).toContain('{library && <LibraryHashRedirect workspaceId={id.data} />}');
  });
});

describe('the Library link on the Organising list', () => {
  const hub = readFileSync(resolve('apps/web/app/account/delegation-hub/page.tsx'), 'utf8');
  it('sits beside New Programme, as a plain link button that carries the filtered workspace, and only with the switch on', () => {
    expect(hub).toContain("uxSwitchOn('CORRIDRA_UX_LIBRARY')");
    expect(hub).toContain('href={libraryEntryHref(first(query?.workspace))}');
    expect(hub).toContain('className="button button-secondary deleg18-library"');
    expect(hub).not.toMatch(/deleg18-library[^\n]*999px/);
    expect(hub.indexOf('{libraryLink}')).toBeLessThan(hub.indexOf('deleg18-organise'));
  });
});
