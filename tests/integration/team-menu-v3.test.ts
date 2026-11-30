import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { canTriage } from '../../apps/web/lib/problem-report-queue';
import { operatorSlugs } from '../../apps/web/lib/operator-urls';
import { uxSwitchNames, uxSwitchOn } from '../../apps/web/lib/ux-switches';
import { switchRegistry } from '../../apps/web/lib/owner-switches';
import {
  allToolsFor,
  menuGroupsFor,
  menuItemForAddress,
  menuItemHref,
  menuItemIsOwnPage,
  menuPaletteLinks,
  menuPlacesFor,
  placeHref,
  staffMap,
  teamAccountPlaces,
  type MenuItem,
  type MenuItemKey,
  type TeamPlaceId,
} from '../../apps/web/lib/ux/team-map';
import { canOpenInbox, inboxHref, inboxTabIds } from '../../apps/web/lib/ux/team-inbox';
import { sortTeamWorkspaces, teamPageForWorkspace } from '../../apps/web/lib/ux/team-desk-v41';
import { deskGroups, deskTabTitle } from '../../apps/web/lib/ux/page-pattern';
import { workspaceSections } from '../../apps/web/lib/workspace-navigation';

// The staff map (Operator OS Option D): five destinations and an All Tools index. Navigation only regroups the same
// places, so no role gains or loses a place and no address moves (the per-role union is held by
// option-d-staff-reach.test.ts against the menu v3 baseline).
const roles = ['owner', 'admin', 'operator', 'reviewer', 'viewer', null] as const;
const workspace = '123e4567-e89b-42d3-a456-426614174000';
const read = (path: string) =>
  readFileSync(new URL(`../../apps/web/${path}`, import.meta.url), 'utf8');
const items = staffMap.flatMap((group) => group.items);
const item = (key: MenuItemKey): MenuItem => items.find((entry) => entry.key === key)!;
const keysFor = (role: string | null, options = {}) =>
  menuGroupsFor(role, options).flatMap((group) => group.items.map((entry) => entry.key));

