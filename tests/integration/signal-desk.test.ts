import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, test, vi } from 'vitest';
import { translate } from '../../apps/web/lib/i18n/messages';
import { operatorSlugs, sectionForSlug } from '../../apps/web/lib/operator-urls';
import { workspaceSections } from '../../apps/web/lib/workspace-navigation';
import {
  allToolsFor,
  businessRowsFor,
  menuEntriesFor,
  menuEntryForAddress,
  menuEntryHref,
  menuEntryIsOwnPage,
  teamAccountLinks,
  type TeamPlaceId,
} from '../../apps/web/lib/ux/team-map';

// Team navigation as rendered (Navigation v1, docs/revamp/specs/navigation-v1.md; it replaced the
// Signal Desk map S-01 to S-04). The map and its rules are in team-navigation-map.test.ts; this file
// renders the sidebar and the second level and walks the links the way a person would. S-05 (widths,
// targets, accessibility) runs in the browser, tests/e2e/verification/ws-e/team-shell.spec.ts.
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  t: unknown,
  p?: unknown,
  ...c: unknown[]
) => unknown;
const renderToStaticMarkup = web('react-dom/server').renderToStaticMarkup as (e: unknown) => string;
let pathname = '/operator';

const sidebarPath = '../../apps/web/components/ux/team-sidebar';
const secondPath = '../../apps/web/components/ux/team-second-level';
const accountPath = '../../apps/web/components/ux/team-utility-menus';
const render = async (
  role: string | null,
  at = '/operator',
  locale = 'en',
  ownerPage = true,
  options: { urls?: boolean; hash?: string; sidebar?: Record<string, boolean> } = {},
) => {
  const urls = options.urls ?? true;
  pathname = at;
  vi.resetModules();
  // A static render reads the server snapshot; the address `#` part is read from the client snapshot, so a
  // store that returns a string (the hash) is answered from it and every other store from its server value.
  vi.stubGlobal('window', { location: { hash: options.hash ?? '', search: '' } });
  vi.doMock(web.resolve('react'), async (original) => {
    const react = await original<Record<string, unknown>>();
    return {
      ...react,
      useSyncExternalStore: (_subscribe: unknown, get: () => unknown, server: () => unknown) => {
        const value = get();
        return typeof value === 'string' ? value : server();
      },
    };
  });
  // The web app resolves its own copy of next, so the mocks name that copy.
  vi.doMock(web.resolve('next/navigation'), () => ({ usePathname: () => pathname }));
  vi.doMock(web.resolve('next/link'), () => ({
    default: ({ children, href, ...rest }: { children: unknown; href: string }) =>
      createElement('a', { href, ...rest }, children as never),
  }));
  vi.doMock('../../apps/web/lib/ux/team-context', async (original) => {
    const real = await original<Record<string, unknown>>();
    const context = { tenant: '', role };
    return { ...real, readTeamContext: () => context, readServerTeamContext: () => context };
  });
  // The avatar menu reads the section-address flag the frame publishes.
  vi.doMock('../../apps/web/lib/ux/team-flags', () => ({
    publishTeamFlags: () => undefined,
    subscribeTeamFlags: () => () => undefined,
    readTeamFlags: () => ({ urls }),
    readServerTeamFlags: () => ({ urls }),
  }));
  vi.doMock('../../apps/web/components/language-provider', () => ({
    useLanguage: () => ({
      locale,
      offered: [{ code: 'en' }, { code: 'bn' }],
      t: (key: Parameters<typeof translate>[1]) => translate(locale as 'en', key),
    }),
  }));
  const { TeamSidebar } = await import(/* @vite-ignore */ sidebarPath);
  const { TeamSecondLevel } = await import(/* @vite-ignore */ secondPath);
  const { TeamAccountMenu } = await import(/* @vite-ignore */ accountPath);
  const markup = {
    sidebar: renderToStaticMarkup(
      createElement(TeamSidebar, { urls, ownerPage, ...options.sidebar }),
    ),
    second: renderToStaticMarkup(createElement(TeamSecondLevel, { urls, ownerPage })),
    // The menu keeps its panel empty until it is opened, so the links it will render are listed from the model
    // it renders them from; the browser specs open the real menu.
    account: teamAccountLinks(role, urls)
      .map((link) => `<a href="${link.href}">${link.label}</a>`)
      .join(''),
    menu: renderToStaticMarkup(createElement(TeamAccountMenu)),
  };
  vi.unstubAllGlobals();
  return markup;
};
const hrefs = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!);
const roles = ['owner', 'admin', 'operator', 'reviewer', 'viewer'];

