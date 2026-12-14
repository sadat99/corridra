import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, test, vi } from 'vitest';
import { translate } from '../../apps/web/lib/i18n/messages';
import {
  menuEntriesFor,
  menuEntryHref,
  menuFamilyFor,
  menuPagesFor,
  staffMap,
  teamBreadcrumbFor,
  type TeamPlaceId,
} from '../../apps/web/lib/ux/team-map';
import { deskSegmentsFor } from '../../apps/web/lib/ux/page-pattern';
import * as teamParent from '../../apps/web/lib/ux/team-parent';
import { moneyBack, settingsBack } from '../../apps/web/lib/ux/team-parent';

// Operator v3, lane A: the staff shell (OV3-01 to OV3-04, OV3-06, OV3-08). Each case id is in the test name. The
// (keep) cases are in ov3-nav-keep.test.ts, which passes on main before this change as well. The browser side
// (widths, the phone drawer, one back link on the real pages) is tests/operator/ov3-nav.spec.ts.
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  t: unknown,
  p?: unknown,
  ...c: unknown[]
) => unknown;
const renderToStaticMarkup = web('react-dom/server').renderToStaticMarkup as (e: unknown) => string;
const read = (path: string) =>
  readFileSync(new URL(`../../apps/web/${path}`, import.meta.url), 'utf8');
const workspace = '123e4567-e89b-42d3-a456-426614174000';
const all = { supply: true, programmeApplications: true, ownerPage: true, problemReports: true };

let pathname = '/operator';
async function render(
  role: string | null,
  at = '/operator',
  options: Record<string, boolean> = {},
) {
  pathname = at;
  vi.resetModules();
  vi.stubGlobal('window', { location: { hash: '', search: '' } });
  vi.doMock(web.resolve('react'), async (original) => {
    const react = await original<Record<string, unknown>>();
    return {
      ...react,
      useSyncExternalStore: (_s: unknown, get: () => unknown, server: () => unknown) => {
        const value = get();
        return typeof value === 'string' ? value : server();
      },
    };
  });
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
  vi.doMock('../../apps/web/components/language-provider', () => ({
    useLanguage: () => ({
      locale: 'en',
      offered: [{ code: 'en' }],
      t: (key: Parameters<typeof translate>[1]) => translate('en', key),
    }),
  }));
  const { TeamSidebar } = await import(
    /* @vite-ignore */ '../../apps/web/components/ux/team-sidebar'
  );
  const { TeamSecondLevel } = await import(
    /* @vite-ignore */ '../../apps/web/components/ux/team-second-level'
  );
  const { TeamBackLink } = await import(
    /* @vite-ignore */ '../../apps/web/components/ux/team-back-link'
  );
  const result = {
    sidebar: renderToStaticMarkup(
      createElement(TeamSidebar, { urls: true, ownerPage: true, ...options }),
    ),
    second: renderToStaticMarkup(createElement(TeamSecondLevel, { urls: true, ownerPage: true })),
    back: (label: string, href: string) =>
      renderToStaticMarkup(createElement(TeamBackLink, { back: { label, href } })),
  };
  vi.unstubAllGlobals();
  return result;
}
const names = (html: string) => [...html.matchAll(/<span>([^<]+)<\/span>/g)].map((m) => m[1]!);

describe('OV3-01 the staff menu shows exactly five rows, in order, and no other row', () => {
  test('OV3-01 the map is five rows, in this order, with no foot group', () => {
    expect(staffMap.map((row) => row.label)).toEqual([
      'Today',
      'Work',
      'Delegations',
      'Network',
      'Business',
    ]);
    expect(staffMap.map((row) => row.key)).not.toContain('tools');
  });
  test('OV3-01 owner and admin see five rows; operator, reviewer and viewer see four (no Delegations)', async () => {
    for (const role of ['owner', 'admin']) {
      const { sidebar } = await render(role, '/operator', { programmeApplications: true });
      expect(names(sidebar), role).toEqual(['Today', 'Work', 'Delegations', 'Network', 'Business']);
    }
    for (const role of ['operator', 'reviewer', 'viewer']) {
      const { sidebar } = await render(role, '/operator', { programmeApplications: true });
      expect(names(sidebar), role).toEqual(['Today', 'Work', 'Network', 'Business']);
    }
  });
  test('OV3-01 no row is drawn at the foot and no heading, group or rule is in the menu', async () => {
    const { sidebar } = await render('owner', '/operator', { programmeApplications: true });
    expect([...sidebar.matchAll(/<a\b/g)]).toHaveLength(5);
    expect(sidebar).not.toContain('All Tools');
    expect(sidebar).not.toContain('ux-team-menu-foot');
    expect(sidebar).not.toContain('role="group"');
    expect(sidebar).not.toMatch(/<p\b/);
  });
  test('OV3-01 every row is shown only where the role may open something in it', () => {
    for (const role of ['owner', 'admin', 'operator', 'reviewer', 'viewer', null])
      for (const row of menuEntriesFor(role, all))
        expect(row.pages.length, `${role} ${row.key}`).toBeGreaterThan(0);
    expect(menuEntriesFor('viewer', all).map((row) => row.key)).toEqual([
      'today',
      'commercial',
      'network',
      'business',
    ]);
  });
});

