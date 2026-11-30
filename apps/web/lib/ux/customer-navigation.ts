// The customer navigation as data (docs/revamp/specs/navigation-v1.md, boards CustomerDesktop, CustomerMobile and
// UtilityMenus). One model feeds the sidebar, the phone tabs and the avatar, language and help menus, so they can
// never list different things. It decides nothing about access: every page and action still checks on the server,
// and an item the person cannot open is simply not given to this model by the shell.
//
// Honest features: anything that is not real in this repository yet is an entry of kind "soon", which the menus
// draw as plain text with a "Coming soon" tag, never a link or a button that does nothing. Chat on WhatsApp is the
// one row that can be either: a "soon" row until the owner sets a support number, then an "external" link.

import type { MessageKey } from '../i18n/messages';
import { activeWorkspaces } from '../workspace-choice';
import { journeyScopedHref, type JourneyMode } from './journey-mode';

export type CustomerTabKey =
  'home' | 'requests' | 'companies' | 'meetings' | 'reports' | 'delegations' | 'more';
export type CustomerTab = {
  key: CustomerTabKey;
  label: string;
  href: string;
  icon: string;
  /**
   * The message key of the name the sidebar and tabs have always used, so the name follows the chosen language.
   * Absent for a word with no reviewed translation yet (Meetings): it is drawn as English and marked lang="en".
   */
  labelKey?: MessageKey;
};

/**
 * One row of a menu: a link, a link that leaves Corridra (opens in a new tab), the Listen action, the Text Size choice,
 * the Less Movement switch, plain text tagged
 * Coming soon, or the Sign Out action.
 */
export type MenuEntry =
  | { kind: 'link'; label: string; href: string }
  | { kind: 'external'; label: string; href: string }
  | { kind: 'soon'; label: string }
  | { kind: 'listen'; label: string }
  | { kind: 'textsize'; label: string }
  | { kind: 'contrast'; label: string }
  | { kind: 'lessmovement'; label: string }
  | { kind: 'signout'; label: string };
export type HelpGroup = { label: string; items: MenuEntry[] };

export type CustomerWorkspace = { id: string; name: string; archived?: boolean };
export type CustomerNavigationInput = {
  /** True where the approved-companies module is on. */
  companies: boolean;
  /** `CORRIDRA_UX_MOVE`: Home is Your Move. */
  move: boolean;
  /** True where customer billing is on; otherwise Plan and Billing is Coming soon. */
  billing: boolean;
  /** True where the email choices page exists (its own switches); otherwise Notification Settings is Coming soon. */
  notificationSettings: boolean;
  /**
   * True where the organisation profiles module is on: Company Profile is then always a link (to the chosen
   * workspace's profile, or to the workspace chooser). Otherwise it is plain Coming soon.
   */
  organisationProfiles: boolean;
  workspaces: readonly CustomerWorkspace[];
  /**
   * The workspace the page belongs to, or the only workspace; it picks whose profile Company Profile opens. With
   * none, Company Profile opens the chooser.
   */
  currentWorkspaceId?: string;
  /** True where Report a Problem is installed with the customer's own word removal: the Help row is then a link. */
  problemReports?: boolean;
  /** `CORRIDRA_UX_MOVE` alone: the Your Journeys links (the Move page exists). Defaults to `move`. */
  journeys?: boolean;
  /** Customer programmes on: the Programmes link. */
  programmes?: boolean;
  /** Participants and customer workspaces on: the Registrations link. */
  registrations?: boolean;
  /** `CORRIDRA_UX_ACCOUNT_V18`, live by default: the v18 destinations. False is the earlier navigation. */
  v18?: boolean;
};

/** Where New Request goes: a person with a workspace goes to where requests are made, otherwise to the plan page. */
export const newRequestHref = (hasWorkspace: boolean) =>
  hasWorkspace ? '/account?view=work#customer-workspaces' : '/plan';
/** New Request in one window: with exactly one active workspace it opens that workspace's request page at once. */
export const newRequestFor = (active: readonly { id: string }[]) =>
  active.length === 1 ? `/account/request/${active[0]!.id}` : newRequestHref(active.length > 0);
