// Where each staff place is found and who may open it: the role gates (`placeAllowed`), the address of a place
// (`placeHref`), the account menu's pages, and the Option D staff map below (team-map v5, see the comment there).
// Every workspace section, the owner page and the mission page keep their address; this file only says where each
// one is found. Navigation never grants access: a place is listed only for a role that may open it, and the server
// still decides. Owner: S4.
import { sectionAllowedFor, teamSectionHref, workspaceQuery } from './shells';
import { canOpenInbox, inboxElementAddresses, inboxHref, inboxPath } from './team-inbox';
import { workspaceSections } from '../workspace-navigation';
import { teamProblemReportsPath } from './team-help';

type SectionId = (typeof workspaceSections)[number]['id'];
/** A place is a workspace section, the workspace home (''), or the owner page. */
export type TeamPlaceId = SectionId | 'home' | 'owner';

export type TeamPlace = { id: TeamPlaceId; label: string };

export function placeAllowed(id: TeamPlaceId, role: string | null): boolean {
  if (id === 'home') return true;
  if (id === 'owner') return role === null ? false : role === 'owner' || role === 'admin';
  return sectionAllowedFor(id, role);
}

export function placeAllowedStrict(id: TeamPlaceId, role: string | null): boolean {
  if (id === 'home') return true;
  if (role === null) {
    const roles = workspaceSections.find((entry) => entry.id === id)?.roles as
      readonly string[] | undefined;
    return !!roles?.includes('viewer');
  }
  return placeAllowed(id, role);
}

/**
 * The address of a place. A section uses its address word (or the `#` link when section addresses
 * are off), the workspace home is `/operator` and the owner page is `/operator/owner`. The chosen
 * workspace is kept in each.
 */
export function placeHref(id: TeamPlaceId, urls: boolean, workspace = ''): string {
  if (id === 'owner') return '/operator/owner';
  return teamSectionHref(id === 'home' ? undefined : id, urls, workspace);
}

/**
 * The places the avatar menu carries: the Authenticator for every role. Health and Readiness are for owner and admin
 * only (the sections' roles, and the server turns anyone else away); they find those two in Admin, so the menu offers
 * them to no one. With the role unknown only what every role may open is offered.
 */
const accountPlaces: readonly TeamPlace[] = [
  { id: 'workspace-authenticator', label: 'Authenticator' },
  { id: 'ops-health', label: 'Health' },
  { id: 'ops-gates', label: 'Readiness' },
];
export function teamAccountPlaces(role: string | null): TeamPlace[] {
  const admin = role === 'owner' || role === 'admin';
  return accountPlaces.filter(
    (place) =>
      placeAllowedStrict(place.id, role) &&
      !(admin && (place.id === 'ops-health' || place.id === 'ops-gates')),
  );
}

/**
 * The avatar menu's place links, with their addresses and which one is the current page: what the menu renders, so a
 * test can walk them without opening it. `current` is the place in view (a `#` part or a section address), if any.
 */
export function teamAccountLinks(
  role: string | null,
  urls: boolean,
  workspace = '',
  current: TeamPlaceId | '' = '',
  problemReports?: { current: boolean },
): { id: TeamPlaceId | 'problem-reports'; label: string; href: string; current: boolean }[] {
  const places = teamAccountPlaces(role).map((place) => ({
    id: place.id,
    label: place.label,
    href: placeHref(place.id, urls, workspace),
    current: place.id === current,
  }));
  // Their own problem reports, for every role, only where Report a Problem is offered. The fourth row at most.
  return problemReports
    ? [
        ...places,
        {
          id: 'problem-reports',
          label: 'Your Problem Reports',
          href: teamProblemReportsPath + workspaceQuery(workspace),
          current: problemReports.current,
        },
      ]
    : places;
}