describe('OV3-02 no workspace selector or workspace line anywhere in the staff shell', () => {
  test('OV3-02 the menu and the phone drawer (one nav) have no select, no All Workspaces and no workspace word', async () => {
    for (const role of ['owner', 'operator', 'viewer', null]) {
      const { sidebar } = await render(role, '/operator', { programmeApplications: true });
      expect(sidebar, String(role)).not.toContain('<select');
      expect(sidebar).not.toContain('All Workspaces');
      expect(sidebar).not.toContain('operator-workspace-select');
      expect(sidebar).not.toMatch(/Workspace/);
      expect(sidebar).not.toContain('role="status"');
    }
  });
  test('the Delegations page names itself in the breadcrumb even where its menu row is not shown', () => {
    expect(
      teamBreadcrumbFor({ place: 'home', pathname: '/operator/delegations' }, 'owner', {}),
    ).toEqual({ parts: ['Delegations'], own: true });
  });
  test('OV3-02 the breadcrumb names no workspace', () => {
    for (const [place, pathName] of [
      ['workspace-missions', '/operator/missions'],
      ['workspace-research', '/operator/research'],
      ['home', '/operator'],
    ] as const) {
      const where = teamBreadcrumbFor({ place, pathname: pathName }, 'owner', all);
      expect(where?.parts.join(' / ')).not.toMatch(/workspace/i);
    }
    const source = read('components/ux/team-breadcrumb.tsx');
    expect(source).not.toContain('workspaces');
    expect(source).not.toContain("key: 'workspace'");
    expect(source).not.toContain('team-desk-v41');
  });
  test('OV3-02 the toolbar of the workspace page keeps no workspace select, and the layout reads no workspace list', () => {
    expect(read('app/operator/workspace.tsx')).not.toContain('operator-workspace-select');
    expect(read('app/operator/workspace.tsx')).not.toContain('onChooseWorkspace');
    expect(read('app/operator/layout.tsx')).not.toContain('workspaces');
    expect(read('components/ux/team-sidebar.tsx')).not.toMatch(/switcher|chooseWorkspace/);
  });
});

