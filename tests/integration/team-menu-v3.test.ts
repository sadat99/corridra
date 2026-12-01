import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { canTriage } from '../../apps/web/lib/problem-report-queue';
import { operatorSlugs } from '../../apps/web/lib/operator-urls';
import { uxSwitchNames, uxSwitchOn } from '../../apps/web/lib/ux-switches';
import { switchRegistry } from '../../apps/web/lib/owner-switches';
import {
  allToolsFor,
  menuEntriesFor,
  menuEntryForAddress,
  menuEntryHref,
  menuEntryIsOwnPage,
  menuPageHref,
  menuPaletteLinks,
  menuPlacesFor,
  placeHref,
  staffMap,
  teamAccountPlaces,
  type MenuEntry,
  type MenuKey,
  type MenuPage,
  type MenuPageKey,
  type TeamPlaceId,
} from '../../apps/web/lib/ux/team-map';
import { canOpenInbox, inboxHref, inboxTabIds } from '../../apps/web/lib/ux/team-inbox';
import { sortTeamWorkspaces, teamPageForWorkspace } from '../../apps/web/lib/ux/team-desk-v41';
import { deskGroups, deskTabTitle } from '../../apps/web/lib/ux/page-pattern';
import { workspaceSections } from '../../apps/web/lib/workspace-navigation';

// The staff map (operator v3): five rows, each with the pages under it. Navigation only regroups the same places, so
// no role gains or loses a place and no address moves (the per-role union is held by option-d-staff-reach.test.ts
// against the menu v3 baseline). The five-row contract itself is ov3-nav.test.ts.
const roles = ['owner', 'admin', 'operator', 'reviewer', 'viewer', null] as const;
const workspace = '123e4567-e89b-42d3-a456-426614174000';
const read = (path: string) =>
  readFileSync(new URL(`../../apps/web/${path}`, import.meta.url), 'utf8');
const pages = staffMap.flatMap((entry) => entry.pages);
const page = (key: MenuPageKey): MenuPage => pages.find((entry) => entry.key === key)!;
const entry = (key: MenuKey): MenuEntry => staffMap.find((row) => row.key === key)!;
const rowKeys = (role: string | null, options = {}) =>
  menuEntriesFor(role, options).map((row) => row.key);
const pageKeys = (role: string | null, options = {}) =>
  menuEntriesFor(role, options).flatMap((row) => row.pages.map((item) => item.key));

