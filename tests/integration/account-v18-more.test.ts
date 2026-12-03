import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

// Customer account v18 More (gap spec 14; canvas artboard 11; owner, 29 Nov 2026): the canvas title and helper, six
// whole-card links in a grid (Help and Support, Notifications, Account and Privacy, Language and Reading, All Tools,
// Delegation Templates and Series), each with one line that says only what its page holds, and no My Businesses or Plan and
// Invoices rows (they are in the sidebar's Business group). A card whose page is off is not drawn. The account settings
// stay below. With CORRIDRA_UX_ACCOUNT_V18 at "false" the view has no cards and keeps its title.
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
const load = async (path: string) => await import(/* @vite-ignore */ `../../apps/web/${path}`);
const source = (path: string) => readFileSync(resolve('apps/web', path), 'utf8');

const everything = {
  problemReports: true,
  whatsapp: true,
  notifications: true,
  programmes: true,
  allTools: true,
};

describe('the cards', () => {
  it('are the six of the canvas, in its order, each opening a page that exists', async () => {
    const { moreCardList } = await load('lib/ux/more-cards.ts');
    const cards = moreCardList(everything);
    expect(cards.map((c: { title: string }) => c.title)).toEqual([
      'Help and Support',
      'Notifications',
      'Account and Privacy',
      'Language and Reading',
      'All Tools',
      'Delegation Templates and Series',
    ]);
    expect(cards.map((c: { href?: string }) => c.href)).toEqual([
      '/account/problem-reports',
      '/account/notifications',
      '#account-settings',
      undefined,
      '/account/all-tools',
      '/account/delegations/organise',
    ]);
  });

  it('does not list My Businesses or Plan and Invoices: the sidebar holds them', async () => {
    const { moreCardList } = await load('lib/ux/more-cards.ts');
    const words = JSON.stringify(moreCardList(everything));
    expect(words).not.toMatch(
      /My Businesses|Plan and Invoices|\/account\/businesses|\/account\/billing/,
    );
    const page = source('app/account/page.tsx');
    expect(page).not.toContain('Your team, company profile and plan.');
    expect(page).not.toContain('Your plan and the invoices for it.');
  });

  it('help goes to How It Works until problem reports are installed, and names only what is offered', async () => {
    const { moreCardList, helpLine } = await load('lib/ux/more-cards.ts');
    const none = moreCardList({ ...everything, problemReports: false, whatsapp: false })[0];
    expect(none.href).toBe('/how-it-works');
    expect(none.line).toBe('See how Corridra works.');
    expect(helpLine({ problemReports: true, whatsapp: false })).toBe(
      'See how Corridra works, report a problem.',
    );
    expect(helpLine({ problemReports: true, whatsapp: true })).toBe(
      'See how Corridra works, report a problem or chat on WhatsApp.',
    );
    expect(helpLine({ problemReports: false, whatsapp: true })).toBe(
      'See how Corridra works, chat on WhatsApp.',
    );
  });

  it('leave out a card whose page is off, never a link that goes nowhere', async () => {
    const { moreCardList } = await load('lib/ux/more-cards.ts');
    const ids = (over: Record<string, boolean>) =>
      moreCardList({ ...everything, ...over }).map((c: { id: string }) => c.id);
    expect(ids({ notifications: false })).not.toContain('notifications');
    expect(ids({ allTools: false })).not.toContain('all-tools');
    expect(ids({ programmes: false })).not.toContain('templates');
    expect(ids({ notifications: false, allTools: false, programmes: false })).toEqual([
      'help',
      'account',
      'language',
    ]);
  });

  it('say only what the pages hold: the notifications line matches its form, the account line says not yet', async () => {
    const { moreCardList } = await load('lib/ux/more-cards.ts');
    const [, notifications, account] = moreCardList(everything);
    const form = source('app/account/notifications/notifications-form.tsx');
    expect(form).toContain('One email a day');
    expect(form).toContain('Quiet hours');
    expect(form).toContain('Account security messages and request receipts are');
    expect(notifications.line).toBe(
      'Email choices, one email a day and quiet hours. Account security messages and request receipts are separate and can still be sent.',
    );
    // No claim the form does not make.
    expect(notifications.line).not.toMatch(/decision notices always arrive/i);
    expect(account.line).toContain(
      'Changing your email and exporting your data are not available yet.',
    );
    // Templates and series are in the programme room, which the card links to through Organise.
    expect(source('app/account/delegations/programme-templates.tsx')).toContain('emplate');
    expect(source('app/account/delegations/programme-series.tsx')).toContain('series');
  });

  it('write no em or en dash', async () => {
    const { moreCardList } = await load('lib/ux/more-cards.ts');
    expect(JSON.stringify(moreCardList(everything))).not.toMatch(/[–—]/);
    for (const path of [
      'lib/ux/more-cards.ts',
      'app/account/more-cards-v18.tsx',
      'app/account/more-v18.css',
    ])
      expect(source(path), path).not.toMatch(/[–—]/);
  });
});