describe('OV3-03 Work and Network open a family row of tabs', () => {
  const tabs = (place: string, role: string | null, options: Record<string, boolean> = all) =>
    menuFamilyFor(place, role, { ...options, urls: true, workspace }).segments;
  test('OV3-03 Work: Missions, Meetings, Inbox, named "Work pages", the open page current', () => {
    const row = menuFamilyFor('inbox', 'owner', { ...all, urls: true, workspace });
    expect(row.label).toBe('Work pages');
    expect(row.segments.map((tab) => tab.label)).toEqual(['Missions', 'Meetings', 'Inbox']);
    expect(row.segments.map((tab) => tab.current)).toEqual([undefined, undefined, 'page']);
    for (const place of ['workspace-missions', 'workspace-meetings'])
      expect(tabs(place, 'owner').map((tab) => tab.label)).toEqual([
        'Missions',
        'Meetings',
        'Inbox',
      ]);
  });
  test('OV3-03 Network: Companies, Supply, Helpers, named "Network pages"', () => {
    const row = menuFamilyFor('workspace-network', 'owner', { ...all, urls: true, workspace });
    expect(row.label).toBe('Network pages');
    expect(row.segments.map((tab) => tab.label)).toEqual(['Companies', 'Supply', 'Helpers']);
    expect(row.segments.map((tab) => tab.current)).toEqual([undefined, undefined, 'page']);
    expect(
      tabs('workspace-research', 'owner', { programmeApplications: true }).map((tab) => tab.label),
    ).toEqual(['Companies', 'Helpers']);
  });
  test('OV3-03 the family row follows the role: viewer has Missions and Meetings, Companies alone has no row', () => {
    expect(tabs('workspace-missions', 'viewer').map((tab) => tab.label)).toEqual([
      'Missions',
      'Meetings',
    ]);
    expect(tabs('workspace-research', 'viewer', {})).toEqual([]);
    expect(tabs('workspace-missions', 'operator').map((tab) => tab.label)).toEqual([
      'Missions',
      'Meetings',
    ]);
    expect(tabs('home', 'owner')).toEqual([]);
    expect(tabs('workspace-commercial', 'owner')).toEqual([]);
  });
  test('OV3-03 Companies keeps Sources and Evidence: its own row omits Companies, its family tab is "page" then "true"', () => {
    const strip = (place: TeamPlaceId) =>
      deskSegmentsFor(place, 'owner', { urls: true, ownerPage: true, workspace });
    for (const place of [
      'workspace-research',
      'workspace-sources',
      'workspace-evidence',
    ] as const) {
      const { label, segments } = strip(place);
      expect(label, place).toBe('Companies pages');
      expect(segments.map((s) => s.label)).toEqual(['Sources and Claims', 'Evidence Review']);
    }
    const companies = (place: string) =>
      tabs(place, 'owner', {}).find((tab) => tab.label === 'Companies')!;
    expect(companies('workspace-research').current).toBe('page');
    expect(companies('workspace-sources').current).toBe('true');
    expect(companies('workspace-evidence').current).toBe('true');
  });
  test('OV3-03 no address is linked twice in a family page: the two rows share no href', () => {
    for (const place of [
      'workspace-research',
      'workspace-sources',
      'workspace-evidence',
    ] as const) {
      const hrefs = [
        ...tabs(place, 'owner').map((tab) => tab.href),
        ...deskSegmentsFor(place, 'owner', { urls: true, ownerPage: true, workspace }).segments.map(
          (s) => s.href,
        ),
      ];
      expect(new Set(hrefs).size, place).toBe(hrefs.length);
    }
  });
  test('OV3-03 rendered: the page draws the family row, then its own strip; a page two levels deep draws neither family row', async () => {
    const top = await render('owner', '/operator/sources');
    expect(top.second).toContain('aria-label="Network pages"');
    expect(top.second.indexOf('Network pages')).toBeLessThan(top.second.indexOf('Companies pages'));
    expect(top.second).toMatch(/<a href="\/operator\/research" aria-current="true">Companies<\/a>/);
    const mission = await render('owner', '/operator/missions/abc');
    expect(mission.second).not.toContain('Work pages');
  });
  test('OV3-03 the Inbox page draws the family row before its queue tabs', () => {
    const source = read('app/operator/inbox/page.tsx');
    expect(source.indexOf('{frame.segments}')).toBeGreaterThan(-1);
    expect(source.indexOf('{frame.segments}')).toBeLessThan(source.indexOf('<InboxLists'));
  });
});

describe('OV3-04 (ADR-099) Business opens its first page, Money, and its pages carry no back link', () => {
  const business = staffMap.find((row) => row.key === 'business')!;
  const titles = (role: string | null, options: Record<string, boolean> = all) =>
    menuPagesFor(business, role, options).map((page) => page.label);
  test('OV3-04 the pages under Business per role, in order, with no All Tools page', () => {
    const five = ['Money', 'Reports', 'Routes and Settings', 'Team and Access', 'System Status'];
    expect(titles('owner')).toEqual(five);
    expect(titles('admin')).toEqual(five);
    expect(titles('operator')).toEqual(['Money', 'Reports', 'System Status']);
    expect(titles('reviewer')).toEqual(['Money', 'Reports']);
    expect(titles('viewer')).toEqual(['Money', 'Reports']);
    expect(titles(null)).toEqual(['Money', 'Reports']);
  });
  test('OV3-04 the Business row opens Money for every role, with the chosen workspace kept', () => {
    for (const role of ['owner', 'admin', 'operator', 'reviewer', 'viewer', null]) {
      expect(menuEntryHref(business, role, true, workspace, all), String(role)).toBe(
        `/operator/commercial?workspace=${workspace}`,
      );
      expect(menuEntryHref(business, role, false, '', all), String(role)).toBe(
        '/operator#workspace-commercial',
      );
    }
  });
  test('OV3-04 a role with no Money page is led to the first page it may open', () => {
    const noMoney = { ...business, pages: business.pages.filter((page) => page.key !== 'money') };
    expect(menuEntryHref(noMoney, 'owner', true, workspace, all)).toBe(
      `/operator/delivery?workspace=${workspace}`,
    );
    expect(menuEntryHref({ ...noMoney, pages: noMoney.pages.slice(-1) }, 'operator', true)).toBe(
      '/operator/operations',
    );
  });
  test('OV3-04 the Business list and All Tools are not pages any more, and no page file is left for them', () => {
    expect(() => read('app/operator/business/page.tsx')).toThrow();
    expect(() => read('app/operator/all-tools/page.tsx')).toThrow();
    expect(() => read('app/operator/view-as/[role]/page.tsx')).toThrow();
    expect(staffMap.flatMap((row) => row.pages).map((page) => page.label)).not.toContain(
      'All Tools',
    );
  });
  test('OV3-04 the five Business pages are top pages with no back link; the owner page and the Invoice Issuer go to Routes and Settings', () => {
    expect(Object.keys(teamParent).sort()).toEqual(['moneyBack', 'settingsBack']);
    expect(read('app/operator/operator-entry.tsx')).not.toContain('TeamSectionBack');
  });
});