// The staff map of Operator OS Option D (docs/revamp/specs/operator-os-option-d/IMPLEMENTATION.md section 3): five
// destinations (Today, Commercial Work, Delegations, Network, Business) and an All Tools index at the foot. Every
// row is one link; there is no second level. The same seventeen places keep their address and the role gate each
// one had: a place that is not a row of its own is a segment of the row that holds it (the page draws the segments
// under its title) and is listed in All Tools. The Authenticator stays in the account menu. Navigation never grants
// access: a place is listed only for a role that may open it, and the server still decides.
export type MenuGroupKey =
  'today' | 'commercial' | 'delegations' | 'network' | 'business' | 'tools';
export type MenuItemKey =
  | 'today'
  | 'missions'
  | 'meetings'
  | 'inbox'
  | 'programmes'
  | 'companies'
  | 'supply'
  | 'helpers'
  | 'money'
  | 'reports'
  | 'settings'
  | 'team'
  | 'status'
  | 'allTools';
export type MenuItem = {
  key: MenuItemKey;
  label: string;
  icon: string;
  /** The places reached through this item, in order. The first one the role may open is where the item leads. */
  places: readonly TeamPlace[];
  /**
   * An item that is not one of the seventeen places: the Inbox page, the Delegations pages (Programmes), the Supply
   * Sources pages and the All Tools index.
   */
  special?: 'inbox' | 'supply' | 'programmes' | 'allTools';
  /** Shown to owner and admin only, whatever the places inside it allow another role. */
  adminOnly?: true;
};
/** `label` is empty for Today and the foot: a heading "Today" over a row "Today" would be read twice. */
export type MenuGroup = { key: MenuGroupKey; label: string; items: readonly MenuItem[] };

export const staffMap: readonly MenuGroup[] = [
  {
    key: 'today',
    label: '',
    items: [
      { key: 'today', label: 'Today', icon: 'home', places: [{ id: 'home', label: 'Today' }] },
    ],
  },
  {
    key: 'commercial',
    label: 'Commercial Work',
    items: [
      {
        key: 'missions',
        label: 'Missions',
        icon: 'mission',
        places: [{ id: 'workspace-missions', label: 'Missions' }],
      },
      {
        key: 'meetings',
        label: 'Meetings',
        icon: 'calendar',
        places: [{ id: 'workspace-meetings', label: 'Meetings' }],
      },
      { key: 'inbox', label: 'Inbox', icon: 'inbox', places: [], special: 'inbox' },
    ],
  },
  {
    key: 'delegations',
    label: 'Delegations',
    items: [
      { key: 'programmes', label: 'Programmes', icon: 'trip', places: [], special: 'programmes' },
    ],
  },
  {
    key: 'network',
    label: 'Network',
    items: [
      {
        key: 'companies',
        label: 'Companies',
        icon: 'company',
        places: [
          { id: 'workspace-research', label: 'Companies' },
          { id: 'workspace-sources', label: 'Sources and Claims' },
          { id: 'workspace-evidence', label: 'Evidence Review' },
        ],
      },
      { key: 'supply', label: 'Supply', icon: 'library', places: [], special: 'supply' },
      {
        key: 'helpers',
        label: 'Helpers',
        icon: 'network',
        places: [{ id: 'workspace-network', label: 'Helpers' }],
      },
    ],
  },
  {
    key: 'business',
    label: 'Business',
    items: [
      {
        key: 'money',
        label: 'Money',
        icon: 'progress',
        places: [{ id: 'workspace-commercial', label: 'Money' }],
      },
      {
        key: 'reports',
        label: 'Reports',
        icon: 'document',
        places: [{ id: 'workspace-delivery', label: 'Reports' }],
      },
      {
        key: 'settings',
        label: 'Routes & Settings',
        icon: 'settings',
        adminOnly: true,
        places: [
          { id: 'workspace-settings', label: 'Routes & Settings' },
          { id: 'workspace-ai', label: 'Assistance' },
          { id: 'ops-center', label: 'Control Center' },
          { id: 'owner', label: 'Owner Controls' },
        ],
      },
      {
        key: 'team',
        label: 'Team & Access',
        icon: 'people',
        adminOnly: true,
        places: [
          { id: 'workspace-controls', label: 'Team & Access' },
          { id: 'workspace-audit', label: 'Audit' },
        ],
      },
      {
        key: 'status',
        label: 'System Status',
        icon: 'shield',
        places: [
          { id: 'workspace-operations', label: 'Operations' },
          { id: 'ops-dashboard', label: 'Dashboard' },
          { id: 'ops-health', label: 'Health' },
          { id: 'ops-gates', label: 'Readiness' },
        ],
      },
    ],
  },
  {
    key: 'tools',
    label: '',
    items: [{ key: 'allTools', label: 'All Tools', icon: 'grid', places: [], special: 'allTools' }],
  },
];

