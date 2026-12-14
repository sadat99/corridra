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

// The staff map of operator v3 (owner pack operator-v3, OV3-01 to OV3-04, renamed and re-aimed by ADR-099): five rows
// (Today, Work, Delegations, Network and Business) and nothing else in the menu: no group heading, no foot row. Each
// row holds the pages it leads to. A page is a link of a family row under the page title (Missions, Meetings and Inbox;
// Companies, Supply and Helpers) or one of the pages under Business (Money, Reports, Routes and Settings, Team and
// Access, System Status); the Business row opens the first of them the role may open. The same seventeen places keep
// their address and the role gate each one had; a place that is not a page of its own is a segment of the page that
// holds it (the page draws the segments under its title) and is found by the search palette. The Authenticator stays
// in the account menu. Navigation never grants access: a row, a page or a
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
  | 'status';
export type MenuPage = {
  key: MenuPageKey;
  label: string;
  icon: string;
  /** The places reached through this page, in order. The first one the role may open is where the page leads. */
  places: readonly TeamPlace[];
  /** A page that is not one of the seventeen places: the Inbox page, the Delegations pages (Programmes) and the Supply Sources pages. */
  special?: 'inbox' | 'supply' | 'programmes';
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
    label: 'Work',
    icon: 'work',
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
    icon: 'progress',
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
export const delegationsPath = '/operator/delegations';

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
 * role may open something in it. Today and Business always have a page (Today, Money).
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
  const lead = menuPlacesFor(page, role)[0] ?? page.places[0]!;
  return placeHref(lead.id, urls, workspace);
}

/**
 * Where a row leads for a role: the first page the role may open in it (Today, Missions, the Delegations overview,
 * Companies, and for Business, Money; ADR-099).
 */
export function menuEntryHref(
  entry: MenuEntry,
  role: string | null,
  urls: boolean,
  workspace = '',
  options: MenuOptions = {},
): string {
  const lead = menuPagesFor(entry, role, options)[0] ?? entry.pages[0]!;
  return menuPageHref(lead, role, urls, workspace, options);
}

/** The row and page that an address belongs to. `page` is null on the Invoice Issuer. */
export type MenuLocation = { entry: MenuEntry; page: MenuPage | null };

/**
 * The row (and page) that is lit for an address. `place` is the section in view (`currentTeamSection`), with the
 * workspace home as `home`. Work lights on Missions, a mission room, Meetings and the Inbox page (also on
 * its applications tab and for the old queue addresses); Network on Companies and its Sources and Evidence pages,
 * Supply pages and Helpers; Delegations on the overview and its programme pages; Business on every page
 * under it (Money, Reports, Routes and Settings, Team and Access, System Status, the Invoice Issuer and the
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
  if (first === 'invoice-issuer') return business && { entry: business, page: null };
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
  const lead = menuPagesFor(entry, role, options)[0];
  return !!lead && menuPageIsOwnPage(lead, role, place, pathname);
}

/**
 * The words of the header breadcrumb for an address: the row, then the page under it ("Work / Missions",
 * "Business / Money"), or the row alone where the row is the page (Today, Delegations, Business). `own` is true when the
 * page named last is the one open, not a page inside it. Null where no row holds the address.
 */
export function teamBreadcrumbFor(
  address: { place: TeamPlaceId; pathname: string; search?: string; hash?: string },
  role: string | null,
  options: MenuOptions = {},
): { parts: string[]; own: boolean } | null {
  const where = menuLocationForAddress(address, role, options);
  const first = /^\/operator\/([^/?#]+)/.exec(address.pathname)?.[1] ?? '';
  // The Delegations page still names itself where its menu row is not shown (the row is behind its own switch).
  if (!where) return first === 'delegations' ? { parts: ['Delegations'], own: true } : null;
  const parts: string[] = [where.entry.label];
  const deeper = /^\/operator\/[^/]+\/[^/]+/.test(address.pathname);
  if (first === 'invoice-issuer') return { parts: [...parts, 'Invoice Issuer'], own: !deeper };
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
  /** Drawn as the lit word without a link: the same destination is already linked by the page's own row, so it is linked once. */
  plain?: true;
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
 * ("Work pages": Missions, Meetings, Inbox; "Network pages": Companies, Supply, Helpers). Nothing for a place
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

/** The short word of each Business page in the strip under the page title (ADR-099: Money, Reports, Team, Settings, System). */
const businessStripWords: Partial<Record<MenuPageKey, string>> = {
  money: 'Money',
  reports: 'Reports',
  team: 'Team',
  settings: 'Settings',
  status: 'System',
};

/**
 * The Business strip (ADR-099): the five Business pages the role may open (Money, Reports, Team, Settings, System) as
 * links under the page title of every Business page, the page in view marked "page". Links only: it grants nothing, a
 * segment is listed for a role that may open its page, and the server still decides. The tabs inside a page (Audit,
 * Assistance, Health and the rest) are that page's own segment row, drawn under this one. Nothing for a place outside
 * Business, and nothing when fewer than two pages remain.
 */
export function businessStripFor(
  role: string | null,
  options: MenuOptions & { place: string; urls?: boolean; workspace?: string },
): { label: string; segments: FamilyTab[] } {
  const none = { label: '', segments: [] };
  const entry = staffMap.find((candidate) => candidate.key === 'business')!;
  const order = Object.keys(businessStripWords);
  const pages = menuPagesFor(entry, role, options)
    .filter((page) => businessStripWords[page.key])
    .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  if (!pages.some((page) => pageHoldsPlace(page, options.place))) return none;
  if (pages.length < 2) return none;
  const urls = options.urls ?? true;
  const workspace = options.workspace ?? '';
  return {
    label: `${entry.label} pages`,
    segments: pages.map((page) => ({
      id: page.key,
      label: businessStripWords[page.key]!,
      href: menuPageHref(page, role, urls, workspace, options),
      current: pageHoldsPlace(page, options.place) ? 'page' : undefined,
    })),
  };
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
  // Places a role may open whose page is not drawn for it (Assistance for an operator), the Do Not Contact list and the
  // Invoice Issuer are found by search too, so Ctrl K reaches every page the role may open.
  const extra = (id: string, label: string, detail: string, href: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    links.push({ id, label, detail, icon: 'grid', href });
  };
  for (const entry of staffMap)
    for (const place of entry.pages.flatMap((page) => page.places))
      if (place.id !== 'owner' && placeAllowedStrict(place.id, role))
        extra(place.id, place.label, entry.label, placeHref(place.id, urls, workspace));
  if (options.supply && role !== null)
    extra(
      'supply-dnc',
      'Do Not Contact',
      'Network',
      supplyPath + '/do-not-contact' + workspaceQuery(workspace),
    );
  // Reached from the owner page today: the owner, with the owner page on and the issuer switched on.
  if (role === 'owner' && options.ownerPage && options.invoiceIssuer)
    extra(
      'invoice-issuer',
      'Invoice Issuer',
      'Business',
      '/operator/invoice-issuer' + workspaceQuery(workspace),
    );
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
