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

// The staff map of operator v3 (owner pack operator-v3, OV3-01 to OV3-04): five rows (Today, Commercial
// Work, Delegations, Network and Business) and nothing else in the menu: no group heading, no foot row. Each row holds
// the pages it leads to. A page is a link of a family row under the page title (Missions, Meetings and Inbox; Companies,
// Supply and Helpers) or a row of the Business landing (Money, Reports, Routes and Settings, Team and Access, System
// Status and All Tools). The same seventeen places keep their address and the role gate each one had; a place that is
// not a page of its own is a segment of the page that holds it (the page draws the segments under its title) and is
// listed in All Tools. The Authenticator stays in the account menu. Navigation never grants access: a row, a page or a
// place is listed only for a role that may open it, and the server still decides.
export type MenuKey = 'today' | 'commercial' | 'delegations' | 'network' | 'business';
export type MenuPageKey =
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
export type MenuPage = {
  key: MenuPageKey;
  label: string;
  icon: string;
  /** The places reached through this page, in order. The first one the role may open is where the page leads. */
  places: readonly TeamPlace[];
  /**
   * A page that is not one of the seventeen places: the Inbox page, the Delegations pages (Programmes), the Supply
   * Sources pages and the All Tools index.
   */
  special?: 'inbox' | 'supply' | 'programmes' | 'allTools';
  /** Shown to owner and admin only, whatever the places inside it allow another role. */
  adminOnly?: true;
};
/** A row of the menu. Its icon is drawn beside the name; the pages are what the role may open under it. */
export type MenuEntry = {
  key: MenuKey;
  label: string;
  icon: string;
  pages: readonly MenuPage[];
};