describe('five destinations in order, and an All Tools index at the foot', () => {
  test('the groups and their rows, with the headings Today and the foot do not carry', () => {
    expect(staffMap.map((group) => [group.key, group.label])).toEqual([
      ['today', ''],
      ['commercial', 'Commercial Work'],
      ['delegations', 'Delegations'],
      ['network', 'Network'],
      ['business', 'Business'],
      ['tools', ''],
    ]);
    expect(staffMap.map((group) => group.items.map((entry) => entry.label))).toEqual([
      ['Today'],
      ['Missions', 'Meetings', 'Inbox'],
      ['Programmes'],
      ['Companies', 'Supply', 'Helpers'],
      ['Money', 'Reports', 'Routes & Settings', 'Team & Access', 'System Status'],
      ['All Tools'],
    ]);
  });
  test('Business has exactly five items; every row is one link with an owned icon', () => {
    expect(staffMap.find((group) => group.key === 'business')!.items).toHaveLength(5);
    const icons = ['home', 'mission', 'calendar', 'inbox', 'trip', 'company', 'library', 'network'];
    icons.push('progress', 'document', 'settings', 'people', 'shield', 'grid');
    expect(items.map((entry) => entry.icon).sort()).toEqual([...icons].sort());
  });
  test('each role sees only rows it may open; no group is drawn empty', () => {
    expect(keysFor('owner')).toEqual([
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
    expect(keysFor('admin')).toEqual(keysFor('owner'));
    expect(keysFor('operator')).toEqual([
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
    expect(keysFor('reviewer')).toEqual([
      'today',
      'missions',
      'meetings',
      'companies',
      'helpers',
      'money',
      'reports',
      'allTools',
    ]);
    // A viewer sees exactly Today, Missions, Meetings, Companies, Money, Reports and All Tools.
    expect(keysFor('viewer')).toEqual([
      'today',
      'missions',
      'meetings',
      'companies',
      'money',
      'reports',
      'allTools',
    ]);
    for (const role of roles)
      for (const group of menuGroupsFor(role, { supply: true, programmeApplications: true }))
        expect(group.items.length).toBeGreaterThan(0);
  });
  test('with the role unknown (server render) only what a viewer may open is listed', () => {
    expect(keysFor(null, { supply: true, programmeApplications: true })).toEqual(keysFor('viewer'));
  });
  test('each row leads to a place the role may open', () => {
    for (const role of roles)
      for (const entry of menuGroupsFor(role, {}).flatMap((group) => group.items)) {
        if (entry.special) continue;
        const places = menuPlacesFor(entry, role);
        expect(places.length, `${role} ${entry.key}`).toBeGreaterThan(0);
      }
  });
  test('Delegations shows for owner and admin only, and only while applications are offered', () => {
    for (const role of roles) {
      expect(keysFor(role, {}).includes('programmes')).toBe(false);
      expect(keysFor(role, { programmeApplications: true }).includes('programmes')).toBe(
        role === 'owner' || role === 'admin',
      );
    }
    expect(menuGroupsFor('owner', {}).some((group) => group.key === 'delegations')).toBe(false);
  });
  test('Supply is listed only while its pages exist, and for a signed-in role', () => {
    for (const role of roles) {
      expect(keysFor(role, {}).includes('supply')).toBe(false);
      expect(keysFor(role, { supply: true }).includes('supply')).toBe(role !== null);
    }
  });
  test('Inbox is for the roles that triage (the same rule as canTriage and canOpenInbox)', () => {
    for (const role of roles) {
      expect(keysFor(role).includes('inbox')).toBe(canTriage(role));
      expect(canOpenInbox(role)).toBe(canTriage(role));
    }
  });
  test('Routes & Settings and Team & Access are for owner and admin, whatever the places inside allow', () => {
    for (const role of ['operator', 'reviewer', 'viewer', null] as const) {
      expect(keysFor(role)).not.toContain('settings');
      expect(keysFor(role)).not.toContain('team');
    }
    // Assistance is open to an operator, who reaches it through All Tools (and Ctrl K).
    const assistance = allToolsFor('operator').flatMap((section) => section.items);
    expect(assistance.some((row) => row.id === 'workspace-ai')).toBe(true);
  });
});

describe('addresses are the ones every earlier link used, with the chosen workspace kept', () => {
  test('every row leads to its first allowed place, Inbox to the Inbox page and Programmes to Delegations', () => {
    for (const urls of [true, false]) {
      expect(menuItemHref(item('today'), 'owner', urls, workspace)).toBe(
        `/operator?workspace=${workspace}`,
      );
      expect(menuItemHref(item('missions'), 'owner', urls, '')).toBe(
        placeHref('workspace-missions', urls, ''),
      );
      expect(menuItemHref(item('team'), 'owner', urls, '')).toBe(
        placeHref('workspace-controls', urls, ''),
      );
      expect(menuItemHref(item('team'), 'admin', urls, '')).toBe(
        placeHref('workspace-audit', urls, ''),
      );
      expect(menuItemHref(item('status'), 'operator', urls, '')).toBe(
        placeHref('workspace-operations', urls, ''),
      );
    }
    expect(menuItemHref(item('inbox'), 'owner', true, workspace)).toBe(inboxHref(workspace));
    // Guardian G78, option B: the row opens the Delegations overview (its Applications view links to the list).
    expect(menuItemHref(item('programmes'), 'admin', true, workspace)).toBe(
      `/operator/delegations?workspace=${workspace}`,
    );
    expect(menuItemHref(item('programmes'), 'owner', false, '')).toBe('/operator/delegations');
    expect(menuItemHref(item('supply'), 'owner', true, workspace)).toBe(
      `/operator/supply?workspace=${workspace}`,
    );
    expect(menuItemHref(item('allTools'), 'viewer', true, workspace)).toBe(
      `/operator/all-tools?workspace=${workspace}`,
    );
  });
  test('without the Inbox page, Inbox and Programmes open the Settings tabs that hold the lists', () => {
    const options = { inboxPage: false, problemReports: true };
    expect(menuItemHref(item('inbox'), 'owner', true, '', options)).toBe(
      '/operator/settings?tab=settings-reports',
    );
    expect(menuItemHref(item('inbox'), 'owner', true, '', { inboxPage: false })).toBe(
      '/operator/settings?tab=settings-erasure',
    );
    expect(menuItemHref(item('programmes'), 'owner', true, '', options)).toBe(
      '/operator/settings?tab=settings-applications',
    );
    expect(menuItemHref(item('programmes'), 'owner', false, '', options)).toBe(
      '/operator?tab=settings-applications#workspace-settings',
    );
  });
});

describe('which item is lit for each address', () => {
  const lit = (
    role: string | null,
    pathname: string,
    place: TeamPlaceId = 'home',
    extra: { search?: string; hash?: string } = {},
    options = { supply: true, programmeApplications: true, ownerPage: true },
  ) => menuItemForAddress({ place, pathname, ...extra }, role, options);
  test('every place lights the row that holds it', () => {
    const expected: Record<string, MenuItemKey> = {
      home: 'today',
      'workspace-missions': 'missions',
      'workspace-meetings': 'meetings',
      'workspace-research': 'companies',
      'workspace-sources': 'companies',
      'workspace-evidence': 'companies',
      'workspace-network': 'helpers',
      'workspace-commercial': 'money',
      'workspace-delivery': 'reports',
      'workspace-settings': 'settings',
      'workspace-ai': 'settings',
      'ops-center': 'settings',
      owner: 'settings',
      'workspace-controls': 'team',
      'workspace-audit': 'team',
      'workspace-operations': 'status',
      'ops-dashboard': 'status',
      'ops-health': 'status',
      'ops-gates': 'status',
    };
    for (const [place, key] of Object.entries(expected))
      expect(lit('owner', '/operator', place as TeamPlaceId), place).toBe(key);
  });
  test('a mission page is inside Missions; the Authenticator and Problem Reports light nothing', () => {
    expect(lit('owner', '/operator/missions/abc', 'workspace-missions')).toBe('missions');
    expect(lit('owner', '/operator/authenticator', 'workspace-authenticator')).toBe('none');
    expect(lit('owner', '/operator/problem-reports')).toBe('none');
    expect(lit('owner', '/operator/problem-reports/team')).toBe('none');
  });
  test('Invoice Issuer lights Money, All Tools lights only on its own page', () => {
    expect(lit('owner', '/operator/invoice-issuer')).toBe('money');
    expect(lit('owner', '/operator/all-tools')).toBe('allTools');
    expect(lit('viewer', '/operator/all-tools')).toBe('allTools');
    expect(lit('owner', '/operator')).toBe('today');
  });
  test('Supply pages light Supply, never Today or Missions', () => {
    for (const path of [
      '/operator/supply',
      '/operator/supply/do-not-contact',
      '/operator/supply/missions/m1',
    ])
      expect(lit('owner', path)).toBe('supply');
    expect(lit('owner', '/operator/supply', 'home', {}, { supply: false } as never)).toBe('none');
  });
  test('the Inbox page lights Inbox, and its applications tab lights Programmes', () => {
    expect(lit('owner', '/operator/inbox')).toBe('inbox');
    expect(lit('admin', '/operator/inbox', 'home', { search: '?tab=reports' })).toBe('inbox');
    expect(lit('admin', '/operator/inbox', 'home', { search: '?tab=applications' })).toBe(
      'programmes',
    );
    expect(lit('admin', '/operator/inbox', 'home', { hash: '#programme-application-queue' })).toBe(
      'programmes',
    );
    // Without Delegations (applications not offered) the same address lights Inbox, never a hidden row.
    expect(
      lit('admin', '/operator/inbox', 'home', { search: '?tab=applications' }, {} as never),
    ).toBe('inbox');
    expect(lit('operator', '/operator/inbox')).toBe('none');
  });
  test('the Delegations overview and both programme pages light Programmes, for the roles that see it', () => {
    const programme = '0f8fad5b-d9cb-469f-a165-70867728950e';
    const pages = [
      '/operator/delegations',
      `/operator/delegations/corridra/${programme}`,
      `/operator/delegations/independent/${programme}`,
    ];
    for (const path of pages) {
      expect(lit('owner', path), path).toBe('programmes');
      expect(lit('admin', path, 'home', { search: `?workspace=${workspace}` }), path).toBe(
        'programmes',
      );
      // A role without the row (or with applications not offered) has nothing lit, never a hidden row.
      for (const role of ['operator', 'reviewer', 'viewer', null])
        expect(lit(role, path), `${role} ${path}`).toBe('none');
      expect(lit('owner', path, 'home', {}, {} as never), path).toBe('none');
    }
    // "page" on the overview only; a programme page is inside it.
    const row = item('programmes');
    expect(menuItemIsOwnPage(row, 'owner', 'home', '/operator/delegations')).toBe(true);
    expect(menuItemIsOwnPage(row, 'owner', 'home', pages[1]!)).toBe(false);
    expect(menuItemIsOwnPage(row, 'owner', 'home', pages[2]!)).toBe(false);
    // The Inbox applications tab stays "page" for Programmes, as before.
    expect(menuItemIsOwnPage(row, 'owner', 'home', '/operator/inbox')).toBe(true);
  });
  test('no other row lights differently: Inbox, Supply, All Tools and the workspace sections as before', () => {
    const allOn = { supply: true, programmeApplications: true, ownerPage: true };
    const rows: [string | null, string, TeamPlaceId, { search?: string; hash?: string }, string][] =
      [
        ['owner', '/operator/inbox', 'home', {}, 'inbox'],
        ['owner', '/operator/inbox', 'home', { search: '?tab=erasure' }, 'inbox'],
        ['owner', '/operator/inbox', 'home', { search: '?tab=helpers' }, 'inbox'],
        ['owner', '/operator/inbox', 'home', { search: '?tab=applications' }, 'programmes'],
        [
          'admin',
          '/operator/inbox',
          'home',
          { hash: '#programme-application-queue' },
          'programmes',
        ],
        ['operator', '/operator/inbox', 'home', { search: '?tab=applications' }, 'none'],
        ['owner', '/operator/supply', 'home', {}, 'supply'],
        ['operator', '/operator/supply/do-not-contact', 'home', {}, 'supply'],
        ['viewer', '/operator/supply/missions/m1', 'home', {}, 'supply'],
        ['owner', '/operator/all-tools', 'home', {}, 'allTools'],
        ['viewer', '/operator/all-tools', 'home', {}, 'allTools'],
        ['owner', '/operator', 'home', {}, 'today'],
        ['owner', '/operator/missions', 'workspace-missions', {}, 'missions'],
        ['viewer', '/operator/meetings', 'workspace-meetings', {}, 'meetings'],
        ['operator', '/operator/sources', 'workspace-sources', {}, 'companies'],
        ['owner', '/operator/network', 'workspace-network', {}, 'helpers'],
        ['viewer', '/operator/commercial', 'workspace-commercial', {}, 'money'],
        ['owner', '/operator/invoice-issuer', 'home', {}, 'money'],
        ['reviewer', '/operator/delivery', 'workspace-delivery', {}, 'reports'],
        ['owner', '/operator/settings', 'workspace-settings', {}, 'settings'],
        [
          'owner',
          '/operator/settings',
          'workspace-settings',
          { search: '?tab=settings-erasure' },
          'inbox',
        ],
        [
          'owner',
          '/operator/settings',
          'workspace-settings',
          { search: '?tab=settings-applications' },
          'programmes',
        ],
        ['admin', '/operator/audit', 'workspace-audit', {}, 'team'],
        ['operator', '/operator/operations', 'workspace-operations', {}, 'status'],
        ['owner', '/operator/problem-reports', 'home', {}, 'none'],
      ];
    for (const [role, pathname, place, extra, key] of rows)
      expect(
        lit(role, pathname, place, extra, allOn),
        `${role} ${pathname} ${JSON.stringify(extra)}`,
      ).toBe(key);
  });
  test('the Inbox tabs for paid services and company link requests light Inbox', () => {
    expect(inboxTabIds).toContain('services');
    expect(inboxTabIds).toContain('links');
    for (const tab of ['services', 'links'])
      expect(lit('owner', '/operator/inbox', 'home', { search: `?tab=${tab}` })).toBe('inbox');
  });
  test('Settings on an old queue tab lights Inbox, or Programmes for applications', () => {
    const inSettings = (search: string, hash = '') =>
      lit('owner', '/operator/settings', 'workspace-settings', { search, hash });
    expect(inSettings('?tab=settings-erasure')).toBe('inbox');
    expect(inSettings('?tab=settings-reports')).toBe('inbox');
    expect(inSettings('?tab=settings-applications')).toBe('programmes');
    expect(inSettings('', '#problem-report-queue')).toBe('inbox');
    expect(inSettings('', '#programme-application-queue')).toBe('programmes');
    expect(inSettings('?tab=settings-routes')).toBe('settings');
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
  test('it no longer chooses the menu: one renderer, read only for the three page-body handshakes', () => {
    const layout = read('app/operator/layout.tsx');
    expect(layout).toContain("const deskV41 = uxSwitchOn('CORRIDRA_UX_TEAM_DESK_V41');");
    // (a) the context for page bodies and (b) the workspace list, read only while it is on, so two selects never share an id.
    expect(layout).toContain('deskV41={deskV41}');
    expect(layout).toContain('workspaces={deskV41 ? await teamWorkspaces() : []}');
    // (c) whether the Inbox page exists.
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
    const workspaceBody = read('app/operator/workspace.tsx');
    expect(workspaceBody).toMatch(/\{menuV3 \? null : \(\s*<div className="operator-toolbar">/);
    // One guarded change of workspace, shared by the toolbar select and the one in the menu; one id.
    expect(workspaceBody).toContain('choose: (next) => chooseRef.current(next),');
    expect(workspaceBody.match(/Switch workspace\? Unsaved entries/g)).toHaveLength(1);
    expect(workspaceBody.match(/id="operator-workspace-select"/g)).toHaveLength(1);
    expect(sidebar.match(/id="operator-workspace-select"/g)).toHaveLength(1);
    expect(sidebar).toContain('switcher ? switcher.choose(id) :');
  });
  test('the sidebar says where the person is after a workspace change, once, politely', () => {
    const sidebar = read('components/ux/team-sidebar.tsx');
    expect(sidebar).toContain('role="status"');
    expect(sidebar).toContain('`Now in ${name}.`');
  });
});

describe('the search palette lists the places of the staff map', () => {
  const words = new Set([
    ...items.map((entry) => entry.label),
    ...items.flatMap((entry) => entry.places.map((place) => place.label)),
    ...allToolsFor('owner', { supply: true, ownerPage: true, invoiceIssuer: true }).flatMap(
      (section) => section.items.map((row) => row.label),
    ),
  ]);
  test('a page is found by the word the menu shows, under the group or row that holds it', () => {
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
      label: 'Team & Access',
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
  test('Ctrl K reaches Assistance for an operator, who has no Settings row (through All Tools)', () => {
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
  test('the menu row and the page title are both "Team & Access", Title Case', () => {
    expect(item('team').label).toBe('Team & Access');
    expect(deskGroups.team.title).toBe(item('team').label);
    expect(deskGroups.status.title).toBe(item('status').label);
    expect(deskGroups.settings.title).toBe(item('settings').label);
  });
  test('the Settings page has no segment called "Settings"; segments and places use the same words in order', () => {
    const labels = deskGroups.settings.segments.map((segment) => segment.label);
    expect(labels).not.toContain('Settings');
    expect(labels[0]).toBe('Routes & Settings');
    expect(deskTabTitle('workspace-settings')).toBe('Routes & Settings');
    for (const key of ['companies', 'team', 'settings', 'status'] as const)
      expect(deskGroups[key].segments.map((segment) => segment.label)).toEqual(
        item(key).places.map((place) => place.label),
      );
  });
  test('every menu word is Title Case where it has more than one word', () => {
    for (const entry of items)
      for (const word of entry.label.split(' '))
        expect(/^[A-Z&]/.test(word) || word === 'and', entry.label).toBe(true);
  });
  test('every section with an address is a row, a segment or in the account menu', () => {
    const ids = new Set(items.flatMap((entry) => entry.places.map((place) => place.id)));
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