describe('NAV-04 the sidebar holds five rows, and Business leads to the pages under it (OV3-01)', () => {
  test('the words in order, with no group heading, no foot and no workspace words', async () => {
    const { sidebar } = await render('owner', '/operator', 'en', true, {
      sidebar: { programmeApplications: true },
    });
    const words = [...sidebar.matchAll(/<span>([^<]+)<\/span>/g)].map((m) => m[1]!);
    expect(words).toEqual(['Today', 'Commercial Work', 'Delegations', 'Network', 'Business']);
    expect(sidebar).not.toContain('ux-team-menu-heading');
    expect(sidebar).not.toContain('role="group"');
    expect(sidebar).not.toContain('Workspace');
    expect(sidebar).toContain('data-menu="staff"');
    expect(sidebar).not.toContain('<details');
  });
  test('every role sees Business and Missions; the pages under Business are on its landing, by role', async () => {
    for (const role of ['owner', 'admin', 'operator', 'reviewer', 'viewer', null]) {
      const { sidebar } = await render(role);
      expect(sidebar, String(role)).not.toContain('Routes and Settings');
      expect(sidebar).not.toContain('Team and Access');
      expect(hrefs(sidebar)).toEqual([
        '/operator',
        '/operator/missions',
        '/operator/research',
        '/operator/business',
      ]);
    }
    const titles = (role: string) => businessRowsFor(role, {}).map((row) => row.label);
    expect(titles('admin')).toContain('Routes and Settings');
    expect(titles('admin')).toContain('Team and Access');
    expect(titles('operator')).toEqual(['Money', 'Reports', 'System Status', 'All Tools']);
    expect(titles('viewer')).toEqual(['Money', 'Reports', 'All Tools']);
  });
});

