import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

// Customer account v18 More (canvas, owner, 5 Dec 2026): five cards of rows under h2 headings (Your business, You,
// Preferences, Privacy and data, Help), then Sign Out as a card of its own. Nothing is listed twice: Stronger Colours and Less
// Movement are gone by owner direction, the footer keeps How we label facts and the privacy and request notice, and the old
// tab block under Sign Out is not drawn. A row whose page is off is not drawn. With CORRIDRA_UX_ACCOUNT_V18 at "false" the
// view has no cards and keeps its title and its tabs.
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
vi.doMock(web.resolve('next/navigation'), () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/',
}));
const load = async (path: string) => await import(/* @vite-ignore */ `../../apps/web/${path}`);
const source = (path: string) => readFileSync(resolve('apps/web', path), 'utf8');

const everything = {
  businesses: true,
  billing: true,
  programmes: true,
  notifications: true,
  allTools: true,
};

type Row = { kind: string; id: string; label?: string; href?: string; value?: string };
type Group = { id: string; title: string; rows: Row[] };

describe('the groups', () => {
  it('are the five canvas groups in order, with the canvas row words', async () => {
    const { moreGroups } = await load('lib/ux/more-cards.ts');
    const groups = moreGroups(everything) as Group[];
    expect(groups.map((g) => [g.id, g.title])).toEqual([
      ['business', 'Your business'],
      ['you', 'You'],
      ['preferences', 'Preferences'],
      ['privacy', 'Privacy and data'],
      ['help', 'Help'],
    ]);
    expect(groups[0]!.rows.map((r) => [r.label, r.href])).toEqual([
      ['My businesses', '/account/businesses'],
      ['Plan and invoices', '/account/billing'],
      ['Delegation Templates and Series', '/account/delegations/organise'],
    ]);
    expect(groups[1]!.rows.map((r) => [r.label, r.href])).toEqual([
      ['Reset your password', '/forgot-password'],
    ]);
    const preferences = groups[2]!.rows;
    expect(preferences.map((r) => r.kind)).toEqual(['language', 'reading', 'link']);
    expect(preferences[2]).toMatchObject({
      label: 'Email choices',
      href: '/account/notifications',
      unread: true,
    });
    expect(groups[3]!.rows.map((r) => [r.label, r.href])).toEqual([['Privacy notice', '/privacy']]);
    // The rest of Help comes from the one help model on the page.
    expect(groups[4]!.rows.map((r) => [r.label, r.href])).toEqual([
      ['All Tools', '/account/all-tools'],
    ]);
  });

  it('leave out a row whose page is off, never a link that goes nowhere', async () => {
    const { moreGroups } = await load('lib/ux/more-cards.ts');
    const ids = (over: Record<string, boolean>) =>
      (moreGroups({ ...everything, ...over }) as Group[]).flatMap((g) => g.rows.map((r) => r.id));
    expect(ids({ businesses: false })).not.toContain('businesses');
    expect(ids({ billing: false })).not.toContain('billing');
    expect(ids({ programmes: false })).not.toContain('templates');
    expect(ids({ notifications: false })).not.toContain('notifications');
    expect(ids({ allTools: false })).not.toContain('all-tools');
    expect(
      ids({
        businesses: false,
        billing: false,
        programmes: false,
        notifications: false,
        allTools: false,
      }),
    ).toEqual(['password', 'language', 'reading', 'privacy']);
  });

  it('write no em or en dash', async () => {
    const { moreGroups } = await load('lib/ux/more-cards.ts');
    expect(JSON.stringify(moreGroups(everything))).not.toMatch(/[–—]/);
    for (const path of [
      'lib/ux/more-cards.ts',
      'app/account/more-cards-v18.tsx',
      'app/account/more-v18.css',
    ])
      expect(source(path), path).not.toMatch(/[–—]/);
  });
});