/**
 * What the server tells the menu. `supply`: the Supply Sources pages exist (CORRIDRA_SUPPLY_SOURCES).
 * `problemReports`: Report a Problem is offered. `inboxPage`: the Inbox page exists (it needs the team desk
 * switch, which still guards the page body; default true), otherwise Inbox and Programmes open the Settings tabs
 * that held those lists. `programmeApplications`: the applications list is offered, so Delegations has its one
 * row. `ownerPage`: the owner page is on. `invoiceIssuer`: the issuer page exists.
 */
export type MenuOptions = {
  supply?: boolean;
  problemReports?: boolean;
  inboxPage?: boolean;
  programmeApplications?: boolean;
  ownerPage?: boolean;
  invoiceIssuer?: boolean;
};

/** The Settings sub-tabs that hold the queues (SubTabs ids in app/operator/workspace.tsx) and the old `#` addresses inside them. */
export const inboxTabs = ['settings-erasure', 'settings-reports', 'settings-applications'] as const;
/** The old `#` addresses of the queues: the elements (one list with the Inbox page, team-inbox.ts) and the tabs. */
const inboxFragments = [...inboxElementAddresses, ...inboxTabs] as const;
export const supplyPath = '/operator/supply';
export const allToolsPath = '/operator/all-tools';
export const delegationsPath = '/operator/delegations';

/**
 * The Settings tab that led the queues before the Inbox had its own page (unit D18): problem reports where that tab
 * exists, otherwise erasure requests. An old link to it still lights Inbox while the workspace sends it on.
 */
export function inboxLeadTab(options: MenuOptions = {}): (typeof inboxTabs)[number] {
  return options.problemReports ? 'settings-reports' : 'settings-erasure';
}

/** The places of an item the role may open, in order: its segments. Empty for the special rows. */
export function menuPlacesFor(item: MenuItem, role: string | null): TeamPlace[] {
  return item.places.filter((place) => placeAllowedStrict(place.id, role));
}

function menuItemShown(item: MenuItem, role: string | null, options: MenuOptions): boolean {
  const admin = role === 'owner' || role === 'admin';
  if (item.special === 'allTools') return true;
  // Inbox: the same rule as the queues (canTriage in lib/problem-report-queue.ts; a test holds them equal).
  if (item.special === 'inbox') return canOpenInbox(role);
  // Programmes: shown as before, to owner and admin while the applications list is offered (Guardian G78, option B).
  // It opens the Delegations overview, whose Applications view links to that list.
  if (item.special === 'programmes') return admin && !!options.programmeApplications;
  // Supply: the page exists only while its switch is on; a signed-in member of the workspace may open it.
  if (item.special === 'supply') return !!options.supply && role !== null;
  if (item.adminOnly && !admin) return false;
  return menuPlacesFor(item, role).length > 0;
}

/** The groups a role sees, each with the items it may open. A group with no item is not drawn. */
export function menuGroupsFor(role: string | null, options: MenuOptions = {}): MenuGroup[] {
  return staffMap
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => menuItemShown(item, role, options)),
    }))
    .filter((group) => group.items.length > 0);
}