describe('NAV-05 every address and hash marks its row current, for every role that may open it', () => {
  const markedLinks = (html: string) =>
    [...html.matchAll(/<a [^>]*aria-current="(page|true)"[^>]*>/g)].map((m) => ({
      tag: m[0],
      kind: m[1]!,
      href: /href="([^"]+)"/.exec(m[0])?.[1] ?? '',
    }));
  for (const [id, slug] of Object.entries(operatorSlugs)) {
    const allowed = roles.filter((role) =>
      (workspaceSections.find((s) => s.id === id)!.roles as readonly string[]).includes(role),
    );
    test(`/operator/${slug} (${id}) for ${allowed.join(', ')}`, async () => {
      for (const role of allowed) {
        const lit = menuEntryForAddress(
          { place: id as TeamPlaceId, pathname: '/operator/' + slug },
          role,
          {},
        );
        const { sidebar, account } = await render(role, '/operator/' + slug);
        if (lit === 'none') {
          // The Authenticator is reached from the account menu: no sidebar row claims the page, and the menu's
          // own link is the current page. Assistance for an operator or reviewer is reached from All Tools.
          expect(sidebar, `${role} ${slug} no row current`).not.toContain('aria-current');
          if (id === 'workspace-authenticator') {
            expect(account, `${role} ${slug} in the account menu`).toContain(
              'href="/operator/' + slug + '"',
            );
            const here = teamAccountLinks(role, true, '', id as TeamPlaceId).find(
              (l) => l.id === id,
            );
            expect(here?.current, `${role} ${slug} menu link is current`).toBe(true);
            const hashed = await render(role, '/operator', 'en', true, {
              urls: false,
              hash: '#' + id,
            });
            expect(hashed.account).toContain('href="/operator#' + id + '"');
          } else expect(id).toBe('workspace-ai');
          continue;
        }
        // Exactly one row is current; it is the row that holds the place, and "page" only when the row leads here.
        const marked = markedLinks(sidebar);
        expect(marked, `${role} ${slug} one row current`).toHaveLength(1);
        const row = menuEntriesFor(role, {}).find((entry) => entry.key === lit)!;
        expect(marked[0]!.href).toBe(menuEntryHref(row, role, true, ''));
        const leads = menuEntryIsOwnPage(row, role, id as TeamPlaceId, '/operator/' + slug);
        expect(marked[0]!.kind, `${role} ${slug}`).toBe(leads ? 'page' : 'true');
        // A hash link names the same row; with section addresses off the hash still wins.
        const hashed = await render(role, '/operator', 'en', true, { urls: false, hash: '#' + id });
        const hashedMarked = markedLinks(hashed.sidebar);
        expect(hashedMarked, `${role} #${id} one row current`).toHaveLength(1);
        expect(hashedMarked[0]!.href).toBe(menuEntryHref(row, role, false, ''));
      }
    });
  }
  test('a mission address belongs to Commercial Work, and the owner page to Business', async () => {
    const mission = markedLinks((await render('operator', '/operator/missions/abc')).sidebar);
    expect(mission).toHaveLength(1);
    expect(mission[0]).toMatchObject({ kind: 'true', href: '/operator/missions' });
    const owner = markedLinks((await render('owner', '/operator/owner')).sidebar);
    expect(owner).toHaveLength(1);
    expect(owner[0]).toMatchObject({ kind: 'true', href: '/operator/business' });
  });
  test('Business is current on its landing and lit under it (All Tools, Invoice Issuer); the Inbox lights Commercial Work', async () => {
    const landing = markedLinks((await render('viewer', '/operator/business')).sidebar);
    expect(landing).toEqual([
      expect.objectContaining({ kind: 'page', href: '/operator/business' }),
    ]);
    const tools = markedLinks((await render('viewer', '/operator/all-tools')).sidebar);
    expect(tools).toEqual([expect.objectContaining({ kind: 'true', href: '/operator/business' })]);
    const inbox = markedLinks((await render('owner', '/operator/inbox')).sidebar);
    expect(inbox).toEqual([expect.objectContaining({ kind: 'true', href: '/operator/missions' })]);
  });
  test('a parent row says aria-current="true", the page itself says "page"', async () => {
    const { sidebar } = await render('owner', '/operator/health');
    expect(sidebar).toMatch(/<a [^>]*title="Business"[^>]*aria-current="true"/);
    expect(sidebar).not.toMatch(/<a [^>]*title="Commercial Work"[^>]*aria-current/);
    const own = await render('owner', '/operator/missions');
    expect(own.sidebar).toMatch(/<a [^>]*title="Commercial Work"[^>]*aria-current="page"/);
  });
  test('every link has a tooltip, in the words shown', async () => {
    const { sidebar } = await render('owner', '/operator', 'bn');
    const items = [...sidebar.matchAll(/<a\b[^>]*>/g)].map((m) => m[0]);
    expect(items.length).toBeGreaterThan(0);
    for (const tag of items) expect(tag, tag).toMatch(/title="[^"]+"/);
    expect(sidebar).toContain('title="' + translate('bn', 'wse.team.today') + '"');
  });
});