export const staffMap: readonly MenuEntry[] = [
  {
    key: 'today',
    label: 'Today',
    icon: 'home',
    pages: [
      {
        key: 'today',
        label: 'Today',
        icon: 'home',
        places: [{ id: 'home', label: 'Today' }],
      },
    ],
  },
  {
    key: 'commercial',
    label: 'Commercial Work',
    icon: 'mission',
    pages: [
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
    icon: 'trip',
    pages: [
      { key: 'programmes', label: 'Programmes', icon: 'trip', places: [], special: 'programmes' },
    ],
  },
  {
    key: 'network',
    label: 'Network',
    icon: 'network',
    pages: [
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
    icon: 'work',
    pages: [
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
        label: 'Routes and Settings',
        icon: 'settings',
        adminOnly: true,
        places: [
          { id: 'workspace-settings', label: 'Routes and Settings' },
          { id: 'workspace-ai', label: 'Assistance' },
          { id: 'ops-center', label: 'Control Center' },
          { id: 'owner', label: 'Owner Controls' },
        ],
      },
      {
        key: 'team',
        label: 'Team and Access',
        icon: 'people',
        adminOnly: true,
        places: [
          { id: 'workspace-controls', label: 'Team and Access' },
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
      { key: 'allTools', label: 'All Tools', icon: 'grid', places: [], special: 'allTools' },
    ],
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
export const businessPath = '/operator/business';

/**
 * The Settings tab that led the queues before the Inbox had its own page (unit D18): problem reports where that tab
 * exists, otherwise erasure requests. An old link to it still lights Inbox while the workspace sends it on.
 */
export function inboxLeadTab(options: MenuOptions = {}): (typeof inboxTabs)[number] {
  return options.problemReports ? 'settings-reports' : 'settings-erasure';
}

/** The places of a page the role may open, in order: its segments. Empty for the special pages. */
export function menuPlacesFor(page: MenuPage, role: string | null): TeamPlace[] {
  return page.places.filter((place) => placeAllowedStrict(place.id, role));
}

function menuPageShown(page: MenuPage, role: string | null, options: MenuOptions): boolean {
  const admin = role === 'owner' || role === 'admin';
  if (page.special === 'allTools') return true;
  // Inbox: the same rule as the queues (canTriage in lib/problem-report-queue.ts; a test holds them equal).
  if (page.special === 'inbox') return canOpenInbox(role);
  // Programmes: shown as before, to owner and admin while the applications list is offered (Guardian G78, option B).
  // It opens the Delegations overview, whose Applications view links to that list.
  if (page.special === 'programmes') return admin && !!options.programmeApplications;
  // Supply: the page exists only while its switch is on; a signed-in member of the workspace may open it.
  if (page.special === 'supply') return !!options.supply && role !== null;
  if (page.adminOnly && !admin) return false;
  return menuPlacesFor(page, role).length > 0;
}

/** The pages of a row that a role may open, in order. */
export function menuPagesFor(entry: MenuEntry, role: string | null, options: MenuOptions = {}) {
  return entry.pages.filter((page) => menuPageShown(page, role, options));
}

/**
 * The rows a role sees, each with the pages it may open. A row with no page is not drawn: it is shown only where the
 * role may open something in it. Today and Business always have a page (Today, All Tools).
 */
export function menuEntriesFor(role: string | null, options: MenuOptions = {}): MenuEntry[] {
  return staffMap
    .map((entry) => ({ ...entry, pages: menuPagesFor(entry, role, options) }))
    .filter((entry) => entry.pages.length > 0);
}

/** The address with the Settings sub-tab chosen (?tab=, kept before any # part), so a fresh visit lands on that tab. */
function withSettingsTab(href: string, tab: string): string {
  const [path = '', hash] = href.split('#') as [string, string | undefined];
  const joined = path + (path.includes('?') ? '&' : '?') + 'tab=' + tab;
  return hash === undefined ? joined : joined + '#' + hash;
}

/** Where a page leads for a role: the address every earlier link to that place already used. */
export function menuPageHref(
  page: MenuPage,
  role: string | null,
  urls: boolean,
  workspace = '',
  options: MenuOptions = {},
): string {
  const inboxPage = options.inboxPage !== false;
  if (page.special === 'inbox')
    return inboxPage
      ? inboxHref(workspace)
      : withSettingsTab(placeHref('workspace-settings', urls, workspace), inboxLeadTab(options));
  // Without the Inbox page the Delegations overview has no Applications link, so the row keeps the Settings tab
  // that holds the list.
  if (page.special === 'programmes')
    return inboxPage
      ? delegationsPath + workspaceQuery(workspace)
      : withSettingsTab(placeHref('workspace-settings', urls, workspace), 'settings-applications');
  if (page.special === 'supply') return supplyPath + workspaceQuery(workspace);
  if (page.special === 'allTools') return allToolsPath + workspaceQuery(workspace);
  const lead = menuPlacesFor(page, role)[0] ?? page.places[0]!;
  return placeHref(lead.id, urls, workspace);
}

/**
 * Where a row leads for a role: Business opens its landing list, every other row opens the first page the role may
 * open in it (Today, Missions, the Delegations overview, Companies).
 */
export function menuEntryHref(
  entry: MenuEntry,
  role: string | null,
  urls: boolean,
  workspace = '',
  options: MenuOptions = {},
): string {
  if (entry.key === 'business') return businessPath + workspaceQuery(workspace);
  const lead = menuPagesFor(entry, role, options)[0] ?? entry.pages[0]!;
  return menuPageHref(lead, role, urls, workspace, options);
}

/** The row and page that an address belongs to. `page` is null on the Business landing and the Invoice Issuer. */
export type MenuLocation = { entry: MenuEntry; page: MenuPage | null };

/**
 * The row (and page) that is lit for an address. `place` is the section in view (`currentTeamSection`), with the
 * workspace home as `home`. Commercial Work lights on Missions, a mission room, Meetings and the Inbox page (also on
 * its applications tab and for the old queue addresses); Network on Companies and its Sources and Evidence pages,
 * Supply pages and Helpers; Delegations on the overview and its programme pages; Business on its landing, every page
 * under it (Money, Reports, Routes and Settings, Team and Access, System Status, All Tools, the Invoice Issuer and the
 * owner page). The Authenticator and Problem Reports light nothing. A place inside a page lights the row that holds it,
 * for a role that sees the page.
 */
export function menuLocationForAddress(
  address: { place: TeamPlaceId; pathname: string; search?: string; hash?: string },
  role: string | null,
  options: MenuOptions = {},
): MenuLocation | null {
  const entries = menuEntriesFor(role, options);
  const pageNamed = (key: MenuPageKey): MenuLocation | null => {
    for (const entry of entries) {
      const page = entry.pages.find((candidate) => candidate.key === key);
      if (page) return { entry, page };
    }
    return null;
  };
  const business = entries.find((entry) => entry.key === 'business') ?? null;
  const first = /^\/operator\/([^/?#]+)/.exec(address.pathname)?.[1] ?? '';
  const tab = new URLSearchParams(address.search ?? '').get('tab') ?? '';
  const fragment = (address.hash ?? '').replace(/^#/, '');
  if (first === 'business' || first === 'invoice-issuer')
    return business && { entry: business, page: null };
  if (first === 'all-tools') return pageNamed('allTools');
  if (first === 'supply') return pageNamed('supply');
  if (first === 'delegations') return pageNamed('programmes');
  if (first === 'problem-reports') return null;
  if (first === 'inbox') return pageNamed('inbox');
  if (pageNamed('inbox')) {
    const inSettings = address.place === 'workspace-settings';
    const old =
      (inboxFragments as readonly string[]).includes(fragment) ||
      (inSettings && (inboxTabs as readonly string[]).includes(tab));
    if (old) return pageNamed('inbox');
  }
  for (const entry of entries)
    for (const page of entry.pages)
      if (page.places.some((place) => place.id === address.place)) return { entry, page };
  return null;
}

/** The row that is lit for an address, or 'none'. */
export function menuEntryForAddress(
  address: { place: TeamPlaceId; pathname: string; search?: string; hash?: string },
  role: string | null,
  options: MenuOptions = {},
): MenuKey | 'none' {
  return menuLocationForAddress(address, role, options)?.entry.key ?? 'none';
}

/** Whether the page is the one open: not a segment of it, another queue tab or a page inside it. */
function menuPageIsOwnPage(
  page: MenuPage,
  role: string | null,
  place: TeamPlaceId,
  pathname: string,
): boolean {
  if (page.special === 'supply') return pathname === supplyPath;
  if (page.special === 'allTools') return pathname === allToolsPath;
  if (page.special === 'inbox') return pathname === inboxPath;
  if (page.special === 'programmes') return pathname === delegationsPath;
  return menuPlacesFor(page, role)[0]?.id === place && !/^\/operator\/[^/]+\/[^/]+/.test(pathname);
}

/**
 * Whether the address in view is the row's own target: the page the row opens, not another page of the row or one
 * inside it. Only then is the row "page"; otherwise it is the parent of what is open ("true").
 */
export function menuEntryIsOwnPage(
  entry: MenuEntry,
  role: string | null,
  place: TeamPlaceId,
  pathname: string,
  options: MenuOptions = {},
): boolean {
  if (entry.key === 'business') return pathname === businessPath;
  const lead = menuPagesFor(entry, role, options)[0];
  return !!lead && menuPageIsOwnPage(lead, role, place, pathname);
}

/**
 * The words of the header breadcrumb for an address: the row, then the page under it ("Commercial Work / Missions",
 * "Business / Money"), or the row alone where the row is the page (Today, Delegations, Business). `own` is true when the
 * page named last is the one open, not a page inside it. Null where no row holds the address.
 */
export function teamBreadcrumbFor(
  address: { place: TeamPlaceId; pathname: string; search?: string; hash?: string },
  role: string | null,
  options: MenuOptions = {},
): { parts: string[]; own: boolean } | null {
  const where = menuLocationForAddress(address, role, options);
  if (!where) return null;
  const parts: string[] = [where.entry.label];
  const first = /^\/operator\/([^/?#]+)/.exec(address.pathname)?.[1] ?? '';
  const deeper = /^\/operator\/[^/]+\/[^/]+/.test(address.pathname);
  if (first === 'invoice-issuer') return { parts: [...parts, 'Invoice Issuer'], own: !deeper };
  if (first === 'business') return { parts, own: true };
  if (first === 'delegations')
    return deeper ? { parts: [...parts, 'Programme'], own: true } : { parts, own: true };
  if (!where.page) return { parts, own: true };
  if (where.page.label !== where.entry.label) parts.push(where.page.label);
  return { parts, own: menuPageIsOwnPage(where.page, role, address.place, address.pathname) };
}

/** One link of a family row. `current` is "page" on the page open and "true" on the page that holds a deeper one open. */
export type FamilyTab = {
  id: string;
  label: string;
  href: string;
  current: 'page' | 'true' | undefined;
};

/** The two rows whose pages are drawn as a row of links under the page title. */
const familyKeys: readonly MenuKey[] = ['commercial', 'network'];

function pageHoldsPlace(page: MenuPage, place: string): boolean {
  if (page.special === 'inbox') return place === 'inbox';
  if (page.special === 'supply') return place === 'supply';
  return page.places.some((entry) => entry.id === place);
}

/**
 * The family row of a page (OV3-03): the pages of its row that the role may open, as links under the page title
 * ("Commercial Work pages": Missions, Meetings, Inbox; "Network pages": Companies, Supply, Helpers). Nothing for a place
 * outside those two rows, and nothing when fewer than two pages remain (one link to the page itself says nothing). The
 * page in view is "page" on its own page and "true" on a page inside it (Sources and Evidence are inside Companies).
 */
export function menuFamilyFor(
  place: string,
  role: string | null,
  options: MenuOptions & { urls?: boolean; workspace?: string } = {},
): { label: string; segments: FamilyTab[] } {
  const none = { label: '', segments: [] };
  const entry = staffMap.find(
    (candidate) =>
      familyKeys.includes(candidate.key) &&
      candidate.pages.some((page) => pageHoldsPlace(page, place)),
  );
  if (!entry) return none;
  const pages = menuPagesFor(entry, role, options);
  if (pages.length < 2 || !pages.some((page) => pageHoldsPlace(page, place))) return none;
  const urls = options.urls ?? true;
  const workspace = options.workspace ?? '';
  return {
    label: `${entry.label} pages`,
    segments: pages.map((page) => ({
      id: page.key,
      label: page.label,
      href: menuPageHref(page, role, urls, workspace, options),
      current: !pageHoldsPlace(page, place)
        ? undefined
        : page.places[0]?.id === place || page.special
          ? 'page'
          : 'true',
    })),
  };
}

/** One row of the Business landing (/operator/business): a page a role may open, with its address and one plain line. */
export type BusinessRow = {
  id: MenuPageKey;
  label: string;
  icon: string;
  line: string;
  href: string;
};

const businessLines: Partial<Record<MenuPageKey, string>> = {
  money: 'Opportunities, follow-ups and results for each mission, in exact amounts.',
  reports: 'What is prepared, reviewed and delivered to each customer.',
  settings: 'Routes, assistance, Control Center and Owner Controls.',
  team: 'Members, invitations and roles, and what each role sees.',
  status: 'Whether everything is working: operations, dashboard, health and readiness.',
  allTools: 'The index of every page you can open.',
};

/**
 * The rows of the Business landing for a role: the pages of the Business row it may open, in the menu's order. Money,
 * Reports and All Tools are always there, so a list has at least three rows. A row is convenience only: each page and
 * the server still decide who may open it.
 */
export function businessRowsFor(
  role: string | null,
  options: MenuOptions & { urls?: boolean; workspace?: string } = {},
): BusinessRow[] {
  const urls = options.urls ?? true;
  const workspace = options.workspace ?? '';
  const entry = staffMap.find((candidate) => candidate.key === 'business')!;
  return menuPagesFor(entry, role, options).map((page) => ({
    id: page.key,
    label: page.label,
    icon: page.icon,
    line: businessLines[page.key] ?? '',
    href: menuPageHref(page, role, urls, workspace, options),
  }));
}

/** One line of All Tools: a place a role may open, with its address and one plain line about it. */
export type AllToolsRow = { id: string; label: string; line: string; href: string };
export type AllToolsSection = { key: string; label: string; items: AllToolsRow[] };

/**
 * The All Tools index (/operator/all-tools): every page a role may open in this workspace, each once, grouped as
 * the menu is, in the order below. Built from the same gates as the menu, so no place is orphaned and none is
 * offered to a role that may not open it. With the role unknown only what every role may open is listed. A hidden
 * row is convenience only: a direct link still goes to the server. Helper Area is not listed (no entitlement read
 * in the shell). The Business landing is not listed: All Tools is a page inside it.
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
  const pageRow = (key: MenuPageKey, line: string): AllToolsRow[] => {
    const found = staffMap.flatMap((entry) => entry.pages).find((entry) => entry.key === key)!;
    return menuPageShown(found, role, options)
      ? [page(key, found.label, line, menuPageHref(found, role, urls, workspace, options))]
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
        ...pageRow('inbox', 'Problem reports, erasure requests and applications.'),
      ],
    },
    {
      key: 'delegations',
      label: 'Delegations',
      items: pageRow(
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
        ...pageRow('supply', 'Supplier sources and candidates.'),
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
        ...place(
          'workspace-settings',
          'Routes and Settings',
          'Route facts and workspace settings.',
        ),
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
        ...place('workspace-controls', 'Team and Access', 'Members, invitations and roles.'),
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
 * Every place the menu reaches for a role, for the search palette: the same pages, words and addresses as the rows
 * and their pages, so a search finds a page by the word the menu shows. A place that is the page itself is described
 * by its row; a segment is described by its page. The pages of the account menu come last under "Account".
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
  for (const entry of menuEntriesFor(role, options))
    for (const page of entry.pages) {
      if (page.special) {
        seen.add(page.special);
        links.push({
          id: page.special,
          label: page.label,
          detail: entry.label,
          icon: page.icon,
          href: menuPageHref(page, role, urls, workspace, options),
        });
        continue;
      }
      for (const place of menuPlacesFor(page, role)) {
        if ((place.id === 'owner' && !options.ownerPage) || seen.has(place.id)) continue;
        seen.add(place.id);
        links.push({
          id: place.id,
          label: place.label,
          detail: place.label === page.label ? entry.label : page.label,
          icon: page.icon,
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
