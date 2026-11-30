import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { expectNoForbidden, findForbidden } from './support/forbidden-words';

// Customer account v18, the company page (read-only, from the approved company read only; owner, 30 Nov 2026). What a
// DOM-less run can prove is here: the page's gates and redirects, that no company detail is in the markup the server
// sends, the first draw of the view and the words it may never say. The behaviours that need a browser (the page walk,
// recovery, expiry, hiding, the widths) are in tests/ux/v18-company-detail.spec.ts and tests/ux/v18-company-widths.spec.ts.
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  type: unknown,
  props?: unknown,
  ...children: unknown[]
) => unknown;
const renderToStaticMarkup = web('react-dom/server').renderToStaticMarkup as (
  element: unknown,
) => string;

const state = {
  companiesOn: true,
  requestsOn: true,
  issuer: 'https://auth.example' as string | undefined,
  session: { data: { user: { id: 'user-1', emailVerified: true } } } as unknown,
  sessionReads: 0,
};
const fetchSpy = vi.fn();
vi.stubGlobal('fetch', fetchSpy);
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
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/',
}));
vi.mock('../../packages/config/src/index.ts', () => ({
  readNeonAuthConfig: () => (state.issuer ? { NEON_AUTH_BASE_URL: state.issuer } : undefined),
}));
vi.mock('../../packages/auth/src/customer-companies.ts', () => ({
  customerCompaniesEnabled: () => state.companiesOn,
}));
vi.mock('../../packages/auth/src/customer-service-requests.ts', () => ({
  customerServiceRequestsEnabled: () => state.requestsOn,
}));
vi.mock('../../apps/web/lib/neon-auth', () => ({
  neonAuth: () => ({
    getSession: async () => {
      state.sessionReads += 1;
      return state.session;
    },
  }),
}));
vi.mock('../../apps/web/components/workspace-shell', () => ({
  WorkspaceShell: ({ children, title }: { children: unknown; title: string }) =>
    createElement('main', { 'data-shell': 'workspace', 'data-title': title }, children),
}));
vi.mock('../../apps/web/components/customer-shell', () => ({
  CustomerShell: ({
    children,
    title,
    tab,
    quietTitle,
  }: {
    children: unknown;
    title: unknown;
    tab: string;
    quietTitle?: boolean;
  }) =>
    createElement(
      'main',
      {
        'data-shell': 'customer',
        'data-tab': tab,
        'data-quiet': String(Boolean(quietTitle)),
        'data-title': title === null ? 'none' : String(title),
      },
      children,
    ),
}));

const load = async (path: string) => await import(/* @vite-ignore */ `../../apps/web/${path}`);
const source = (path: string) => readFileSync(resolve('apps/web', path), 'utf8');
const id = 'a'.repeat(64);
const pagePath = 'app/account/companies/[companyId]/page.tsx';
const callPage = async (companyId = id) =>
  (await load(pagePath)).default({ params: Promise.resolve({ companyId }) });
const render = async (companyId = id) => renderToStaticMarkup(await callPage(companyId));

// What the page must never say about a company that is not there: that it does not exist, or that it is another's.
const nothingAboutExistence = [
  /does not exist/i,
  /not found/i,
  /no such/i,
  /unknown company/i,
  /not yours/i,
  /belongs to/i,
  /Archived/i,
  /[—–]/,
];

beforeEach(() => {
  state.companiesOn = true;
  state.requestsOn = true;
  state.issuer = 'https://auth.example';
  state.session = { data: { user: { id: 'user-1', emailVerified: true } } };
  state.sessionReads = 0;
  fetchSpy.mockReset();
  delete process.env.CORRIDRA_UX_ACCOUNT_V18;
});

describe('the forbidden-word checks of this file', () => {
  it('catch a sentence that says a company does not exist (mutant) and pass the real words', () => {
    const leak = '<p role="alert">This company does not exist.</p>';
    expect(findForbidden(leak, nothingAboutExistence, { html: true })).not.toEqual([]);
    expect(
      findForbidden('<p role="alert">Companies could not be loaded.</p>', nothingAboutExistence, {
        html: true,
      }),
    ).toEqual([]);
    expect(findForbidden('<dd>Archived</dd>', nothingAboutExistence, { html: true })).not.toEqual(
      [],
    );
  });
});