describe('NAV-06 every role reaches every one of its sections by following links', () => {
  // Start at Today and follow every link that is an operator page, the way a person clicks. With section
  // addresses on the links are /operator/<word>; with them off they are /operator#<id>, and the `#` part
  // of the address is what the next page reads.
  const split = (href: string) => {
    const [base = '', fragment = ''] = href.split('#');
    return { path: base.split('?')[0]!, hash: fragment ? '#' + fragment : '' };
  };
  const idOf = (path: string, hash: string): string => {
    if (hash) return hash.slice(1);
    const word = path.split('/')[2];
    if (!word) return 'home';
    return word === 'owner' ? 'owner' : (sectionForSlug(word) ?? word);
  };
  async function walk(role: string | null, urls: boolean) {
    const seen = new Map<string, string>();
    const queue = ['/operator'];
    let all = '';
    while (queue.length) {
      const href = queue.shift()!;
      const { path, hash } = split(href);
      const key = path + hash;
      if (seen.has(key)) continue;
      seen.set(key, idOf(path, hash));
      const { sidebar, second, account } = await render(role, path, 'en', true, { urls, hash });
      all += sidebar + second + account;
      const found = hrefs(sidebar + second + account);
      // The Business landing is a page of links, built on the server from the same gates.
      if (path === '/operator/business')
        for (const row of businessRowsFor(role, { urls })) found.push(row.href);
      // All Tools is a page of links, built on the server from the same gates.
      if (path === '/operator/all-tools')
        for (const section of allToolsFor(role, { urls, supply: false, problemReports: false }))
          for (const row of section.items) found.push(row.href);
      for (const next of found) if (next.startsWith('/operator')) queue.push(next);
    }
    return { ids: new Set(seen.values()), html: all };
  }
  for (const urls of [true, false])
    for (const role of roles)
      test(`${role}, section addresses ${urls ? 'on' : 'off'}`, async () => {
        const { ids } = await walk(role, urls);
        for (const section of workspaceSections.filter((s) =>
          (s.roles as readonly string[]).includes(role),
        ))
          expect(ids.has(section.id), `${role} ${section.id}`).toBe(true);
        expect(ids.has('owner')).toBe(role === 'owner' || role === 'admin');
      });

  test('while the role is unknown only what every role may open is reachable, with no Settings row and no owner page', async () => {
    for (const urls of [true, false]) {
      const { ids, html } = await walk(null, urls);
      for (const id of [
        'workspace-missions',
        'workspace-meetings',
        'workspace-commercial',
        'workspace-research',
        'workspace-sources',
        'workspace-evidence',
        'workspace-delivery',
        'workspace-authenticator',
      ])
        expect(ids.has(id), String(urls) + ' ' + id).toBe(true);
      for (const id of [
        'workspace-ai',
        'workspace-network',
        'ops-dashboard',
        'workspace-operations',
        'ops-health',
        'ops-gates',
        'ops-center',
        'workspace-settings',
        'workspace-audit',
        'workspace-controls',
        'owner',
      ])
        expect(ids.has(id), String(urls) + ' not ' + id).toBe(false);
      expect(html).not.toContain('/operator/owner');
      expect(html).not.toContain('Routes and Settings');
      expect(html).not.toContain('Team and Access');
    }
  });
});

describe('language: words with no text in the chosen language are marked English', () => {
  test('words without a translation carry lang="en"; translated words do not', async () => {
    const { sidebar } = await render('owner', '/operator', 'bn');
    for (const word of ['Commercial Work', 'Business'])
      expect(sidebar, word).toContain('<span lang="en">' + word + '</span>');
    expect(sidebar).toContain(translate('bn', 'wse.team.today'));
    expect(sidebar).toContain(translate('bn', 'wse.team.network'));
    expect(sidebar).not.toContain('<span lang="en">' + translate('bn', 'wse.team.today'));
  });
  test('in English nothing is marked', async () => {
    const { sidebar, second } = await render('owner');
    expect(sidebar + second).not.toContain('lang="en"');
  });
});
