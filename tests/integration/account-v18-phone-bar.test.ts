import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Customer account v18 phone bottom bar (gap spec 15; canvas artboard 12; owner, 29 Nov 2026, relayed via G77, not first
// hand): below 1024 px the five places are a bar at the bottom edge instead of the drawer, only with
// CORRIDRA_UX_ACCOUNT_V18 on and journey modes off. Each item is a real link with its icon and word and aria-current on
// the current place; there is one navigation landmark at each width; the Quick button rides above the bar; the page and
// the footer keep room for it and the safe area. With the switch at "false", or with journey modes on, the drawer is as
// it was and no bar is drawn.
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  type: unknown,
  props?: unknown,
  ...children: unknown[]
) => unknown;
const render = web('react-dom/server').renderToStaticMarkup as (element: unknown) => string;

let pathname = '/account';
vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    className,
    'aria-current': current,
  }: {
    children: unknown;
    href: string;
    className?: string;
    'aria-current'?: string;
  }) => createElement('a', { href, className, 'aria-current': current }, children as never),
}));
vi.mock('../../apps/web/node_modules/next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => pathname,
}));
// The pieces that read the session or the network are stubs; the frame, the bar and the shell's own wiring are real.
vi.mock('../../apps/web/components/ux/acting-for', () => ({ ActingFor: () => null }));
vi.mock('../../apps/web/components/ux/customer-bar-identity', () => ({
  CustomerBarIdentity: () => null,
}));
vi.mock('../../apps/web/components/ux/customer-bar-note', () => ({ CustomerBarNote: () => null }));
vi.mock('../../apps/web/components/ux/pocket-button', () => ({
  PocketButton: () => createElement('div', { className: 'ux-pocket' }),
}));
vi.mock('../../apps/web/components/ux/customer-rail', () => ({
  NewRequestLink: ({ className }: { className?: string }) =>
    createElement('a', { href: '/new-request-stub', className }, 'New Request'),
  CustomerRailTop: () => null,
  CustomerRailFoot: () => null,
  CustomerSideNav: ({ id, label }: { id: string; label: string }) =>
    createElement('nav', { id, 'aria-label': label, className: 'sidebar-stub' }),
}));
vi.mock('../../apps/web/lib/work-items/journey-counts-server', () => ({
  readJourneyCounts: () => Promise.resolve(null),
  readPocketSignals: () => Promise.resolve(null),
}));

const load = async (path: string) => await import(/* @vite-ignore */ `../../apps/web/${path}`);
const source = (path: string) => readFileSync(resolve('apps/web', path), 'utf8');

const keys = [
  'CORRIDRA_UX_ACCOUNT_V18',
  'CORRIDRA_UX_SHELLS_V2',
  'CORRIDRA_UX_JOURNEY_MODES',
  'CORRIDRA_UX_MOVE',
  'CORRIDRA_UX_NAV',
  'CORRIDRA_UX_POCKET',
] as const;
const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
afterEach(() => {
  for (const key of keys)
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  pathname = '/account';
});

async function shell(env: Partial<Record<(typeof keys)[number], string>>, tab = 'home') {
  for (const key of keys) delete process.env[key];
  process.env.CORRIDRA_UX_SHELLS_V2 = 'true';
  process.env.CORRIDRA_UX_POCKET = 'true';
  Object.assign(process.env, env);
  const { CustomerShell } = await load('components/customer-shell.tsx');
  return render(
    CustomerShell({ tab, title: 'Home', count: 3, children: createElement('p', null, 'Page') }),
  );
}
const anchors = (html: string) =>
  [...html.matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({
    href: /href="([^"]*)"/.exec(m[1]!)?.[1] ?? '',
    current: /aria-current="page"/.test(m[1]!),
    html: m[2]!,
    text: m[2]!
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  }));
const navWithNew = (html: string) =>
  html.match(/<nav class="ux-phone-bar"[\s\S]*?<\/nav>/)?.[0] ?? '';
// The five places only: the tablet rail's round New button is the nav's first link and is checked on its own.
const nav = (html: string) =>
  navWithNew(html).replace(/<a href="\/new-request-stub" class="ux-phone-bar-new">[^<]*<\/a>/, '');