describe('five rows in order, each with the pages under it', () => {
  test('the rows and their pages', () => {
    expect(staffMap.map((row) => [row.key, row.label])).toEqual([
      ['today', 'Today'],
      ['commercial', 'Commercial Work'],
      ['delegations', 'Delegations'],
      ['network', 'Network'],
      ['business', 'Business'],
    ]);
    expect(staffMap.map((row) => row.pages.map((item) => item.label))).toEqual([
      ['Today'],
      ['Missions', 'Meetings', 'Inbox'],
      ['Programmes'],
      ['Companies', 'Supply', 'Helpers'],
      ['Money', 'Reports', 'Routes and Settings', 'Team and Access', 'System Status', 'All Tools'],
    ]);
  });
  test('every row has an owned icon from the existing set', () => {
    expect(staffMap.map((row) => row.icon)).toEqual(['home', 'mission', 'trip', 'network', 'work']);
  });
  test('each role sees only the pages it may open', () => {
    expect(pageKeys('owner')).toEqual([
      'today',
      'missions',
      'meetings',
      'inbox',
      'companies',
      'helpers',
      'money',
      'reports',
      'settings',
      'team',
      'status',
      'allTools',
    ]);
    expect(pageKeys('admin')).toEqual(pageKeys('owner'));
    expect(pageKeys('operator')).toEqual([
      'today',
      'missions',
      'meetings',
      'companies',
      'helpers',
      'money',
      'reports',
      'status',
      'allTools',
    ]);
    expect(pageKeys('reviewer')).toEqual([
      'today',
      'missions',
      'meetings',
      'companies',
      'helpers',
      'money',
      'reports',
      'allTools',
    ]);
    expect(pageKeys('viewer')).toEqual([
      'today',
      'missions',
      'meetings',
      'companies',
      'money',
      'reports',
      'allTools',
    ]);
    for (const role of roles)
      for (const row of menuEntriesFor(role, { supply: true, programmeApplications: true }))
        expect(row.pages.length).toBeGreaterThan(0);
  });
  test('with the role unknown (server render) only what a viewer may open is listed', () => {
    expect(pageKeys(null, { supply: true, programmeApplications: true })).toEqual(
      pageKeys('viewer'),
    );
  });
  test('each page leads to a place the role may open', () => {
    for (const role of roles)
      for (const row of menuEntriesFor(role, {}))
        for (const item of row.pages) {
          if (item.special) continue;
          expect(menuPlacesFor(item, role).length, `${role} ${item.key}`).toBeGreaterThan(0);
        }
  });
  test('Delegations shows for owner and admin only, and only while applications are offered', () => {
    for (const role of roles) {
      expect(pageKeys(role, {}).includes('programmes')).toBe(false);
      expect(pageKeys(role, { programmeApplications: true }).includes('programmes')).toBe(
        role === 'owner' || role === 'admin',
      );
      expect(rowKeys(role, { programmeApplications: true }).includes('delegations')).toBe(
        role === 'owner' || role === 'admin',
      );
    }
    expect(rowKeys('owner', {})).not.toContain('delegations');
  });
  test('Supply is listed only while its pages exist, and for a signed-in role', () => {
    for (const role of roles) {
      expect(pageKeys(role, {}).includes('supply')).toBe(false);
      expect(pageKeys(role, { supply: true }).includes('supply')).toBe(role !== null);
    }
  });
  test('Inbox is for the roles that triage (the same rule as canTriage and canOpenInbox)', () => {
    for (const role of roles) {
      expect(pageKeys(role).includes('inbox')).toBe(canTriage(role));
      expect(canOpenInbox(role)).toBe(canTriage(role));
    }
  });
  test('Routes and Settings and Team and Access are for owner and admin, whatever the places inside allow', () => {
    for (const role of ['operator', 'reviewer', 'viewer', null] as const) {
      expect(pageKeys(role)).not.toContain('settings');
      expect(pageKeys(role)).not.toContain('team');
    }
    // Assistance is open to an operator, who reaches it through All Tools (and Ctrl K).
    const assistance = allToolsFor('operator').flatMap((section) => section.items);
    expect(assistance.some((row) => row.id === 'workspace-ai')).toBe(true);
  });
});

