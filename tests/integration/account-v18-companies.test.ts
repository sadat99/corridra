import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { expectNoForbidden, findForbidden } from './support/forbidden-words';

// Customer account v18 Companies (gap spec 7.1 to 7.5; canvas artboards 5 and 24; owner, 29 Nov 2026): the title and
// helper, the All, Suppliers and Buyers filter (roles from classifyObjective only), the columns Company, Role, Country,
// Came from and How far checked (one of the five trust labels, never a new word), the quiet line, and the earlier table
// when CORRIDRA_UX_ACCOUNT_V18 is "false". The company page (7.5) is read-only, from this same read (account-v18-company-detail.test.ts).
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  type: unknown,
  props?: unknown,
  ...children: unknown[]
) => unknown;
const renderToStaticMarkup = web('react-dom/server').renderToStaticMarkup as (
  element: unknown,
) => string;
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
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/',
}));
const load = async (path: string) => await import(/* @vite-ignore */ `../../apps/web/${path}`);
const render = (type: unknown, props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(createElement(type, props));
const source = (path: string) => readFileSync(resolve('apps/web', path), 'utf8');

const context = (over: Record<string, string> = {}) => ({
  resourceId: '11111111-1111-4111-8111-111111111111',
  targetId: '22222222-2222-4222-8222-222222222222',
  missionTitle: 'Source suppliers in China',
  objective: 'Source suppliers',
  company: 'Foshan Textile Co.',
  country: 'China',
  fit: 'STRONG',
  rationale: 'Makes the fabric asked for',
  uncertainty: 'Capacity not confirmed',
  gaps: 'No audit seen',
  verification: 'Self-declared',
  expiresAt: '2099-01-01T00:00:00Z',
  ...over,
});
const company = (id: string, contexts: ReturnType<typeof context>[]) => ({
  id: id.repeat(64).slice(0, 64),
  contexts,
});
const supplier = company('a', [
  context(),
  context({
    resourceId: '33333333-3333-4333-8333-333333333333',
    targetId: '44444444-4444-4444-8444-444444444444',
    missionTitle: 'A second report',
  }),
]);
const buyer = company('b', [
  context({
    objective: 'Sell in a new market',
    company: 'Dubai Retail',
    country: 'Bangladesh',
    missionTitle: 'Sell in the Gulf',
    verification: 'Verified',
  }),
]);
const unclear = company('c', [
  context({
    objective: 'Make an upcoming business trip more productive',
    company: 'Unclear Ltd',
    missionTitle: 'A trip',
    verification: 'Reviewed by someone',
  }),
]);

describe('role and trust words', () => {
  it('a role comes only from classifyObjective; none is "Not stated"', async () => {
    const { companyRoles, companyRoleText, companyTrustLabel } =
      await load('lib/ux/company-roles.ts');
    expect(companyRoleText(companyRoles(supplier.contexts))).toBe('Supplier');
    expect(companyRoleText(companyRoles(buyer.contexts))).toBe('Buyer');
    expect(companyRoleText(companyRoles(unclear.contexts))).toBe('Not stated');
    expect(companyRoleText(companyRoles([...supplier.contexts, ...buyer.contexts]))).toBe(
      'Supplier, Buyer',
    );
    expect(companyTrustLabel('Evidence available')).toBe('Evidence available');
    expect(companyTrustLabel('outcome_observed')).toBe('Outcome observed');
    // The canvas words are not trust labels; nothing is invented for them.
    expect(companyTrustLabel('Reviewed')).toBeNull();
    expect(companyTrustLabel('Documents supplied')).toBeNull();
  });
});

// Words checked on what is read (a company id is 64 hex characters in a link, and is taken out first). The markup checks
// (`<th scope="col">Fit</th>`, `>Reviewed<`) name a tag no id can spell, so they stay plain.
const earlierColumnsOnly = ['Role', 'Came from', 'How far checked', 'Fit', 'Evidence'];

describe('the forbidden-word checks of this file', () => {
  it('catches a leaked word (mutant) and ignores a generated id', () => {
    const leak = '<th scope="col">Role</th><td>Evidence supplied</td>';
    expect(findForbidden(leak, earlierColumnsOnly, { html: true })).not.toEqual([]);
    expect(findForbidden('<td>Actions</td>', ['Actions'], { html: true })).not.toEqual([]);
    const id = `<a href="/account/service-requests/new?kind=company&amp;ref=${'5fee39aa'.repeat(8)}">Open</a>`;
    expect(findForbidden(id, [...earlierColumnsOnly, 'fee'], { html: true })).toEqual([]);
  });
});

describe('the v18 table', () => {
  it('has the five canvas columns, the flag, "+N more", the trust capsule and keeps the disclosure and help', async () => {
    const { CompanyTableV18 } = await load('app/account/companies/company-portfolio.tsx');
    const html = render(CompanyTableV18, {
      companies: [supplier, buyer, unclear],
      serviceRequestsEnabled: true,
    });
    for (const head of ['Company', 'Role', 'Country', 'Came from', 'How far checked'])
      expect(html).toContain(`<th scope="col">${head}</th>`);
    expect(html).not.toContain('<th scope="col">Fit</th>');
    expect(html).not.toContain('<th scope="col">Evidence</th>');
    expect(html).toContain('Source suppliers in China</span><span lang="en"> +1 more</span>');
    expect(html).toContain('Supplier');
    expect(html).toContain('>Buyer<');
    expect(html).toContain('>Not stated<');
    expect(html).toContain('<img');
    // One of the five trust labels as a capsule, and "Not stated" where the words are not a trust label.
    expect(html).toMatch(
      /move18-pill[^>]*data-tone="info"[^>]*><i aria-hidden="true"><\/i>Self-declared/,
    );
    expect(html).toMatch(/move18-pill[^>]*><i aria-hidden="true"><\/i>Verified/);
    expect(html).toMatch(/data-tone="unknown"[^>]*><i aria-hidden="true"><\/i>Not stated/);
    expect(html).not.toMatch(/>(Reviewed|Documents supplied)</);
    // Fit stays inside the per-context disclosure, and so does the request for help.
    expect(html).toContain('Fit: strong');
    expect(html).toContain('2 approved report contexts');
    expect(html).toContain('Open approved commercial report');
    expect(html).toContain('/account/service-requests/new?kind=company&amp;ref=');
    expect(html).toContain('Request help with this company');
    expect(html).not.toMatch(/ — | – /);
  });

  it('on, each company name is the one link to its page, 44 px high; the link is the only one to that address in the row', async () => {
    const { CompanyTableV18 } = await load('app/account/companies/company-portfolio.tsx');
    const html = render(CompanyTableV18, {
      companies: [supplier, buyer],
      serviceRequestsEnabled: true,
    });
    for (const [row, name] of [
      [supplier, 'Foshan Textile Co.'],
      [buyer, 'Dubai Retail'],
    ] as const) {
      const link = `<a class="text-link ux-co-name" href="/account/companies/${row.id}">${name}</a>`;
      expect(html).toContain(`<th scope="row">${link}</th>`);
      expect(html.split(`href="/account/companies/${row.id}"`)).toHaveLength(2);
    }
    expect(source('app/account/companies/company-table.css')).toMatch(
      /\.ux-co-table-v18 \.ux-co-name \{\s*display: inline-flex;\s*align-items: center;\s*min-width: 44px;\s*min-height: 44px;/,
    );
  });

  it('off, the earlier table has no link to a company page', () => {
    const portfolio = source('app/account/companies/company-portfolio.tsx');
    const old = portfolio.slice(portfolio.indexOf('{shown.length > 0 && !v18 && ('));
    const table = old.slice(0, old.indexOf('</table>'));
    expect(table).toContain('<th scope="row">{company.contexts[0].company}</th>');
    expect(table).not.toContain('/account/companies/');
  });

  it('draws no help column when service requests are off', async () => {
    const { CompanyTableV18 } = await load('app/account/companies/company-portfolio.tsx');
    expectNoForbidden(render(CompanyTableV18, { companies: [buyer] }), ['Actions'], { html: true });
  });
});

describe('the role filter', () => {
  it('shows All, Suppliers and Buyers with counts, and "N+" while more reports are not loaded', async () => {
    const { CompanyRoleBar } = await load('app/account/companies/company-portfolio.tsx');
    const props = { companies: [supplier, buyer, unclear], value: 'all', onChange: () => {} };
    const whole = render(CompanyRoleBar, { ...props, partial: false });
    expect(whole).toMatch(/All<span class="ux-segment-count"> 3<\/span>/);
    expect(whole).toMatch(/Suppliers<span class="ux-segment-count"> 1<\/span>/);
    expect(whole).toMatch(/Buyers<span class="ux-segment-count"> 1<\/span>/);
    expect(render(CompanyRoleBar, { ...props, partial: true })).toContain(' 3+');
  });

  it('is not drawn when no company names a role', async () => {
    const { CompanyRoleBar } = await load('app/account/companies/company-portfolio.tsx');
    expect(
      render(CompanyRoleBar, {
        companies: [unclear],
        partial: false,
        value: 'all',
        onChange: () => {},
      }),
    ).toBe('');
  });
});

describe('the page', () => {
  it('on, the title, the one helper line and the quiet line; the earlier link is not drawn', () => {
    const page = source('app/account/companies/page.tsx');
    expect(page).toContain("title={v18 ? companiesTitle : 'Your approved companies'}");
    expect(page).toMatch(
      /helper: v18 \? \(\s*companiesHelper\s*\) : customerOrganisationProfilesEnabled\(\)/,
    );
    const copy = source('app/account/frame-copy.ts');
    expect(copy).toContain("export const companiesTitle = 'Companies.';");
    expect(copy).toContain(
      'Other companies Corridra has found or introduced for your requests: suppliers and buyers. Not your own company; that is under My Businesses.',
    );
    expect(source('app/account/companies/company-portfolio.tsx')).toContain(
      'A company appears here once a report that names it has been approved.',
    );
  });

  it('off, the earlier table and words: three columns, no role, no filter, no quiet line', () => {
    const portfolio = source('app/account/companies/company-portfolio.tsx');
    expect(portfolio).toContain('{shown.length > 0 && v18 && (');
    expect(portfolio).toContain('{shown.length > 0 && !v18 && (');
    expect(portfolio).toContain('const filterDrawn = v18 && anyCompanyRole(rows);');
    expect(portfolio).toContain('{v18 && (\n        <p className="ux-co-note"');
    const old = portfolio.slice(portfolio.indexOf('{shown.length > 0 && !v18 && ('));
    const table = old.slice(0, old.indexOf('</table>'));
    expect(table).toContain('<th scope="col">Company</th>');
    expect(table).toContain('<th scope="col">Country</th>');
    expect(table).toContain('<th scope="col">Approved Reports</th>');
    expectNoForbidden(table, earlierColumnsOnly);
  });

  it('is drawn by the page as its own words when the switch is "false"', async () => {
    const { uxSwitchOn } = await load('lib/ux-switches.ts');
    const before = process.env.CORRIDRA_UX_ACCOUNT_V18;
    process.env.CORRIDRA_UX_ACCOUNT_V18 = 'false';
    expect(uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')).toBe(false);
    if (before === undefined) delete process.env.CORRIDRA_UX_ACCOUNT_V18;
    else process.env.CORRIDRA_UX_ACCOUNT_V18 = before;
    expect(uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')).toBe(true);
  });
});
