import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

// Customer account v18 header (canvas, owner 3 Dec 2026): Acting for, Search, New and the avatar. The bell, the Help menu,
// the language code and Listen are not in the header; each is a card or a row in More. With the switch at "false" the
// header is exactly the earlier one. The children are stubs, so this pins which pieces the header draws and in what order.
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  type: unknown,
  props?: unknown,
  ...children: unknown[]
) => unknown;
const render = web('react-dom/server').renderToStaticMarkup as (element: unknown) => string;

const stub = (name: string) => () => createElement('span', { 'data-stub': name });
vi.mock('../../apps/web/node_modules/next/navigation', () => ({
  usePathname: () => '/account',
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}));
vi.mock('../../apps/web/components/ux/acting-for-menu', () => ({ ActingForMenu: stub('acting') }));
vi.mock('../../apps/web/components/ux/customer-search', () => ({ CustomerSearch: stub('search') }));
vi.mock('../../apps/web/components/ux/customer-rail', () => ({ NewRequestLink: stub('new') }));
vi.mock('../../apps/web/components/ux/top-bar', () => ({ TopBarTools: stub('language') }));
vi.mock('../../apps/web/components/ux/utility-menus', () => ({
  AvatarMenu: stub('avatar'),
  HelpMenu: stub('help'),
  NotificationsPanel: stub('bell'),
  useCustomerHelpGroups: () => [],
}));

const stubs = (html: string) => [...html.matchAll(/data-stub="(\w+)"/g)].map((m) => m[1]);
// A variable path keeps the type checker from resolving the .tsx file (it is loaded by vitest at run time).
const headerPath = '../../apps/web/components/ux/customer-header.tsx';
const load = async () =>
  (await import(/* @vite-ignore */ headerPath)) as {
    CustomerBar: (props: Record<string, unknown>) => unknown;
  };

describe('the customer header', () => {
  it('is Acting for, Search, New and the avatar with account v18 on: no bell, Help or language', async () => {
    const { CustomerBar } = await load();
    const html = render(createElement(CustomerBar, { notifications: true, accountV18: true }));
    expect(stubs(html)).toEqual(['acting', 'search', 'new', 'avatar']);
    expect(html).not.toContain('ux-bar-topbar');
  });

  it('is exactly the earlier header with the switch at "false": language, bell and Help are back', async () => {
    const { CustomerBar } = await load();
    const html = render(createElement(CustomerBar, { notifications: true }));
    expect(stubs(html)).toEqual(['acting', 'search', 'new', 'language', 'bell', 'help', 'avatar']);
    expect(html).toContain('ux-bar-topbar');
    // Notifications off: the bell stays out as it always did.
    expect(stubs(render(createElement(CustomerBar, { notifications: false })))).toEqual([
      'acting',
      'search',
      'new',
      'language',
      'help',
      'avatar',
    ]);
  });

  it('is told by the server, so the header never flashes the old menus before the page marks itself v18', () => {
    const read = (path: string) => readFileSync(resolve('apps/web', path), 'utf8');
    expect(read('app/layout.tsx')).toContain(
      "{...(uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18') ? { accountV18: true } : {})}",
    );
    expect(read('components/ux/shell-header.tsx')).toContain(
      '{...(accountV18 ? { accountV18 } : {})}',
    );
    expect(read('components/ux/app-header.tsx')).toContain("'data-account': 'v18'");
  });
});

describe('Language and Help are in More', () => {
  const cards = readFileSync(resolve('apps/web/app/account/more-cards-v18.tsx'), 'utf8');
  it('holds the language, the text size, Stronger Colours and Less Movement on the Language and Reading card', () => {
    for (const control of ['<TextSizeRow', '<ContrastRow', '<LessMovementRow', '<LanguageButton'])
      expect(cards).toContain(control);
  });
  it('lists the help rows from the one help model, and the unread count from the same endpoint the bell used', () => {
    expect(cards).toContain('useCustomerHelpGroups(whatsappHref)');
    expect(cards).toContain('/api/customer-inbox?count=1');
    // No number is shown until one is read, and none when it is zero.
    expect(cards).toContain('if (!unread) return null;');
  });
});