describe('the cards', () => {
  const draw = async (over: Record<string, unknown> = {}) => {
    const { MoreCards } = await load('app/account/more-cards-v18.tsx');
    const { moreGroups } = await load('lib/ux/more-cards.ts');
    return render(createElement(MoreCards, { groups: moreGroups(everything), ...over }));
  };

  it('draws h2 group headings and one whole-row link per page, with the canvas labels', async () => {
    const html = await draw();
    expect(html).toContain('<nav aria-label="More">');
    for (const heading of ['Your business', 'You', 'Preferences', 'Privacy and data', 'Help'])
      expect(html).toMatch(
        new RegExp(`<h2 id="more18-[a-z]+" class="more18-h2" lang="en">${heading}</h2>`),
      );
    expect(html).toContain('href="/account/businesses"');
    expect(html).toContain('href="/account/billing"');
    expect(html).toContain('href="/forgot-password"');
    expect(html).toContain('href="/account/notifications"');
    expect(html).toContain('Email choices');
    expect(html).not.toContain('Profile and sign-in');
    expect(html).toMatch(/<a [^>]*class="more18-row"[^>]*>/);
    expect(html).toMatch(/more18-label">My businesses<\/span>.*more18-chev/s);
  });

  it('holds the blocks the page gives inside You and Privacy and data, and the footer note', async () => {
    const html = await draw({
      youBlock: createElement('p', null, 'PROFILE-BLOCK'),
      privacyBlock: createElement('p', null, 'PRIVACY-BLOCK'),
    });
    const at = (id: string) => html.indexOf(`id="more18-${id}"`);
    expect(html.indexOf('PROFILE-BLOCK')).toBeGreaterThan(at('you'));
    expect(html.indexOf('PROFILE-BLOCK')).toBeLessThan(at('preferences'));
    expect(html.indexOf('PRIVACY-BLOCK')).toBeGreaterThan(at('privacy'));
    expect(html.indexOf('PRIVACY-BLOCK')).toBeLessThan(at('help'));
    // The profile block already says the email is verified and the details are self-declared, so no note repeats it.
    expect(html).not.toContain('That does not verify your company');
    expect(html).toContain('stay in the footer');
  });

  it('keeps Language and Text Size in Preferences, and has no Stronger Colours or Less Movement', async () => {
    const html = await draw();
    const preferences = html.slice(
      html.indexOf('id="more18-preferences"'),
      html.indexOf('id="more18-privacy"'),
    );
    expect(preferences).toContain('>Language</span>');
    expect(preferences).toContain('English');
    expect(preferences).toContain('Text Size');
    expect(html).not.toContain('Stronger Colours');
    expect(html).not.toContain('Less Movement');
    const cards = source('app/account/more-cards-v18.tsx');
    for (const control of ['<TextSizeRow', '<LanguageButton']) expect(cards).toContain(control);
    expect(cards).not.toContain('<ContrastRow');
    expect(cards).not.toContain('<LessMovementRow');
  });

  it('puts what the header Help menu offered in Help once, honest where a row is not available', async () => {
    const html = await draw();
    const help = html.slice(html.indexOf('id="more18-help"'));
    expect(help).toContain('href="/how-it-works"');
    expect(help).toContain('href="/account/all-tools"');
    expect(help).toContain('Corridra Website');
    // The footer carries these two, so Help does not list them again.
    expect(help).not.toContain('How We Label Facts');
    expect(help).not.toContain('Privacy and request notice');
    expect(help).not.toContain('href="/trust"');
    // All Tools comes before the website row.
    expect(help.indexOf('All Tools')).toBeLessThan(help.indexOf('Corridra Website'));
    // No WhatsApp number is given and the problem report module is not installed here: plain text, not links.
    expect(help).toMatch(/Help on WhatsApp<\/span><span class="more18-value">Coming soon/);
    expect(help).toMatch(/Report a Problem<\/span><span class="more18-value">Coming soon/);
    expect(help).not.toMatch(/href="[^"]*(wa\.me|problem-reports)/);
    const withNumber = await draw({ whatsappHref: 'https://wa.me/15550100' });
    expect(withNumber).toContain('href="https://wa.me/15550100"');
    expect(withNumber).toContain('target="_blank"');
    expect(withNumber).toContain('Help on WhatsApp');
    // The unread count is read in the browser, so the server markup carries no number on the Email choices row.
    expect(html).not.toContain('more18-badge');
  });

  it('draws Sign Out as a card of its own, in the danger colour, outside the navigation', async () => {
    const html = await draw();
    const signOut = html.slice(html.indexOf('more18-signout'));
    expect(signOut).toContain('>Sign Out<');
    expect(signOut).toContain('type="button"');
    expect(html.indexOf('</nav>')).toBeLessThan(html.indexOf('more18-signout'));
    const css = source('app/account/more-v18.css');
    expect(css).toMatch(/\.more18-signout \.more18-row \{\s*color: var\(--critical\);/);
  });

  it('reads the unread count from the endpoint the bell used, and shows no number until one is read', () => {
    const cards = source('app/account/more-cards-v18.tsx');
    expect(cards).toContain('/api/customer-inbox?count=1');
    expect(cards).toContain('if (!unread) return null;');
  });

  it('is a column of at most 760 px with 60 px rows, on tokens only', () => {
    const css = source('app/account/more-v18.css');
    expect(css).toContain('max-width: var(--more-max-v18);');
    expect(css).toContain('min-height: var(--more-row-h-v18);');
    expect(css).toContain('border-radius: var(--radius-card-v18);');
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|text-transform/);
    const tokens = source('app/globals.css');
    expect(tokens).toContain('--more-max-v18: 47.5rem;');
    expect(tokens).toContain('--more-row-h-v18: 3.75rem;');
  });
});