describe('on: v18 with journey modes off', () => {
  it('draws the five places in the canvas order, each a link with icon and word, Home with its count', async () => {
    const html = await shell({});
    const bar = nav(html);
    expect(bar).toContain('aria-label="Main"');
    const links = anchors(bar);
    const words = links.map((l) => l.text);
    // Companies is in the five only where its module is on (it is off in this fixture); the order is fixed either way.
    expect(links.map((l) => l.href)).toEqual([
      '/account',
      '/account?view=work',
      '/account/delegation-hub',
      '/account?view=more',
    ]);
    expect(words).toEqual(['3 Home', 'My Work', 'Delegations', 'More']);
    for (const link of links) {
      expect(link.html, link.href).toContain('<svg');
      expect(link.html, link.href).toContain('ux-phone-bar-word');
    }
    // The count is hidden from assistive technology as the sidebar's is; the page says it in words.
    expect(bar).toContain('class="ux-phone-bar-count" aria-hidden="true">3<');
  });

  it('gives the frame narrow="tabs" and puts the bar after the page, with one landmark per width', async () => {
    const html = await shell({});
    expect(html).toContain('data-narrow="tabs"');
    expect(html.indexOf('class="ux-leftnav-page"')).toBeLessThan(html.indexOf('ux-phone-bar'));
    // The sidebar is still in the markup (it is the landmark from 1024 px); the stylesheet hides it below. Both are
    // named "Main" (owner, 3 Dec 2026), so there is one landmark of that name at every width.
    expect(html.match(/aria-label="Main"/g)).toHaveLength(2);
    expect(html).not.toContain('aria-label="Customer navigation"');
    const css = source('components/ux/left-nav.css');
    expect(css).toMatch(
      /@media \(max-width: 1023\.98px\) \{\s*\.ux-leftnav-frame\[data-narrow='tabs'\] \.ux-leftnav-rail \{\s*display: none;/,
    );
    const bar = source('components/ux/customer-phone-bar.css');
    expect(bar.split('@media')[0]).toContain('.ux-phone-bar {\n  display: none;');
    expect(bar).toContain('@media (max-width: 1023.98px)');
    expect(bar).not.toContain('min-width: 1024px');
  });

  it('marks the current place with aria-current and nothing else', async () => {
    for (const [tab, href] of [
      ['home', '/account'],
      ['work', '/account?view=work'],
      ['more', '/account?view=more'],
    ] as const) {
      const bar = nav(await shell({}, tab));
      expect(
        anchors(bar)
          .filter((l) => l.current)
          .map((l) => l.href),
        tab,
      ).toEqual([href]);
    }
  });

  it('keeps Delegations current on its pages and More current on My Businesses and Plan and Invoices', async () => {
    const { CustomerPhoneBar } = await load('components/ux/customer-phone-bar.tsx');
    const items = [
      { key: 'home', label: 'Home', href: '/account', icon: 'home' },
      { key: 'delegations', label: 'Delegations', href: '/account/delegation-hub', icon: 'trip' },
      { key: 'more', label: 'More', href: '/account?view=more', icon: 'more' },
    ];
    const current = (path: string, key: string) => {
      pathname = path;
      const html = render(createElement(CustomerPhoneBar, { label: 'x', items, current: key }));

      return anchors(html)
        .filter((l) => l.current)
        .map((l) => l.href);
    };
    expect(current('/account/delegations/organise', 'delegations')).toEqual([
      '/account/delegation-hub',
    ]);
    expect(current('/account/businesses', '')).toEqual(['/account?view=more']);
    expect(current('/account/billing', '')).toEqual(['/account?view=more']);
    expect(current('/account/companies', '')).toEqual([]);
  });

  it('adds no menu button to the header: the frame registers no drawer', () => {
    const frame = source('components/ux/left-nav.tsx');
    expect(frame).toContain("if (narrow === 'tabs') return;\n    return registerLeftNav(");
    expect(frame).toContain("{narrow === 'tabs' ? bar : null}");
  });

  it('draws My Businesses and Plan and Invoices as two real links under More, and nothing when none is given', async () => {
    const { MoreCards } = await load('app/account/more-cards-v18.tsx');
    const cards = [
      {
        id: 'help',
        title: 'Help and Support',
        line: 'See how Corridra works.',
        href: '/how-it-works',
      },
    ];
    const links = [
      { key: 'businesses', label: 'My Businesses', href: '/account/businesses' },
      { key: 'billing', label: 'Plan and Invoices', href: '/account/billing' },
    ];
    const withLinks = render(createElement(MoreCards, { cards, businessLinks: links }));
    expect(anchors(withLinks).map((l) => [l.href, l.text])).toEqual([
      ['/how-it-works', 'Help and Support See how Corridra works.'],
      // The Help rows that the header ? menu offered now sit under the cards (slice 2), one link each.
      ['/how-it-works', 'See How It Works'],
      ['/trust', 'How We Label Facts'],
      ['/', 'Corridra Website'],
      ['/privacy', 'Privacy Notice'],
      ['/account/businesses', 'My Businesses'],
      ['/account/billing', 'Plan and Invoices'],
    ]);
    expect(withLinks).toContain('class="more18-cards more18-business" aria-label="Business"');
    expect(render(createElement(MoreCards, { cards }))).not.toContain('more18-business');
  });

  it('puts the two Business links under More for phones only, and not where the sidebar holds them', () => {
    const page = source('app/account/page.tsx');
    expect(page).toContain('journeyModesOn()');
    expect(page).toMatch(
      /businessLinks=\{\s*journeyModesOn\(\)\s*\?\s*\[\]\s*:\s*customerBusinessLinks\(/,
    );
    const css = source('app/account/more-v18.css');
    expect(css).toMatch(/@media \(min-width: 1024px\) \{\s*\.more18-business \{\s*display: none;/);
  });
});

describe('the bar keeps its promises in the stylesheet', () => {
  const css = source('components/ux/customer-phone-bar.css');
  const rule = (selector: string) => {
    const start = css.indexOf(selector);
    expect(start, selector).toBeGreaterThan(-1);
    return css.slice(start, css.indexOf('}', start));
  };
  it('is fixed at the bottom edge above the safe area, below the Quick button and the sheets', () => {
    const bar = rule('  .ux-phone-bar {\n    display: block;');
    expect(bar).toContain('position: fixed');
    expect(bar).toContain('env(safe-area-inset-bottom, 0px)');
    const z = Number(/z-index: (\d+)/.exec(bar)?.[1]);
    expect(z).toBeGreaterThan(40);
    expect(z).toBeLessThan(82);
  });
  it('has 44 px targets, a visible focus ring and a clear current place', () => {
    const link = rule('  .ux-phone-bar a {');
    expect(link).toContain('min-width: 44px');
    expect(link).toContain('min-height: var(--phone-bar-h, 3.5rem)');
    expect(rule('  .ux-phone-bar a:focus-visible')).toContain('outline: 3px solid var(--focus)');
    expect(rule("  .ux-phone-bar a[aria-current='page']")).toContain('color: var(--brand)');
  });
  it('keeps the words at 12 px or more and lets them break rather than scroll the page sideways', () => {
    expect(rule('  .ux-phone-bar a {')).toContain('font-size: var(--text-xs)');
    expect(rule('  .ux-phone-bar-word')).toContain('overflow-wrap: anywhere');
    expect(rule('  .ux-phone-bar li {')).toContain('min-width: 0');
  });
  it('gives the page and the footer room for the bar and the safe area', () => {
    const room = rule('  .site-shell:has(.ux-phone-bar) {\n    padding-block-end');
    expect(room).toContain('var(--phone-bar-h, 3.5rem)');
    expect(room).toContain('env(safe-area-inset-bottom, 0px)');
  });
  it('raises the Quick button above the bar, so the two never overlap', () => {
    const pocket = rule('  .site-shell:has(.ux-phone-bar) .ux-pocket {');
    expect(pocket).toContain('var(--phone-bar-h, 3.5rem)');
    expect(pocket).toContain('env(safe-area-inset-bottom, 0px)');
    expect(pocket).toContain('var(--space-4)');
  });
  it('makes room only in a shell that draws the bar, never for any narrow="tabs" frame (the contributor frame uses it too)', () => {
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
    // Every selector that moves the page, the footer or the Quick button names the bar; none keys on the frame attribute.
    // Five: the bar's height, the room under the page, the Quick button, its panel and the tablet rail's start padding.
    expect(rules.match(/\.site-shell:has\(\.ux-phone-bar\)/g)).toHaveLength(5);
    // Mutant: the earlier selector (keyed on the frame attribute) is caught by the same check.
    const keysOnFrame = (text: string) => text.includes("[data-narrow='tabs']");
    expect(keysOnFrame(rules)).toBe(false);
    expect(
      keysOnFrame(rules.replaceAll('.ux-phone-bar)', ".ux-leftnav-frame[data-narrow='tabs'])")),
    ).toBe(true);
  });
  it('is drawn only below 1024 px and has no raw colour, px spacing or text-transform', () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|text-transform/);
    expect(css.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(
      /^\s*(?:padding|margin|gap)[\w-]*:\s*[^;]*\b[1-9]\d*px/m,
    );
  });
});

describe('the tablet rail (640 to 1023 px, canvas artboard 12, owner 3 Dec 2026)', () => {
  const css = source('components/ux/customer-phone-bar.css');
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
  it('starts the nav with the round New button, which the stylesheet shows only as the rail', async () => {
    const html = navWithNew(await shell({}));
    expect(html).toMatch(
      /^<nav class="ux-phone-bar"[^>]*><a href="\/new-request-stub" class="ux-phone-bar-new">/,
    );
    expect(rules).toMatch(/\.ux-phone-bar-new \{\s*display: none;/);
  });
  it('is a labelled rail of the token width at the start edge, full height, with no raw px', () => {
    expect(rules).toContain('@media (min-width: 640px) and (max-width: 1023.98px)');
    expect(rules).toContain('width: var(--rail-w-v18)');
    expect(rules).toContain('padding-inline-start: var(--rail-w-v18)');
    expect(rules).toContain('inset-block: 0');
    expect(rules).toContain('min-height: var(--rail-item-h-v18)');
    expect(rules).toContain('width: var(--rail-new-v18)');
    expect(rules).toContain('border-radius: 999px');
  });
  it('lays the bottom bar room out under 640 px only, so the rail has no bottom padding', () => {
    const phones = rules.slice(rules.indexOf('@media (max-width: 639.98px)'));
    expect(phones.slice(0, phones.indexOf('.ux-phone-bar-new'))).toContain('padding-block-end');
    expect(rules.slice(0, rules.indexOf('@media (max-width: 639.98px)'))).not.toContain(
      'padding-block-end: calc(',
    );
  });
  it('defines the v18 sizes once, as tokens, and the shell reads them', () => {
    const globals = source('app/globals.css');
    for (const token of [
      '--radius-card-v18',
      '--radius-row-v18',
      '--sidebar-w-v18',
      '--rail-w-v18',
      '--rail-item-h-v18',
      '--rail-new-v18',
      '--nav-row-h-v18',
      '--search-max-v18',
      '--page-max-v18',
    ])
      expect(globals.match(new RegExp(`${token}:`, 'g')), token).toHaveLength(1);
    expect(source('components/ux/customer-sidebar-v18.css')).toContain('var(--sidebar-w-v18)');
  });
});

describe('off: with CORRIDRA_UX_ACCOUNT_V18 at "false" or with journey modes on, the drawer is as it was', () => {
  it('v18 "false": no bar, drawer frame, no tabs mode', async () => {
    const html = await shell({ CORRIDRA_UX_ACCOUNT_V18: 'false' });
    expect(html).not.toContain('ux-phone-bar');
    expect(html).toContain('data-narrow="drawer"');
    expect(html).not.toContain('data-narrow="tabs"');
  });
  it('v18 is on only when the setting is not exactly "false"', async () => {
    expect(await shell({ CORRIDRA_UX_ACCOUNT_V18: 'FALSE' })).toContain('ux-phone-bar');
    expect(await shell({ CORRIDRA_UX_ACCOUNT_V18: 'true' })).toContain('ux-phone-bar');
  });
  it('journey modes on: the drawer stays and no bar is drawn', async () => {
    process.env.CORRIDRA_UX_MOVE = 'true';
    const { CustomerShell } = await load('components/customer-shell.tsx');
    for (const key of keys) delete process.env[key];
    Object.assign(process.env, {
      CORRIDRA_UX_SHELLS_V2: 'true',
      CORRIDRA_UX_MOVE: 'true',
      CORRIDRA_UX_JOURNEY_MODES: 'true',
    });
    // With the switch on the frame is read by a small async parent; its element carries the same props.
    const element = CustomerShell({ tab: 'home', title: 'Home', children: null }) as {
      type: { name: string };
    };
    expect(element.type.name).toBe('JourneyFrame');
    const shellSource = source('components/customer-shell.tsx');
    expect(shellSource).toContain('const phoneBar = v18 && !journeyModesOn();');
    expect(shellSource).toContain("narrow={phoneBar ? 'tabs' : 'drawer'}");
  });
  it('the Business links under More are not given with the switch off (the page draws no cards then)', () => {
    const page = source('app/account/page.tsx');
    const at = page.indexOf('<MoreCards');
    expect(page.slice(page.lastIndexOf('uxSwitchOn', at), at)).toContain(
      "uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')",
    );
  });
});