export const manageWorkspacesHref = '/account?view=work#customer-workspaces';

/**
 * The primary destinations in their fixed order. Companies appears only where its module is on. `journey` is the
 * chosen journey mode (journey-mode.ts): in a journey, Home and My Work (Requests) open that journey; with none, or
 * Everything, the addresses are exactly what they always were. `v18` is CORRIDRA_UX_ACCOUNT_V18 (live by default):
 * Home, My Work, Companies, Delegations, More, with Meetings and Results as tabs inside My Work; set to false, the
 * earlier Home, Requests, Companies, Meetings, Reports.
 */
export function customerTabs({
  companies,
  move,
  journey,
  v18 = true,
}: Pick<CustomerNavigationInput, 'companies' | 'move' | 'v18'> & {
  journey?: JourneyMode;
}): CustomerTab[] {
  const mode = journey ?? 'all';
  if (!v18)
    return [
      {
        key: 'home',
        label: 'Home',
        href: move ? journeyScopedHref('home', mode) : '/account',
        icon: 'home',
        labelKey: 'wse.nav.home',
      },
      {
        key: 'requests',
        label: 'Requests',
        href: journeyScopedHref('requests', mode),
        icon: 'work',
        labelKey: 'wse.nav.work',
      },
      ...(companies
        ? [
            {
              key: 'companies' as const,
              label: 'Companies',
              href: '/account/companies',
              icon: 'company',
              labelKey: 'wse.nav.companies' as const,
            },
          ]
        : []),
      { key: 'meetings', label: 'Meetings', href: '/account/meetings', icon: 'calendar' },
      {
        key: 'reports',
        label: 'Reports',
        href: '/account?view=results',
        icon: 'library',
        labelKey: 'wse.nav.results',
      },
    ];
  return [
    {
      key: 'home',
      label: 'Home',
      href: move ? journeyScopedHref('home', mode) : '/account',
      icon: 'home',
      labelKey: 'wse.nav.home',
    },
    {
      key: 'requests',
      label: 'My Work',
      href: journeyScopedHref('requests', mode),
      icon: 'work',
      labelKey: 'home.v44.nav.work',
    },
    ...(companies
      ? [
          {
            key: 'companies' as const,
            label: 'Companies',
            href: '/account/companies',
            icon: 'company',
            labelKey: 'wse.nav.companies' as const,
          },
        ]
      : []),
    {
      key: 'delegations',
      label: 'Delegations',
      href: '/account/delegation-hub',
      icon: 'trip',
      labelKey: 'home.v44.nav.delegations',
    },
    {
      key: 'more',
      label: 'More',
      href: '/account?view=more',
      icon: 'more',
      labelKey: 'home.v44.nav.more',
    },
  ];
}

/**
 * A sidebar link below the five destinations (owner-approved mockups, revision 2, 12 Nov 2026). These pages were
 * reachable only from links inside pages; the sidebar now lists them too. `tone` picks the journey's small dot.
 */
export type CustomerSideLink = {
  key: string;
  label: string;
  href: string;
  icon?: string;
  tone?: 'action' | 'positive' | 'ornament';
  /** The lead journey (Sourcing) is drawn a little bolder and taller. */
  lead?: boolean;
};

/**
 * Your Journeys: the Your Move page filtered to one journey (`/account/move?journey=`, values from
 * app/account/move/journeys.ts). Only where that page exists (`CORRIDRA_UX_MOVE`); otherwise the group is not drawn.
 * The counts beside them are added by the shell (lib/work-items/journey-counts.ts), streamed and shared per request.
 */
export function customerJourneyLinks(move: boolean): CustomerSideLink[] {
  if (!move) return [];
  return [
    {
      key: 'journey-source',
      label: 'Sourcing',
      href: '/account/move?journey=source',
      tone: 'action',
      lead: true,
    },
    {
      key: 'journey-organise',
      label: 'Organising',
      href: '/account/move?journey=organise',
      tone: 'positive',
    },
    {
      key: 'journey-sell',
      label: 'Selling',
      href: '/account/move?journey=sell',
      tone: 'ornament',
    },
  ];
}