describe('addresses are the ones every earlier link used, with the chosen workspace kept', () => {
  test('every row leads to its first allowed page; Business to its landing; Delegations to the overview', () => {
    for (const urls of [true, false]) {
      expect(menuEntryHref(entry('today'), 'owner', urls, workspace)).toBe(
        `/operator?workspace=${workspace}`,
      );
      expect(menuEntryHref(entry('commercial'), 'owner', urls, '')).toBe(
        placeHref('workspace-missions', urls, ''),
      );
      expect(menuEntryHref(entry('network'), 'viewer', urls, '')).toBe(
        placeHref('workspace-research', urls, ''),
      );
      expect(menuPageHref(page('team'), 'owner', urls, '')).toBe(
        placeHref('workspace-controls', urls, ''),
      );
      expect(menuPageHref(page('team'), 'admin', urls, '')).toBe(
        placeHref('workspace-audit', urls, ''),
      );
      expect(menuPageHref(page('status'), 'operator', urls, '')).toBe(
        placeHref('workspace-operations', urls, ''),
      );
    }
    expect(menuEntryHref(entry('business'), 'viewer', true, workspace)).toBe(
      `/operator/business?workspace=${workspace}`,
    );
    expect(menuPageHref(page('inbox'), 'owner', true, workspace)).toBe(inboxHref(workspace));
    // Guardian G78, option B: the row opens the Delegations overview (its Applications view links to the list).
    expect(menuEntryHref(entry('delegations'), 'admin', true, workspace)).toBe(
      `/operator/delegations?workspace=${workspace}`,
    );
    expect(menuEntryHref(entry('delegations'), 'owner', false, '')).toBe('/operator/delegations');
    expect(menuPageHref(page('supply'), 'owner', true, workspace)).toBe(
      `/operator/supply?workspace=${workspace}`,
    );
    expect(menuPageHref(page('allTools'), 'viewer', true, workspace)).toBe(
      `/operator/all-tools?workspace=${workspace}`,
    );
  });
  test('without the Inbox page, Inbox and Programmes open the Settings tabs that hold the lists', () => {
    const options = { inboxPage: false, problemReports: true };
    expect(menuPageHref(page('inbox'), 'owner', true, '', options)).toBe(
      '/operator/settings?tab=settings-reports',
    );
    expect(menuPageHref(page('inbox'), 'owner', true, '', { inboxPage: false })).toBe(
      '/operator/settings?tab=settings-erasure',
    );
    expect(menuPageHref(page('programmes'), 'owner', true, '', options)).toBe(
      '/operator/settings?tab=settings-applications',
    );
    expect(menuPageHref(page('programmes'), 'owner', false, '', options)).toBe(
      '/operator?tab=settings-applications#workspace-settings',
    );
  });
});