describe('OV3-06 every screen more than one level deep has exactly one back link to its parent', () => {
  test('OV3-06 the owner page and the Invoice Issuer go back to Routes and Settings', () => {
    expect(settingsBack(true, workspace)).toEqual({
      label: 'Back to Routes and Settings',
      href: `/operator/settings?workspace=${workspace}`,
    });
    expect(settingsBack(false)).toEqual({
      label: 'Back to Routes and Settings',
      href: '/operator#workspace-settings',
    });
  });
  test('OV3-06 a refused owner page or Invoice Issuer goes back to Money, never to Settings that the role cannot open', () => {
    expect(moneyBack(true, workspace)).toEqual({
      label: 'Back to Money',
      href: `/operator/commercial?workspace=${workspace}`,
    });
    expect(read('app/operator/owner/page.tsx')).toContain('moneyBack(');
    expect(read('app/operator/invoice-issuer/page.tsx')).toContain('moneyBack(');
  });
  test('OV3-06 the back link is one anchor above the title, a text link, with a decorative chevron', async () => {
    const { back } = await render('owner');
    const html = back('Back to Routes and Settings', '/operator/settings');
    expect([...html.matchAll(/<a\b/g)]).toHaveLength(1);
    expect(html).toContain('class="text-link ux-back"');
    expect(html).toContain('href="/operator/settings"');
    expect(html).toContain('<span>Back to Routes and Settings</span>');
    expect(html).toContain('aria-hidden="true"');
  });
  const pages: [string, string][] = [
    ['owner', 'app/operator/owner/page.tsx'],
    ['invoice-issuer', 'app/operator/invoice-issuer/page.tsx'],
  ];
  for (const [name, file] of pages)
    test(`OV3-06 ${name}: the old "Back to your workspace" links are gone and the page draws the back link`, () => {
      const source = read(file);
      expect(source).not.toMatch(/Back to [Yy]our [Ww]orkspace/);
      expect(source).toContain('<TeamBackLink');
      expect(source).toContain('settingsBack(');
    });
  test('OV3-06 the breadcrumb is plain text, so it adds no second link to the parent', () => {
    expect(read('components/ux/team-breadcrumb.tsx')).not.toMatch(/<a\b|<Link\b/);
  });
});

describe('OV3-08 the phone drawer lists the same entries as the desktop menu, without scrolling', () => {
  test('OV3-08 the drawer is the one nav: four rows for operator, five for owner, no heading or switch above them', async () => {
    const owner = await render('owner', '/operator', { programmeApplications: true });
    const operator = await render('operator', '/operator', { programmeApplications: true });
    expect([...owner.sidebar.matchAll(/<a\b/g)]).toHaveLength(5);
    expect([...operator.sidebar.matchAll(/<a\b/g)]).toHaveLength(4);
    expect(owner.sidebar).not.toMatch(/<(select|label|p|h\d)\b/);
  });
  test('OV3-08 every row is 44 px and the list gap is one token step, so five rows and the close button fit 320 px', () => {
    const css = readFileSync(
      new URL('../../apps/web/components/ux/team-nav.css', import.meta.url),
      'utf8',
    );
    expect(css).toMatch(/nav\.ux-team-sidebar\[data-menu='staff'\] a \{\s*min-height: 44px;/);
    expect(css).toMatch(
      /nav\.ux-team-sidebar\[data-menu='staff'\] ul \{\s*display: grid;\s*gap: var\(--space-1\);/,
    );
  });
});