describe('the card grid', () => {
  it('draws link cards as whole-card links and Language and Reading as its two controls', async () => {
    const { MoreCards } = await load('app/account/more-cards-v18.tsx');
    const { moreCardList } = await load('lib/ux/more-cards.ts');
    const html = render(createElement(MoreCards, { cards: moreCardList(everything) }));
    expect(html).toContain('<nav aria-label="More">');
    const cardsOnly = html.slice(0, html.indexOf('more18-help'));
    expect(cardsOnly.match(/<a class="more18-card"/g)).toHaveLength(5);
    expect(html).toContain('href="#account-settings"');
    expect(html).toContain('Language and Reading');
    // With one language offered there is no language sheet to open: the card says so and holds the reading controls.
    expect(html).toContain('Choose the text size, the colours and the movement.');
    expect(html).toContain('Text Size');
    expect(html).toContain('Stronger Colours');
    expect(html).toContain('Less Movement');
  });

  it('puts what the header Help menu offered under the cards, honest where a row is not available', async () => {
    const { MoreCards } = await load('app/account/more-cards-v18.tsx');
    const { moreCardList } = await load('lib/ux/more-cards.ts');
    const html = render(createElement(MoreCards, { cards: moreCardList(everything) }));
    const help = html.slice(html.indexOf('more18-help'));
    expect(help).toContain('aria-label="Get Help"');
    expect(help).toContain('href="/how-it-works"');
    expect(help).toContain('href="/trust"');
    expect(help).toContain('href="/privacy"');
    // No WhatsApp number is given and the problem report module is not installed here: plain text, not links.
    expect(help).toMatch(/Chat on WhatsApp<\/strong><span class="more18-line">Coming soon/);
    expect(help).toMatch(/Report a Problem<\/strong><span class="more18-line">Coming soon/);
    expect(help).not.toMatch(/href="[^"]*(wa\.me|problem-reports)/);
    const withNumber = render(
      createElement(MoreCards, {
        cards: moreCardList(everything),
        whatsappHref: 'https://wa.me/15550100',
      }),
    );
    expect(withNumber).toContain('href="https://wa.me/15550100"');
    expect(withNumber).toContain('target="_blank"');
    // The unread count is read in the browser, so the server markup carries no number on the Notifications card.
    expect(html).not.toContain('more18-badge');
  });

  it('is one column below 64rem of content width and three from it', () => {
    const css = source('app/account/more-v18.css');
    expect(css).toContain('container: more18 / inline-size');
    expect(css).toMatch(
      /@container more18 \(min-width: 64rem\)[^}]*\{[^}]*repeat\(3, minmax\(0, 1fr\)\)/s,
    );
    expect(css).toMatch(/\.more18-cards \{[^}]*grid-template-columns: minmax\(0, 1fr\)/s);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|text-transform/);
  });
});

describe('the page on and off', () => {
  const page = source('app/account/page.tsx');

  it('has the canvas title and helper only on v18', async () => {
    const copy = await load('app/account/frame-copy.ts');
    expect(copy.moreTitle).toBe('More.');
    expect(copy.moreHelper).toBe('Everything else, in one place.');
    expect(page).toContain(
      'v18 && view === moreView\n        ? { ...headings.more, title: moreTitle }',
    );
    expect(page).toContain('? { helper: moreHelper }');
    // Off, the view keeps the title it had.
    expect(page).toContain("more: { eyebrow: 'ACCOUNT', title: 'Your account and settings.' },");
  });

  it('draws the cards, and reads what they need, only behind the v18 switch', () => {
    expect(page).toContain('v18 && view === moreView\n      ? moreCardList({');
    expect(page).toMatch(
      /\{uxSwitchOn\('CORRIDRA_UX_ACCOUNT_V18'\) && \(\s*(?:\/\/[^\n]*\n\s*)?<div className="more18-wrap">\s*<MoreCards\s+cards=\{moreCards\}/,
    );
    expect(page.match(/<MoreCards/g)).toHaveLength(1);
  });

  it('keeps the account settings below the cards, with an anchor for Account and Privacy', () => {
    const cards = page.indexOf('<MoreCards');
    const anchor = page.indexOf('id="account-settings"');
    const settings = page.indexOf('<AccountSettings');
    expect(cards).toBeGreaterThan(0);
    expect(anchor).toBeGreaterThan(cards);
    expect(settings).toBeGreaterThan(anchor);
  });
});