describe('which row is lit for each address', () => {
  const lit = (
    role: string | null,
    pathname: string,
    place: TeamPlaceId = 'home',
    extra: { search?: string; hash?: string } = {},
    options = { supply: true, programmeApplications: true, ownerPage: true },
  ) => menuEntryForAddress({ place, pathname, ...extra }, role, options);
  test('every place lights the row that holds it', () => {
    const expected: Record<string, MenuKey> = {
      home: 'today',
      'workspace-missions': 'commercial',
      'workspace-meetings': 'commercial',
      'workspace-research': 'network',
      'workspace-sources': 'network',
      'workspace-evidence': 'network',
      'workspace-network': 'network',
      'workspace-commercial': 'business',
      'workspace-delivery': 'business',
      'workspace-settings': 'business',
      'workspace-ai': 'business',
      'ops-center': 'business',
      owner: 'business',
      'workspace-controls': 'business',
      'workspace-audit': 'business',
      'workspace-operations': 'business',
      'ops-dashboard': 'business',
      'ops-health': 'business',
      'ops-gates': 'business',
    };
    for (const [place, key] of Object.entries(expected))
      expect(lit('owner', '/operator', place as TeamPlaceId), place).toBe(key);
  });
  test('a mission page is inside Commercial Work; the Authenticator and Problem Reports light nothing', () => {
    expect(lit('owner', '/operator/missions/abc', 'workspace-missions')).toBe('commercial');
    expect(lit('owner', '/operator/authenticator', 'workspace-authenticator')).toBe('none');
    expect(lit('owner', '/operator/problem-reports')).toBe('none');
    expect(lit('owner', '/operator/problem-reports/team')).toBe('none');
  });
  test('Business, Invoice Issuer and All Tools light Business; Today lights Today', () => {
    expect(lit('owner', '/operator/business')).toBe('business');
    expect(lit('viewer', '/operator/business')).toBe('business');
    expect(lit('owner', '/operator/invoice-issuer')).toBe('business');
    expect(lit('owner', '/operator/all-tools')).toBe('business');
    expect(lit('viewer', '/operator/all-tools')).toBe('business');
    expect(lit('owner', '/operator')).toBe('today');
  });
  test('Supply pages light Network, never Today or Missions', () => {
    for (const path of [
      '/operator/supply',
      '/operator/supply/do-not-contact',
      '/operator/supply/missions/m1',
    ])
      expect(lit('owner', path)).toBe('network');
    expect(lit('owner', '/operator/supply', 'home', {}, { supply: false } as never)).toBe('none');
  });
  test('the Inbox page lights Commercial Work, on every tab including applications', () => {
    expect(lit('owner', '/operator/inbox')).toBe('commercial');
    expect(lit('admin', '/operator/inbox', 'home', { search: '?tab=reports' })).toBe('commercial');
    expect(lit('admin', '/operator/inbox', 'home', { search: '?tab=applications' })).toBe(
      'commercial',
    );
    expect(lit('admin', '/operator/inbox', 'home', { hash: '#programme-application-queue' })).toBe(
      'commercial',
    );
    expect(lit('operator', '/operator/inbox')).toBe('none');
  });
  test('the Delegations overview and both programme pages light Delegations, for the roles that see it', () => {
    const programme = '0f8fad5b-d9cb-469f-a165-70867728950e';
    const addresses = [
      '/operator/delegations',
      `/operator/delegations/corridra/${programme}`,
      `/operator/delegations/independent/${programme}`,
    ];
    for (const path of addresses) {
      expect(lit('owner', path), path).toBe('delegations');
      expect(lit('admin', path, 'home', { search: `?workspace=${workspace}` }), path).toBe(
        'delegations',
      );
      // A role without the row (or with applications not offered) has nothing lit, never a hidden row.
      for (const role of ['operator', 'reviewer', 'viewer', null])
        expect(lit(role, path), `${role} ${path}`).toBe('none');
      expect(lit('owner', path, 'home', {}, {} as never), path).toBe('none');
    }
    // "page" on the overview only; a programme page is inside it.
    const row = entry('delegations');
    const options = { programmeApplications: true };
    expect(menuEntryIsOwnPage(row, 'owner', 'home', addresses[0]!, options)).toBe(true);
    expect(menuEntryIsOwnPage(row, 'owner', 'home', addresses[1]!, options)).toBe(false);
    expect(menuEntryIsOwnPage(row, 'owner', 'home', addresses[2]!, options)).toBe(false);
  });
  test('"page" on the row whose own address is open, "true" when another page of the row is open', () => {
    const own = (pathname: string, place: TeamPlaceId, key: MenuKey, role = 'owner') =>
      menuEntryIsOwnPage(entry(key), role, place, pathname, { supply: true });
    expect(own('/operator/missions', 'workspace-missions', 'commercial')).toBe(true);
    expect(own('/operator/meetings', 'workspace-meetings', 'commercial')).toBe(false);
    expect(own('/operator/missions/abc', 'workspace-missions', 'commercial')).toBe(false);
    expect(own('/operator/research', 'workspace-research', 'network')).toBe(true);
    expect(own('/operator/sources', 'workspace-sources', 'network')).toBe(false);
    expect(own('/operator/supply', 'home', 'network')).toBe(false);
    expect(own('/operator/business', 'home', 'business')).toBe(true);
    expect(own('/operator/commercial', 'workspace-commercial', 'business')).toBe(false);
    expect(own('/operator', 'home', 'today')).toBe(true);
  });
  test('no other address lights differently: Inbox, Supply, All Tools and the workspace sections', () => {
    const allOn = { supply: true, programmeApplications: true, ownerPage: true };
    const rows: [string | null, string, TeamPlaceId, { search?: string; hash?: string }, string][] =
      [
        ['owner', '/operator/inbox', 'home', {}, 'commercial'],
        ['owner', '/operator/inbox', 'home', { search: '?tab=erasure' }, 'commercial'],
        ['owner', '/operator/inbox', 'home', { search: '?tab=helpers' }, 'commercial'],
        ['operator', '/operator/inbox', 'home', { search: '?tab=applications' }, 'none'],
        ['owner', '/operator/supply', 'home', {}, 'network'],
        ['operator', '/operator/supply/do-not-contact', 'home', {}, 'network'],
        ['viewer', '/operator/supply/missions/m1', 'home', {}, 'network'],
        ['owner', '/operator/all-tools', 'home', {}, 'business'],
        ['owner', '/operator', 'home', {}, 'today'],
        ['owner', '/operator/missions', 'workspace-missions', {}, 'commercial'],
        ['viewer', '/operator/meetings', 'workspace-meetings', {}, 'commercial'],
        ['operator', '/operator/sources', 'workspace-sources', {}, 'network'],
        ['owner', '/operator/network', 'workspace-network', {}, 'network'],
        ['viewer', '/operator/commercial', 'workspace-commercial', {}, 'business'],
        ['reviewer', '/operator/delivery', 'workspace-delivery', {}, 'business'],
        ['owner', '/operator/settings', 'workspace-settings', {}, 'business'],
        [
          'owner',
          '/operator/settings',
          'workspace-settings',
          { search: '?tab=settings-erasure' },
          'commercial',
        ],
        [
          'owner',
          '/operator/settings',
          'workspace-settings',
          { search: '?tab=settings-applications' },
          'commercial',
        ],
        ['admin', '/operator/audit', 'workspace-audit', {}, 'business'],
        ['operator', '/operator/operations', 'workspace-operations', {}, 'business'],
        ['owner', '/operator/problem-reports', 'home', {}, 'none'],
      ];
    for (const [role, pathname, place, extra, key] of rows)
      expect(
        lit(role, pathname, place, extra, allOn),
        `${role} ${pathname} ${JSON.stringify(extra)}`,
      ).toBe(key);
  });
  test('the Inbox tabs for paid services and company link requests light Commercial Work', () => {
    expect(inboxTabIds).toContain('services');
    expect(inboxTabIds).toContain('links');
    for (const tab of ['services', 'links'])
      expect(lit('owner', '/operator/inbox', 'home', { search: `?tab=${tab}` })).toBe('commercial');
  });
  test('Settings on an old queue tab lights Commercial Work (the Inbox), other tabs Business', () => {
    const inSettings = (search: string, hash = '') =>
      lit('owner', '/operator/settings', 'workspace-settings', { search, hash });
    expect(inSettings('?tab=settings-erasure')).toBe('commercial');
    expect(inSettings('?tab=settings-reports')).toBe('commercial');
    expect(inSettings('?tab=settings-applications')).toBe('commercial');
    expect(inSettings('', '#problem-report-queue')).toBe('commercial');
    expect(inSettings('', '#programme-application-queue')).toBe('commercial');
    expect(inSettings('?tab=settings-routes')).toBe('business');
    // An operator has no Inbox: the same address lights the place that holds it, which they cannot see.
    expect(
      lit('operator', '/operator/settings', 'workspace-settings', {
        search: '?tab=settings-erasure',
      }),
    ).toBe('none');
  });
  test('a place a role may not open lights nothing it does not see', () => {
    expect(lit('viewer', '/operator/health', 'ops-health')).toBe('none');
    expect(lit('operator', '/operator/settings', 'workspace-settings')).toBe('none');
  });
});