/** The address with the Settings sub-tab chosen (?tab=, kept before any # part), so a fresh visit lands on that tab. */
function withSettingsTab(href: string, tab: string): string {
  const [path = '', hash] = href.split('#') as [string, string | undefined];
  const joined = path + (path.includes('?') ? '&' : '?') + 'tab=' + tab;
  return hash === undefined ? joined : joined + '#' + hash;
}

/** Where a menu item leads for a role: the address every earlier link to that place already used. */
export function menuItemHref(
  item: MenuItem,
  role: string | null,
  urls: boolean,
  workspace = '',
  options: MenuOptions = {},
): string {
  const inboxPage = options.inboxPage !== false;
  if (item.special === 'inbox')
    return inboxPage
      ? inboxHref(workspace)
      : withSettingsTab(placeHref('workspace-settings', urls, workspace), inboxLeadTab(options));
  // Without the Inbox page the Delegations overview has no Applications link, so the row keeps the Settings tab
  // that holds the list.
  if (item.special === 'programmes')
    return inboxPage
      ? delegationsPath + workspaceQuery(workspace)
      : withSettingsTab(placeHref('workspace-settings', urls, workspace), 'settings-applications');
  if (item.special === 'supply') return supplyPath + workspaceQuery(workspace);
  if (item.special === 'allTools') return allToolsPath + workspaceQuery(workspace);
  const lead = menuPlacesFor(item, role)[0] ?? item.places[0]!;
  return placeHref(lead.id, urls, workspace);
}

/**
 * The menu item that is lit for an address. `place` is the section in view (`currentTeamSection`), with the workspace
 * home as `home`. Supply pages light Supply; the Delegations overview and its programme pages light Programmes; the
 * Inbox page lights Inbox, except on its applications tab (or the old applications address) which lights Programmes
 * as before; the Invoice Issuer lights Money; All Tools lights only on its
 * own page; the Authenticator and Problem Reports light nothing. A place inside a row (Control Center, Owner
 * Controls, Audit, Health and the rest) lights the row that holds it, for a role that sees the row.
 */