describe('the page on and off', () => {
  const page = source('app/account/page.tsx');

  it('has the canvas title and no lead only on v18', () => {
    expect(source('lib/ux/account-v18-words.ts')).toContain("title: 'More',");
    expect(page).toContain(
      'v18 && view === moreView\n        ? { ...headings.more, title: v18MoreWords.title }',
    );
    expect(page).toContain('v18 && view === moreView\n            ? undefined');
    // Off, the view keeps the title it had.
    expect(page).toContain("more: { eyebrow: 'ACCOUNT', title: 'Your account and settings.' },");
  });

  it('draws the cards, and reads what they need, only behind the v18 switch', () => {
    expect(page).toContain('v18 && view === moreView\n      ? moreGroups({');
    expect(page).toMatch(
      /\{uxSwitchOn\('CORRIDRA_UX_ACCOUNT_V18'\) && \(\s*(?:\/\/[^\n]*\n\s*)*<div className="more18-wrap">\s*<MoreCards\s+groups=\{moreGroupRows\}/,
    );
    expect(page.match(/<MoreCards/g)).toHaveLength(1);
  });

  it('gives the profile, this device and closing the account to the cards, and draws no tab block on v18', () => {
    const cards = page.indexOf('<MoreCards');
    const settings = page.indexOf('<AccountSettings');
    expect(cards).toBeGreaterThan(0);
    expect(settings).toBeGreaterThan(cards);
    expect(page.slice(cards, settings)).toContain('<PersonalProfile');
    expect(page.slice(cards, settings)).toContain('<ThisDevice />');
    expect(page.slice(cards, settings)).toContain('<AccountClosure subject');
    expect(page.slice(cards, settings)).toContain('Data export is not available yet.');
    expect(page.slice(cards, settings)).toContain('<OperatorInvitationHint');
    expect(page).toMatch(
      /\{!uxSwitchOn\('CORRIDRA_UX_ACCOUNT_V18'\) && \(\s*<>\s*<AccountSettings/,
    );
  });
});