describe('the page gates', () => {
  it('a malformed id is a 404 before any session or read', async () => {
    for (const bad of [
      '',
      'a'.repeat(63),
      'a'.repeat(65),
      'A'.repeat(64),
      'g'.repeat(64),
      '../x',
    ]) {
      await expect(callPage(bad)).rejects.toThrow('notFound');
    }
    expect(state.sessionReads).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('switch "false": the route is a 404 before the session or any read; unset, it is drawn', async () => {
    process.env.CORRIDRA_UX_ACCOUNT_V18 = 'false';
    await expect(callPage()).rejects.toThrow('notFound');
    expect(state.sessionReads).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
    delete process.env.CORRIDRA_UX_ACCOUNT_V18;
    expect(await render()).toContain('data-shell="customer"');
  });

  it('signed out goes to sign in and comes back to this company page', async () => {
    state.session = { data: { user: null } };
    await expect(callPage()).rejects.toThrow(
      'redirect:/signin?next=' + encodeURIComponent('/account/companies/' + id),
    );
  });

  it('an unverified email goes to verify email', async () => {
    state.session = { data: { user: { id: 'user-1', emailVerified: false } } };
    await expect(callPage()).rejects.toThrow('redirect:/verify-email');
  });

  it('a session that cannot be checked, or no issuer, says so and links back', async () => {
    state.session = { error: { message: 'down' } };
    const html = await render();
    expect(html).toContain(
      'Your account could not be checked. Return to your account and try again.',
    );
    expect(html).toContain('href="/account"');
    state.session = { data: { user: { id: 'user-1', emailVerified: true } } };
    state.issuer = undefined;
    expect(await render()).toContain('Your account could not be checked.');
  });

  it('with the module off, the same unavailable words as the list and no read', async () => {
    state.companiesOn = false;
    const html = await render();
    expect(html).toContain('Approved companies are unavailable.');
    expect(html).toContain('Return to your account');
    expect(state.sessionReads).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('what the server sends', () => {
  it('is the frame with Companies current and a client view that has read nothing: no company detail in the markup', async () => {
    const html = await render();
    expect(html).toContain('data-tab="companies"');
    expect(html).toContain('data-quiet="true"');
    expect(html).toContain('data-title="none"');
    expect(html).toContain('<h1');
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('>Companies.</h1>');
    expect(html).toContain('<p role="status">Checking approved companies…</p>');
    expect(html).toContain('href="/account/companies"');
    // No company data of any kind: nothing but the id in the address, which is not drawn either.
    expect(html).not.toContain(id);
    expect(fetchSpy).not.toHaveBeenCalled();
    expectNoForbidden(html, nothingAboutExistence, { html: true });
  });

  it('the markup check fails if a company name is rendered by the server (mutant)', async () => {
    const { CompanyDetail } = await load('app/account/companies/company-detail.tsx');
    const html = renderToStaticMarkup(
      createElement(CompanyDetail, { id, subject: 'user-1', issuer: 'https://auth.example' }),
    );
    const leaksName = (markup: string) => markup.includes('Foshan Textile Co.');
    expect(leaksName(html)).toBe(false);
    expect(leaksName(html + '<h1>Foshan Textile Co.</h1>')).toBe(true);
  });

  it('the page source reads no company: no foundations, no service, no fetch, no company data', () => {
    const page = source(pagePath);
    expect(page).not.toMatch(/foundations|customerCompanies\.list|fetch\(|missionTitle|contexts/);
    expect(page).toContain("if (!uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')) notFound();");
    expect(page.indexOf('uxSwitchOn')).toBeLessThan(page.indexOf('getSession'));
    expect(page).toContain("export const dynamic = 'force-dynamic';");
    expect(page).toContain("export const runtime = 'nodejs';");
    expect(page).toContain("title: 'Your approved companies | Corridra'");
    expect(page).toContain('robots: { index: false, follow: false }');
  });
});

describe('the company page code', () => {
  it('walks every page, at most 20, from one named constant, and shows the company only after the walk', async () => {
    const { companyWalkPageCap, companyIdPattern } = await load('lib/ux/company-page.ts');
    expect(companyWalkPageCap).toBe(20);
    expect(companyIdPattern.test('0'.repeat(64))).toBe(true);
    expect(companyIdPattern.test('0'.repeat(63))).toBe(false);
    const detail = source('app/account/companies/company-detail.tsx');
    expect(detail).toContain('walked < companyWalkPageCap');
    expect(detail).toContain('joinCompanyPages(');
    expect(detail).toContain('if (more !== null) throw Error(');
    expect(detail.indexOf('if (more !== null) throw Error(')).toBeLessThan(
      detail.indexOf('setCompany({ id, contexts })'),
    );
    expect(detail.indexOf("setStatus('ready')")).toBeGreaterThan(
      detail.indexOf('if (more !== null) throw Error('),
    );
    expect(detail.replace(/\/\/.*$/gm, '').match(/\b20\b/g)).toBeNull();
  });

  it("says only the list's own words, with Try Again, and no dash, Archived or sentence about existence", () => {
    const detail = source('app/account/companies/company-detail.tsx');
    for (const words of [
      'Checking approved companies…',
      'Companies could not be loaded.',
      'Company access could not be confirmed. Return to your account and check your access.',
      'Approved companies are unavailable.',
      'Refresh to check company access again. Earlier details have been cleared.',
      'Company details are hidden. Access will be checked when you return.',
      'Try Again',
      'Return to your account',
    ])
      expect(detail).toContain(words);
    // Only the words of the code a person reads: comments are not drawn.
    const drawn = detail.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(findForbidden(drawn, nothingAboutExistence)).toEqual([]);
    expect(detail).not.toMatch(/Archived|archivedAt|\.archived/);
  });

  it('draws every fact from the record: role, came from, trust, country, reports, help, the one note', () => {
    const detail = source('app/account/companies/company-detail.tsx');
    const oneLine = detail.replace(/\s+/g, ' ');
    for (const part of [
      'companyRoleText(companyRoles(company.contexts))',
      'companyTrustLabel(first.verification)',
      "trust ?? 'Not stated'",
      '<Place value={first.country} name={placeName(first.country)} />',
      '<ReportsCell company={company} />',
      '<CompanyHelpLink company={company} />',
      'serviceRequestsEnabled ?',
      'Sample data only.',
      'Only approved report information is shown. Company research and commercial authoring are not available here yet.',
    ])
      expect(oneLine).toContain(part);
    const drawn = detail.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(drawn).not.toMatch(/website|phone|email|address/i);
  });
});

describe('the look of the page', () => {
  const css = source('app/account/companies/company-detail.css');
  it('uses tokens only: no raw colour, no px size, no text-transform, no dash', () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/\b(?:rgb|rgba|hsl|hsla|oklch)\(/);
    expect(css).not.toMatch(/text-transform/);
    expect(css).not.toMatch(/font-size:\s*\d/);
    expect(css).not.toMatch(/border-radius:\s*\d/);
    expect(css).not.toMatch(/[—–]/);
    expect(css).toContain('border: 1px solid var(--line);');
    expect(css).toContain('border-radius: var(--radius-md);');
    expect(css).toContain('overflow-wrap: anywhere;');
  });

  it('stacks the facts below 40rem of content and puts the terms beside them from 40rem', () => {
    expect(css).toContain('@container co18 (min-width: 40rem)');
    expect(css).toContain('grid-template-columns: 11rem minmax(0, 1fr);');
    expect(css).toContain('padding: var(--space-4);');
    expect(css).toMatch(
      /@media \(min-width: 48rem\) \{\s*\.co18-card \{\s*padding: var\(--space-6\);/,
    );
  });

  it('a report disclosure stays a list item, so its marker is drawn, and the min-height makes the 44 px target', () => {
    const start = css.indexOf('.co18-fact > dd summary {');
    expect(start).toBeGreaterThanOrEqual(0);
    const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
    expect(body).toContain('display: list-item;');
    expect(body).toContain('min-height: 44px;');
    expect(body).toContain('padding-block: var(--space-2);');
    expect(body).not.toMatch(/display:\s*(flex|grid|inline-flex)/);
    expect(body).not.toMatch(/list-style/);
  });

  it('every class it styles is a co18 class, and the frame heading is hidden only while it holds no title', () => {
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const selectors = [...bare.matchAll(/^([^{}@/][^{}]*)\{/gm)].map((m) => m[1]!.trim());
    for (const selector of selectors)
      expect(selector.startsWith('.co18') || selector.startsWith('.ux-page-heading:has(')).toBe(
        true,
      );
  });
});