export function menuItemForAddress(
  address: { place: TeamPlaceId; pathname: string; search?: string; hash?: string },
  role: string | null,
  options: MenuOptions = {},
): MenuItemKey | 'none' {
  const groups = menuGroupsFor(role, options);
  const has = (key: MenuItemKey) =>
    groups.some((group) => group.items.some((item) => item.key === key));
  const first = /^\/operator\/([^/?#]+)/.exec(address.pathname)?.[1] ?? '';
  const tab = new URLSearchParams(address.search ?? '').get('tab') ?? '';
  const fragment = (address.hash ?? '').replace(/^#/, '');
  const applications =
    fragment === 'programme-application-queue' ||
    fragment === 'settings-applications' ||
    tab === 'applications' ||
    tab === 'settings-applications';
  if (first === 'all-tools') return 'allTools';
  if (first === 'supply') return has('supply') ? 'supply' : 'none';
  if (first === 'delegations') return has('programmes') ? 'programmes' : 'none';
  if (first === 'invoice-issuer') return has('money') ? 'money' : 'none';
  if (first === 'problem-reports') return 'none';
  if (first === 'inbox') {
    if (applications && has('programmes')) return 'programmes';
    return has('inbox') ? 'inbox' : 'none';
  }
  if (has('inbox')) {
    const inSettings = address.place === 'workspace-settings';
    const old =
      (inboxFragments as readonly string[]).includes(fragment) ||
      (inSettings && (inboxTabs as readonly string[]).includes(tab));
    if (old) return applications && has('programmes') ? 'programmes' : 'inbox';
  }
  for (const group of groups)
    for (const item of group.items)
      if (item.places.some((place) => place.id === address.place)) return item.key;
  return 'none';
}

/**
 * Whether the address in view is the row's own page, not a segment, another queue tab or a page inside it. Only then
 * is the row (or the breadcrumb) "page"; otherwise it is the parent of what is open.
 */
export function menuItemIsOwnPage(
  item: MenuItem,
  role: string | null,
  place: TeamPlaceId,
  pathname: string,
): boolean {
  if (item.special === 'supply') return pathname === supplyPath;
  if (item.special === 'allTools') return pathname === allToolsPath;
  if (item.special === 'inbox') return pathname === inboxPath;
  // The overview is the row's own page; the Inbox applications tab stays "page" as before.
  if (item.special === 'programmes') return pathname === delegationsPath || pathname === inboxPath;
  return menuPlacesFor(item, role)[0]?.id === place && !/^\/operator\/[^/]+\/[^/]+/.test(pathname);
}

/** One line of All Tools: a place a role may open, with its address and one plain line about it. */
export type AllToolsRow = { id: string; label: string; line: string; href: string };
export type AllToolsSection = { key: string; label: string; items: AllToolsRow[] };

/**
 * The All Tools index (/operator/all-tools): every page a role may open in this workspace, each once, grouped as
 * the menu is, in the order below. Built from the same gates as the menu, so no place is orphaned and none is
 * offered to a role that may not open it. With the role unknown only what every role may open is listed. A hidden
 * row is convenience only: a direct link still goes to the server. Helper Area is not listed (no entitlement read
 * in the shell).
 */
export function allToolsFor(
  role: string | null,
  options: MenuOptions & { urls?: boolean; workspace?: string } = {},
): AllToolsSection[] {
  const urls = options.urls ?? true;
  const workspace = options.workspace ?? '';
  const admin = role === 'owner' || role === 'admin';
  const place = (id: TeamPlaceId, label: string, line: string): AllToolsRow[] =>
    placeAllowedStrict(id, role) ? [{ id, label, line, href: placeHref(id, urls, workspace) }] : [];
  const page = (id: string, label: string, line: string, href: string): AllToolsRow => ({
    id,
    label,
    line,
    href,
  });
  const itemRow = (key: MenuItemKey, line: string): AllToolsRow[] => {
    const item = staffMap.flatMap((group) => group.items).find((entry) => entry.key === key)!;
    return menuItemShown(item, role, options)
      ? [page(key, item.label, line, menuItemHref(item, role, urls, workspace, options))]
      : [];
  };
  const sections: AllToolsSection[] = [
    {
      key: 'today',
      label: 'Today',
      items: place('home', 'Today', 'Your work and what needs action.'),
    },
    {
      key: 'commercial',
      label: 'Commercial Work',
      items: [
        ...place('workspace-missions', 'Missions', 'Open, assign and move customer missions.'),
        ...place('workspace-meetings', 'Meetings', 'Plan meetings and record what happened.'),
        ...itemRow('inbox', 'Problem reports, erasure requests and applications.'),
      ],
    },
    {
      key: 'delegations',
      label: 'Delegations',
      items: itemRow(
        'programmes',
        "Programmes Corridra runs and the independent organisers' public programmes, read only.",
      ),
    },
    {
      key: 'network',
      label: 'Network',
      items: [
        ...place('workspace-research', 'Companies', 'Search companies and their records.'),
        ...place('workspace-sources', 'Sources and Claims', 'Check where company facts came from.'),
        ...place('workspace-evidence', 'Evidence Review', 'Review evidence before it is trusted.'),
        ...itemRow('supply', 'Supplier sources and candidates.'),
        ...(options.supply && role !== null
          ? [
              page(
                'supply-dnc',
                'Do Not Contact',
                'See and manage contact blocks.',
                supplyPath + '/do-not-contact' + workspaceQuery(workspace),
              ),
            ]
          : []),
        ...place('workspace-network', 'Helpers', 'Helper invitations, tasks and reviews.'),
      ],
    },
    {
      key: 'business',
      label: 'Business',
      items: [
        ...place('workspace-commercial', 'Money', 'Fees, quotes, invoices and cash.'),
        // Reached from the owner page today: the owner, with the owner page on and the issuer switched on.
        ...(role === 'owner' && options.ownerPage && options.invoiceIssuer
          ? [
              page(
                'invoice-issuer',
                'Invoice Issuer',
                'Set the details shown on invoices.',
                '/operator/invoice-issuer' + workspaceQuery(workspace),
              ),
            ]
          : []),
        ...place('workspace-delivery', 'Reports', 'Prepare, review and share reports.'),
        ...place('workspace-settings', 'Routes & Settings', 'Route facts and workspace settings.'),
        ...place('ops-center', 'Control Center', 'Route readiness and release checks.'),
        ...(admin && options.ownerPage
          ? [
              page(
                'owner',
                'Owner Controls',
                'Restricted setup for the workspace owner.',
                placeHref('owner', urls, workspace),
              ),
            ]
          : []),
        ...place('workspace-ai', 'Assistance', 'Choose how assistance tools may be used.'),
        ...place('workspace-controls', 'Team & Access', 'Members, invitations and roles.'),
        ...place('workspace-audit', 'Audit', 'See who did what and when.'),
        ...place('workspace-operations', 'Operations', 'Check sent messages and retry failures.'),
        ...place('ops-dashboard', 'Dashboard', 'Operations overview.'),
        ...place('ops-health', 'Health', 'Check that services are running.'),
        ...place('ops-gates', 'Readiness', 'See what is ready to start.'),
      ],
    },
    {
      key: 'account',
      label: 'Account',
      items: [
        ...place('workspace-authenticator', 'Authenticator', 'Set up or reset your sign-in code.'),
        ...(options.problemReports
          ? [
              page(
                'problem-reports',
                'Your Problem Reports',
                'Problems you reported and the answers.',
                teamProblemReportsPath + workspaceQuery(workspace),
              ),
            ]
          : []),
      ],
    },
  ];
  return sections.filter((section) => section.items.length > 0);
}

/**
 * Every place the menu reaches for a role, for the search palette: the same rows, words and addresses as the
 * menu, so a search finds a page by the word the menu shows. A place that is the row itself is described by its
 * group; a segment is described by its row. The pages of the account menu come last under "Account".
 * Convenience only: a place is listed for a role that may open it.
 */
export function menuPaletteLinks(
  role: string | null,
  urls: boolean,
  workspace = '',
  options: MenuOptions = {},
): { id: string; label: string; detail: string; icon: string; href: string }[] {
  const links: { id: string; label: string; detail: string; icon: string; href: string }[] = [];
  const seen = new Set<string>();
  for (const group of menuGroupsFor(role, options))
    for (const item of group.items) {
      const heading = group.label || item.label;
      if (item.special) {
        seen.add(item.special);
        links.push({
          id: item.special,
          label: item.label,
          detail: heading,
          icon: item.icon,
          href: menuItemHref(item, role, urls, workspace, options),
        });
        continue;
      }
      for (const place of menuPlacesFor(item, role)) {
        if ((place.id === 'owner' && !options.ownerPage) || seen.has(place.id)) continue;
        seen.add(place.id);
        links.push({
          id: place.id,
          label: place.label,
          detail: place.label === item.label ? heading : item.label,
          icon: item.icon,
          href: placeHref(place.id, urls, workspace),
        });
      }
    }
  // Pages that only All Tools lists (Assistance for an operator, Do Not Contact, Invoice Issuer) are found by search too,
  // so Ctrl K reaches every page the role may open.
  for (const section of allToolsFor(role, { ...options, urls, workspace }))
    for (const row of section.items) {
      if (section.key === 'account' || seen.has(row.id)) continue;
      seen.add(row.id);
      links.push({
        id: row.id,
        label: row.label,
        detail: section.label,
        icon: 'grid',
        href: row.href,
      });
    }
  // The account menu's places. Health and Readiness are System Status segments for every role that may open them.
  for (const place of accountPlaces) {
    if (seen.has(place.id) || !placeAllowedStrict(place.id, role)) continue;
    seen.add(place.id);
    links.push({
      id: place.id,
      label: place.label,
      detail: 'Account',
      icon: 'people',
      href: placeHref(place.id, urls, workspace),
    });
  }
  return links;
}