/**
 * Groups: Programmes and Registrations, with the same gates as the links on the account page
 * (app/account/page.tsx): Programmes where customer programmes are on, Registrations where participants and
 * customer workspaces are on. The pages still check on the server.
 */
export function customerGroupLinks({
  programmes,
  registrations,
}: {
  programmes: boolean;
  registrations: boolean;
}): CustomerSideLink[] {
  return [
    ...(programmes
      ? [
          {
            key: 'programmes',
            label: 'Programmes',
            href: '/account/delegations/organise',
            icon: 'trip',
          },
        ]
      : []),
    ...(registrations
      ? [
          {
            key: 'registrations',
            label: 'Registrations',
            href: '/account/delegations',
            icon: 'people',
          },
        ]
      : []),
  ];
}

/**
 * Customer account v18 (canvas artboard 1): the Business group under the five destinations, My Businesses where the
 * workspaces module is on and Plan and Invoices where customer billing is on. A group with no row is not drawn.
 */
export function customerBusinessLinks({
  businesses,
  billing,
}: {
  businesses: boolean;
  billing: boolean;
}): CustomerSideLink[] {
  return [
    ...(businesses
      ? [
          {
            key: 'businesses',
            label: 'My Businesses',
            href: '/account/businesses',
            icon: 'company',
          },
        ]
      : []),
    ...(billing
      ? [{ key: 'billing', label: 'Plan and Invoices', href: '/account/billing', icon: 'document' }]
      : []),
  ];
}

/**
 * Customer account v18: the sidebar row a path belongs to when it is not one of the five destinations' own pages. My
 * Businesses and Plan and Invoices mark their own row; Organise, Participate, a programme room and Request assistance
 * belong to Delegations.
 */
export function customerV18Here(pathname: string): string | null {
  if (pathname === '/account/businesses' || pathname.startsWith('/account/businesses/'))
    return 'businesses';
  if (pathname === '/account/billing' || pathname.startsWith('/account/billing/')) return 'billing';
  if (pathname === '/account/delegations' || pathname.startsWith('/account/delegations/'))
    return 'delegations';
  return null;
}

/** A programme room, /account/delegations/<workspace id>, and anything under it belongs to Programmes. */
const PROGRAMME_ROOM_PATH =
  /^\/account\/delegations\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\/|$)/i;

/** Which sidebar group link a path belongs to, so it, not the destination above it, is marked current. */
export function customerGroupHere(pathname: string): string | null {
  if (
    pathname === '/account/delegations/organise' ||
    pathname.startsWith('/account/delegations/organise/') ||
    PROGRAMME_ROOM_PATH.test(pathname)
  )
    return 'programmes';
  if (pathname === '/account/delegations') return 'registrations';
  return null;
}

/** The avatar menu: identity first (drawn by the menu), then these five. Nothing here is a fake control. */
export function customerAvatarItems(
  input: Pick<
    CustomerNavigationInput,
    | 'billing'
    | 'notificationSettings'
    | 'organisationProfiles'
    | 'workspaces'
    | 'currentWorkspaceId'
  >,
): MenuEntry[] {
  // With its module off the profile page only says the profile is unavailable, so the entry is plain Coming soon.
  // With the module on it is always a link: to the chosen workspace's profile, or else to the chooser, which lists
  // the person's workspaces (or says there are none) and opens the only one directly. An archived workspace is
  // chosen only when the page belongs to it; otherwise only an active one is opened directly.
  const active = activeWorkspaces(input.workspaces);
  const profile =
    input.workspaces.find((w) => w.id === input.currentWorkspaceId) ??
    (active.length === 1 ? active[0] : undefined);
  return [
    { kind: 'link', label: 'Account', href: '/account?view=more' },
    input.organisationProfiles
      ? {
          kind: 'link',
          label: 'Company Profile',
          href: profile ? `/account/profile/${profile.id}` : '/account/profile',
        }
      : { kind: 'soon', label: 'Company Profile' },
    input.billing
      ? { kind: 'link', label: 'Plan and Billing', href: '/account/billing' }
      : { kind: 'soon', label: 'Plan and Billing' },
    input.notificationSettings
      ? { kind: 'link', label: 'Notification Settings', href: '/account/notifications' }
      : { kind: 'soon', label: 'Notification Settings' },
    { kind: 'signout', label: 'Sign Out' },
  ];
}