describe('the switch', () => {
  test('is named, described for the owner, and off unless exactly "true"', () => {
    expect(uxSwitchNames).toContain('CORRIDRA_UX_TEAM_DESK_V41');
    const entry = switchRegistry.find((e) => e.name === 'CORRIDRA_UX_TEAM_DESK_V41');
    expect(entry?.group).toBe('Team access');
    expect(uxSwitchOn('CORRIDRA_UX_TEAM_DESK_V41', {})).toBe(false);
    expect(uxSwitchOn('CORRIDRA_UX_TEAM_DESK_V41', { CORRIDRA_UX_TEAM_DESK_V41: '1' })).toBe(false);
    expect(uxSwitchOn('CORRIDRA_UX_TEAM_DESK_V41', { CORRIDRA_UX_TEAM_DESK_V41: 'true' })).toBe(
      true,
    );
  });
  test('it no longer chooses the menu: one renderer, read only for two page-body handshakes', () => {
    const layout = read('app/operator/layout.tsx');
    expect(layout).toContain("const deskV41 = uxSwitchOn('CORRIDRA_UX_TEAM_DESK_V41');");
    // (a) the context for page bodies; the layout no longer reads the person's workspaces (no workspace switch).
    expect(layout).toContain('deskV41={deskV41}');
    expect(layout).not.toContain('teamWorkspaces');
    // (b) whether the Inbox page exists.
    expect(read('app/operator/staff-shell-options.ts')).toContain(
      "inboxPage: uxSwitchOn('CORRIDRA_UX_TEAM_DESK_V41')",
    );
    expect(read('app/operator/inbox/page.tsx')).toContain(
      "uxSwitchOn('CORRIDRA_UX_TEAM_DESK_V41')",
    );
    const sidebar = read('components/ux/team-sidebar.tsx');
    expect(sidebar).not.toContain('deskV41');
    expect(sidebar).not.toContain('TeamSidebarV1');
    expect(read('components/ux/team-frame.tsx')).toContain(
      '<TeamDeskV41Context.Provider value={deskV41}>',
    );
    expect(read('lib/ux/team-desk-v41.ts')).toContain(
      'export const TeamDeskV41Context = createContext(false);',
    );
    // The strip is unconditional: it draws unless the page already draws its own.
    const second = read('components/ux/team-second-level.tsx');
    expect(second).toContain('pageDrawsOwnStrip({ deskContext, urls, place })');
    expect(second).toContain('<TeamPageSegments');
    // The toolbar stays for a page without the desk context, but holds no workspace select.
    const workspaceBody = read('app/operator/workspace.tsx');
    expect(workspaceBody).toMatch(/\{menuV3 \? null : \(\s*<div className="operator-toolbar">/);
    expect(workspaceBody).not.toContain('operator-workspace-select');
    expect(sidebar).not.toContain('operator-workspace-select');
  });
});

describe('the search palette lists the places of the staff map', () => {
  const words = new Set([
    ...staffMap.map((row) => row.label),
    ...pages.map((item) => item.label),
    ...pages.flatMap((item) => item.places.map((place) => place.label)),
    ...allToolsFor('owner', { supply: true, ownerPage: true, invoiceIssuer: true }).flatMap(
      (section) => section.items.map((row) => row.label),
    ),
  ]);
  test('a page is found by the word the menu shows, under the row or page that holds it', () => {
    for (const role of roles) {
      const links = menuPaletteLinks(role, true, workspace, {
        supply: true,
        programmeApplications: true,
        ownerPage: true,
      });
      const ids = links.map((link) => link.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const link of links)
        if (link.detail !== 'Account') expect(words.has(link.label), link.label).toBe(true);
    }
    const owner = menuPaletteLinks('owner', true, workspace, { ownerPage: true });
    expect(owner.find((link) => link.id === 'workspace-controls')).toMatchObject({
      label: 'Team and Access',
      detail: 'Business',
    });
    expect(owner.find((link) => link.id === 'ops-health')).toMatchObject({
      label: 'Health',
      detail: 'System Status',
    });
    expect(owner.find((link) => link.id === 'allTools')?.href).toBe(
      `/operator/all-tools?workspace=${workspace}`,
    );
    expect(owner.find((link) => link.id === 'workspace-missions')?.detail).toBe('Commercial Work');
  });
  test('Ctrl K reaches Assistance for an operator, who has no Settings page (through All Tools)', () => {
    const links = menuPaletteLinks('operator', true, '', {});
    expect(links.find((link) => link.id === 'workspace-ai')).toMatchObject({
      label: 'Assistance',
      href: '/operator/assistance',
    });
  });
  test('the owner page is not listed while it is switched off', () => {
    expect(
      menuPaletteLinks('owner', true, '', { ownerPage: false }).some((link) => link.id === 'owner'),
    ).toBe(false);
  });
  test('the account menu pages come last, under Account', () => {
    const links = menuPaletteLinks('viewer', true, '');
    expect(links[links.length - 1]).toMatchObject({
      id: 'workspace-authenticator',
      detail: 'Account',
    });
    expect(teamAccountPlaces('viewer').map((place) => place.id)).toEqual([
      'workspace-authenticator',
    ]);
  });
});

describe('one word and one casing for a place', () => {
  test('the page and the page title are both "Team and Access", Title Case, with "and" not an ampersand', () => {
    expect(page('team').label).toBe('Team and Access');
    expect(deskGroups.team.title).toBe(page('team').label);
    expect(deskGroups.status.title).toBe(page('status').label);
    expect(deskGroups.settings.title).toBe(page('settings').label);
    expect(JSON.stringify(staffMap)).not.toContain('&');
  });
  test('the Settings page has no segment called "Settings"; segments and places use the same words in order', () => {
    const labels = deskGroups.settings.segments.map((segment) => segment.label);
    expect(labels).not.toContain('Settings');
    expect(labels[0]).toBe('Routes and Settings');
    expect(deskTabTitle('workspace-settings')).toBe('Routes and Settings');
    for (const key of ['companies', 'team', 'settings', 'status'] as const)
      expect(deskGroups[key].segments.map((segment) => segment.label)).toEqual(
        page(key).places.map((place) => place.label),
      );
  });
  test('every menu word is Title Case where it has more than one word', () => {
    for (const label of [...staffMap.map((row) => row.label), ...pages.map((item) => item.label)])
      for (const word of label.split(' '))
        expect(/^[A-Z]/.test(word) || word === 'and', label).toBe(true);
  });
  test('every section with an address is a place of a page or in the account menu', () => {
    const ids = new Set(pages.flatMap((item) => item.places.map((place) => place.id)));
    for (const id of Object.keys(operatorSlugs))
      expect(ids.has(id as TeamPlaceId) || id === 'workspace-authenticator', id).toBe(true);
    expect(workspaceSections).toHaveLength(18);
  });
});

describe('the workspace switch (work-log follow-up, KI-65 cause)', () => {
  test('the list is in one order whatever order it was read in', () => {
    const a = { id: '2', name: 'beta works' };
    const b = { id: '1', name: 'Alpha Trading' };
    const c = { id: '3', name: 'Alpha Trading' };
    const d = { id: '4', name: 'Workspace 10' };
    const e = { id: '5', name: 'Workspace 9' };
    const sorted = [b, c, a, e, d];
    expect(sortTeamWorkspaces([a, b, c, d, e])).toEqual(sorted);
    expect(sortTeamWorkspaces([e, d, c, b, a])).toEqual(sorted);
    const given = [a, b];
    sortTeamWorkspaces(given);
    expect(given).toEqual([a, b]);
  });
  test('a choice on a page that does not mount the workspace opens that page for the chosen workspace', () => {
    const to = (path: string) => teamPageForWorkspace(path, workspace);
    expect(to('/operator/inbox')).toBe(`/operator/inbox?workspace=${workspace}`);
    expect(to('/operator/all-tools')).toBe(`/operator/all-tools?workspace=${workspace}`);
    expect(to('/operator/supply')).toBe(`/operator/supply?workspace=${workspace}`);
    expect(to('/operator/missions/abc')).toBe(`/operator/missions?workspace=${workspace}`);
    expect(to('/operator/supply/missions/abc')).toBe(`/operator/supply?workspace=${workspace}`);
    expect(to('/operator/owner')).toBe(`/operator/owner?workspace=${workspace}`);
    expect(to('/operator')).toBe(`/operator?workspace=${workspace}`);
    expect(to('/elsewhere')).toBe(`/operator?workspace=${workspace}`);
  });
});
