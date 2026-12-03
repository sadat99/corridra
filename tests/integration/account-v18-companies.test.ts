import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { expectNoForbidden, findForbidden } from './support/forbidden-words';

// Customer account v18 Companies (canvas, owner, 3 Dec 2026, "exactly that"): the title Companies and its one lead, one card
// of rows (the company's name, "From {report}" and its evidence label, each row opening the read-only company page), the
// labels explained once behind "What the labels mean", no role filter, no table and no "Manage company profiles" link. A
// role comes only from `classifyObjective` and a label only from the five fixed fact labels (never a new word). With
// CORRIDRA_UX_ACCOUNT_V18 at "false" the earlier table and words are drawn.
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
// (`<th scope="col">`, `>Reviewed<`) name a tag no id can spell, so they stay plain.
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

describe('the v18 card of rows', () => {
  it('draws each company as one link: name, "From" the report, "+N more", and the evidence label', async () => {
    const { CompanyListV18 } = await load('app/account/companies/company-list-v18.tsx');
    const html = render(CompanyListV18, { companies: [supplier, buyer, unclear] });
    expect(html).not.toContain('<table');
    expect(html).toContain('aria-label="Companies"');
    for (const row of [supplier, buyer, unclear])
      expect(html.split(`href="/account/companies/${row.id}"`)).toHaveLength(2);
    expect(html).toContain('Foshan Textile Co.');
    expect(html).toMatch(/From <\/span><span dir="auto">Source suppliers in China<\/span>/);
    expect(html).toContain('<span lang="en"> +1 more</span>');
    expect(html).toMatch(
      /move18-pill[^>]*data-tone="unknown"[^>]*><i aria-hidden="true"><\/i>Self-declared/,
    );
    expect(html).toMatch(
      /move18-pill[^>]*data-tone="positive"[^>]*><i aria-hidden="true"><\/i>Verified/,
    );
    // A label that is not one of the five is "Not stated", never a new word.
    expect(html).toMatch(/data-tone="unknown"[^>]*><i aria-hidden="true"><\/i>Not stated/);
    expect(html).not.toMatch(/>(Reviewed|Documents supplied)</);
    expectNoForbidden(html, [...earlierColumnsOnly, 'Actions', 'Request help'], { html: true });
    expect(html).not.toMatch(/ — | – /);
  });

  it('names the evidence label of a company from its first report, and "Evidence available" is the info tone', async () => {
    const { EvidencePill } = await load('app/account/companies/company-list-v18.tsx');
    expect(render(EvidencePill, { verification: 'Evidence available' })).toMatch(
      /data-tone="info"[^>]*><i aria-hidden="true"><\/i>Evidence available/,
    );
    expect(render(EvidencePill, { verification: 'outcome_observed' })).toContain(
      'Outcome observed',
    );
  });

  it('explains the labels once, with the lines of How We Label Facts, behind "What the labels mean"', async () => {
    const { LabelKey } = await load('app/account/companies/company-list-v18.tsx');
    const html = render(LabelKey, {});
    expect(html).toContain('<details class="co18-key">');
    expect(html).toContain('>What the labels mean</summary>');
    for (const [label, line] of [
      ['Self-declared', 'Stated by the company.'],
      ['Evidence available', 'Proof was provided.'],
      ['Verified', 'Checked by a defined process.'],
    ])
      expect(html).toContain(`<dt>${label}</dt><dd>${line}</dd>`);
    expect(html).not.toContain(' open');
  });

  it('is one card of rows, each row at least 44 px, on tokens only', () => {
    const css = source('app/account/companies/company-list-v18.css');
    expect(css).toContain('border-radius: var(--radius-card-v18);');
    expect(css).toMatch(/\.co18-link \{[^}]*min-height: 44px;/s);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|text-transform/);
    expect(source('app/account/companies/company-table.css')).not.toContain('ux-co-table-v18');
  });
});

describe('the page', () => {
  it('on, the canvas title and the one lead; the role filter, the quiet line and the profiles link are gone', () => {
    const page = source('app/account/companies/page.tsx');
    expect(page).toContain("title={v18 ? v18CompanyWords.title : 'Your approved companies'}");
    expect(page).toMatch(
      /helper: v18 \? \(\s*v18CompanyWords\.lead\s*\) : customerOrganisationProfilesEnabled\(\)/,
    );
    expect(page).toContain('!v18 && customerOrganisationProfilesEnabled() ? (');
    const words = source('lib/ux/account-v18-words.ts');
    expect(words).toContain("title: 'Companies',");
    expect(words).toContain(
      "lead: 'Companies from reports the Corridra team delivered. They appear once a report has been reviewed.',",
    );
    expect(words).toContain("emptyTitle: 'No companies yet',");
    expect(words).toContain(
      "emptyLine: 'Companies appear here once the Corridra team has delivered a report to you.',",
    );
    expect(words).toContain("loadError: 'We could not load your companies. Try again.',");
    const portfolio = source('app/account/companies/company-portfolio.tsx');
    expect(portfolio).not.toContain('CompanyRoleBar');
    expect(portfolio).not.toContain('anyCompanyRole');
    expect(portfolio).not.toContain('A company appears here once a report that names it');
  });

  it('off, the earlier table and words: three columns, no role, no filter, no card of rows', () => {
    const portfolio = source('app/account/companies/company-portfolio.tsx');
    expect(portfolio).toContain('{shown.length > 0 && v18 && (');
    expect(portfolio).toContain('{shown.length > 0 && !v18 && (');
    expect(portfolio).toContain(
      '{!v18 && (\n        <p>\n          Only approved report information',
    );
    const old = portfolio.slice(portfolio.indexOf('{shown.length > 0 && !v18 && ('));
    const table = old.slice(0, old.indexOf('</table>'));
    expect(table).toContain('<th scope="col">Company</th>');
    expect(table).toContain('<th scope="col">Country</th>');
    expect(table).toContain('<th scope="col">Approved Reports</th>');
    expect(table).toContain('<th scope="row">{company.contexts[0].company}</th>');
    expect(table).not.toContain('/account/companies/');
    expectNoForbidden(table, earlierColumnsOnly);
  });

  it('the empty state has its title and its one sentence and no profiles action, and is drawn by the page as its own words when the switch is "false"', async () => {
    const portfolio = source('app/account/companies/company-portfolio.tsx');
    expect(portfolio).toContain('<strong>{v18CompanyWords.emptyTitle}</strong>');
    expect(portfolio).toContain('<p>{v18CompanyWords.emptyLine}</p>');
    const { uxSwitchOn } = await load('lib/ux-switches.ts');
    const before = process.env.CORRIDRA_UX_ACCOUNT_V18;
    process.env.CORRIDRA_UX_ACCOUNT_V18 = 'false';
    expect(uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')).toBe(false);
    if (before === undefined) delete process.env.CORRIDRA_UX_ACCOUNT_V18;
    else process.env.CORRIDRA_UX_ACCOUNT_V18 = before;
    expect(uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')).toBe(true);
  });
});