/**
 * The help and accessibility menu. Chat on WhatsApp needs a number the owner configures: with no `whatsappHref` it is
 * Coming soon, and with one it is a link in the same place (never an extra row). Report a Problem is a link in the same
 * way, only where its module and the customer's own word removal are both installed (`reportProblemHref`), and Coming
 * soon everywhere else. Listen to This Page, Text Size, Stronger Colours and Less Movement are real (the speech the
 * corner Help sheet offers, and three choices kept in this browser only), and the About group keeps the website and
 * privacy notice the old account menu held.
 */
export function customerHelpGroups(
  whatsappHref?: string | null,
  reportProblemHref?: string | null,
): HelpGroup[] {
  return [
    {
      label: 'Get Help',
      items: [
        { kind: 'link', label: 'See How It Works', href: '/how-it-works' },
        whatsappHref
          ? { kind: 'external', label: 'Chat on WhatsApp', href: whatsappHref }
          : { kind: 'soon', label: 'Chat on WhatsApp' },
        { kind: 'link', label: 'How We Label Facts', href: '/trust' },
        reportProblemHref
          ? { kind: 'link', label: 'Report a Problem', href: reportProblemHref }
          : { kind: 'soon', label: 'Report a Problem' },
      ],
    },
    {
      label: 'Make It Easier to Read',
      items: [
        { kind: 'listen', label: 'Listen to This Page' },
        { kind: 'textsize', label: 'Text Size' },
        { kind: 'contrast', label: 'Stronger Colours' },
        { kind: 'lessmovement', label: 'Less Movement' },
      ],
    },
    {
      label: 'About Corridra',
      items: [
        { kind: 'link', label: 'Corridra Website', href: '/' },
        { kind: 'link', label: 'Privacy Notice', href: '/privacy' },
      ],
    },
  ];
}

export const customerProblemReportsPath = '/account/problem-reports';

/** The address of the Report a Problem form for a side, carrying the page the person is on (the form checks it). */
export function reportProblemHref(base: string, pathname: string, extraQuery = '') {
  return `${base}/new?from=${encodeURIComponent(pathname)}${extraQuery}`;
}

/** Everything in one place, with the set of addresses a person can reach from it (used by the reachability test). */
export function customerNavigation(input: CustomerNavigationInput) {
  const tabs = customerTabs(input);
  const avatar = customerAvatarItems(input);
  const help = customerHelpGroups(
    null,
    input.problemReports ? reportProblemHref(customerProblemReportsPath, '/account') : null,
  );
  const journeys = customerJourneyLinks(input.journeys ?? input.move);
  const groups = customerGroupLinks({
    programmes: !!input.programmes,
    registrations: !!input.registrations,
  });
  const reachable = new Set<string>([
    ...tabs.map((tab) => tab.href),
    ...journeys.map((link) => link.href),
    ...groups.map((link) => link.href),
    // Meetings and Results are tabs inside My Work: still reachable, no longer sidebar destinations.
    '/account/meetings',
    '/account?view=results',
    newRequestHref(activeWorkspaces(input.workspaces).length > 0),
    manageWorkspacesHref,
    // With the profiles module on, the chooser and each workspace's profile (the avatar's workspace rows).
    ...(input.organisationProfiles
      ? ['/account/profile', ...input.workspaces.map((w) => `/account/profile/${w.id}`)]
      : []),
  ]);
  for (const entry of [...avatar, ...help.flatMap((group) => group.items)])
    if (entry.kind === 'link') reachable.add(entry.href);
  return { tabs, journeys, groups, avatar, help, reachable: [...reachable] };
}
