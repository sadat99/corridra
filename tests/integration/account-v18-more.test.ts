import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

// Customer account v18 More (canvas, owner, 3 Dec 2026, "exactly that"): three cards of rows under h2 headings (Business,
// Account, Help), each row an icon, a label, a quiet value and a chevron, then Sign Out as a card of its own in the danger
// colour. Everything the removed bell, Help menu and language menu offered stays in Account and Help (Notifications with the
// unread count, Language, Text Size, Stronger Colours, Less Movement, How It Works, How We Label Facts, WhatsApp, Report a
// Problem, the privacy notice). A row whose page is off is not drawn. The account settings stay below. With
// CORRIDRA_UX_ACCOUNT_V18 at "false" the view has no cards and keeps its title.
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
  it('are Business, Account and Help in the canvas order, with the canvas row words', async () => {
    const { moreGroups } = await load('lib/ux/more-cards.ts');
    const groups = moreGroups(everything) as Group[];
    expect(groups.map((g) => [g.id, g.title])).toEqual([
      ['business', 'Business'],
      ['account', 'Account'],
      ['help', 'Help'],
    ]);
    const business = groups[0]!.rows;
    expect(business.map((r) => [r.label, r.href])).toEqual([
      ['My businesses', '/account/businesses'],
      ['Plan and invoices', '/account/billing'],
      ['Delegation Templates and Series', '/account/delegations/organise'],
    ]);
    const account = groups[1]!.rows;
    expect(account.map((r) => r.kind)).toEqual(['link', 'language', 'reading', 'link', 'link']);
    expect(account[0]).toMatchObject({ label: 'Profile and sign-in', href: '#account-settings' });
    expect(account[1]).toMatchObject({ kind: 'language', label: 'Language' });
    // One row for the bell's count and the email choices page: both the canvas and the capability are kept.
    expect(account[3]).toMatchObject({
      label: 'Notifications',
      value: 'Email choices',
      href: '/account/notifications',
      unread: true,
    });
    expect(account[4]).toMatchObject({ label: 'All Tools', href: '/account/all-tools' });
    // The help rows come from the one help model on the page, so none are listed here.
    expect(groups[2]!.rows).toEqual([]);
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
    ).toEqual(['account', 'language', 'reading']);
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
    for (const heading of ['Business', 'Account', 'Help'])
      expect(html).toMatch(
        new RegExp(`<h2 id="more18-[a-z]+" class="more18-h2" lang="en">${heading}</h2>`),
      );
    expect(html).toContain('href="/account/businesses"');
    expect(html).toContain('href="/account/billing"');
    expect(html).toContain('href="#account-settings"');
    expect(html).toContain('href="/account/notifications"');
    expect(html).toContain('Profile and sign-in');
    expect(html).toContain('Email choices');
    expect(html).toMatch(/<a [^>]*class="more18-row"[^>]*>/);
    // Each link row has an icon, a label and a chevron.
    expect(html).toMatch(/more18-label">My businesses<\/span>.*more18-chev/s);
  });

  it('keeps Language and the three reading choices as controls in Account', async () => {
    const html = await draw();
    const account = html.slice(
      html.indexOf('id="more18-account"'),
      html.indexOf('id="more18-help"'),
    );
    // With one language offered there is no sheet to open: the row says the language it is in.
    expect(account).toContain('>Language</span>');
    expect(account).toContain('English');
    expect(account).toContain('Text Size');
    expect(account).toContain('Stronger Colours');
    expect(account).toContain('Less Movement');
    const cards = source('app/account/more-cards-v18.tsx');
    for (const control of ['<TextSizeRow', '<ContrastRow', '<LessMovementRow', '<LanguageButton'])
      expect(cards).toContain(control);
  });

  it('puts what the header Help menu offered in Help, honest where a row is not available', async () => {
    const html = await draw();
    const help = html.slice(html.indexOf('id="more18-help"'));
    expect(help).toContain('href="/how-it-works"');
    expect(help).toContain('How We Label Facts');
    expect(help).toContain('href="/trust"');
    expect(help).toContain('Privacy and request notice');
    expect(help).toContain('href="/privacy"');
    expect(help).toContain('Corridra Website');
    // No WhatsApp number is given and the problem report module is not installed here: plain text, not links.
    expect(help).toMatch(/Help on WhatsApp<\/span><span class="more18-value">Coming soon/);
    expect(help).toMatch(/Report a Problem<\/span><span class="more18-value">Coming soon/);
    expect(help).not.toMatch(/href="[^"]*(wa\.me|problem-reports)/);
    const withNumber = await draw({ whatsappHref: 'https://wa.me/15550100' });
    expect(withNumber).toContain('href="https://wa.me/15550100"');
    expect(withNumber).toContain('target="_blank"');
    expect(withNumber).toContain('Help on WhatsApp');
    // The unread count is read in the browser, so the server markup carries no number on the Notifications row.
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
      /\{uxSwitchOn\('CORRIDRA_UX_ACCOUNT_V18'\) && \(\s*(?:\/\/[^\n]*\n\s*)?<div className="more18-wrap">\s*<MoreCards\s+groups=\{moreGroupRows\}/,
    );
    expect(page.match(/<MoreCards/g)).toHaveLength(1);
  });

  it('keeps the account settings below the cards, with an anchor for Profile and sign-in', () => {
    const cards = page.indexOf('<MoreCards');
    const anchor = page.indexOf('id="account-settings"');
    const settings = page.indexOf('<AccountSettings');
    expect(cards).toBeGreaterThan(0);
    expect(anchor).toBeGreaterThan(cards);
    expect(settings).toBeGreaterThan(anchor);
  });
});
