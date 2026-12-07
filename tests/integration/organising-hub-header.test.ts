import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The Delegations hub header (owner, 7 Dec 2026): Join a Delegation belongs to Taking part, so the Organising tab does not
// carry it; the Library link and New Programme stay beside the title on Organising. The shell here draws the page header's
// own buttons (`frame.primary`), which the other hub tests leave out. Each new design keeps its off switch at "false".
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  type: unknown,
  props?: unknown,
  ...children: unknown[]
) => unknown;
const render = web('react-dom/server').renderToStaticMarkup as (element: unknown) => string;
const load = async () => await import('../../apps/web/app/account/delegation-hub/page');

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
vi.mock('server-only', () => ({}));
vi.mock('../../packages/config/src/index.ts', () => ({ readNeonAuthConfig: () => null }));
vi.mock('../../apps/web/lib/neon-auth', () => ({ neonAuth: () => null }));
vi.mock('../../apps/web/lib/ux/start-request-href', () => ({
  startRequestHref: async () => '/account/request/abc?goal=delegation',
}));
vi.mock('../../apps/web/components/customer-shell', () => ({
  CustomerShell: ({
    children,
    title,
    frame,
  }: {
    children: unknown;
    title: string;
    frame?: { primary?: unknown };
  }) =>
    createElement(
      'main',
      { 'data-title': title },
      createElement('header', null, frame?.primary as never),
      children as never,
    ),
}));

const programmeSwitches = [
  'CORRIDRA_CUSTOMER_WORKSPACES_ENABLED',
  'CORRIDRA_CUSTOMER_PROGRAMMES_ENABLED',
  'CORRIDRA_CUSTOMER_PARTICIPANTS_ENABLED',
  'CORRIDRA_CUSTOMER_PROGRAMME_COORDINATION_ENABLED',
  'CORRIDRA_CUSTOMER_PROGRAMME_ECONOMICS_ENABLED',
  'CORRIDRA_CUSTOMER_PROGRAMME_TEMPLATES_ENABLED',
  'CORRIDRA_CUSTOMER_PROGRAMME_TERMS_ENABLED',
];
const names = [
  ...programmeSwitches,
  'DATA_ENVIRONMENT',
  'CORRIDRA_UX_ACCOUNT_V18',
  'CORRIDRA_UX_TAKING_PART_V2',
  'CORRIDRA_UX_ORGANISING_V2',
  'CORRIDRA_UX_LIBRARY',
];
const saved = Object.fromEntries(names.map((name) => [name, process.env[name]]));
beforeEach(() => {
  for (const key of names) delete process.env[key];
  process.env.DATA_ENVIRONMENT = 'synthetic';
  for (const key of programmeSwitches) process.env[key] = 'true';
});
afterEach(() => {
  for (const key of names)
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
});

const page = async (tab: string) => {
  const { default: hub } = await load();
  return render(await hub({ searchParams: Promise.resolve({ tab }) }));
};
const join = 'Join a Delegation';

describe('the hub header', () => {
  it('Taking part keeps Join a Delegation; Organising does not carry it', async () => {
    expect(await page('taking-part')).toContain(join);
    const organising = await page('organising');
    expect(organising).not.toContain(join);
    expect(organising).toContain('>New Programme<');
    expect(organising).toContain('href="/account/delegation-hub/library"');
  });

  it('Organising v2 off, the Organising tab is as before: Join stays and there is no Library link', async () => {
    process.env.CORRIDRA_UX_ORGANISING_V2 = 'false';
    const organising = await page('organising');
    expect(organising).toContain(join);
    expect(organising).not.toContain('/account/delegation-hub/library');
    expect(organising).toContain('Organise a Delegation');
  });

  it('the Library switch at exactly "false" removes the Library link and keeps the rest', async () => {
    process.env.CORRIDRA_UX_LIBRARY = 'false';
    const organising = await page('organising');
    expect(organising).not.toContain('/account/delegation-hub/library');
    expect(organising).toContain('>New Programme<');
    expect(organising).not.toContain(join);
    // Any other word leaves it on.
    process.env.CORRIDRA_UX_LIBRARY = 'off';
    expect(await page('organising')).toContain('/account/delegation-hub/library');
  });
});
