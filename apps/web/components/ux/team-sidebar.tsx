'use client';
// The staff sidebar (Operator OS Option D): Today, then Commercial Work, Delegations, Network and Business, and the
// All Tools index at the foot. Every workspace section, the owner page and the mission page keep their address;
// lib/ux/team-map.ts says where each is found and the page draws the segments of a group under its title.
// Convenience only: each section still checks the role and the server decides every action. Owner: S4.
import './shells.css';
import './team-nav.css';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useId, useState, useSyncExternalStore, type ReactNode } from 'react';
import { OperatorIcon } from '../operator-icon';
import { useLanguage } from '../language-provider';
import { translate } from '../../lib/i18n/messages';
import { subscribeToHash } from '../../lib/address-store';
import { sectionForSlug } from '../../lib/operator-urls';
import { currentTeamSection } from '../../lib/ux/shells';
import { inboxPath } from '../../lib/ux/team-inbox';
import {
  allToolsPath,
  menuGroupsFor,
  menuItemForAddress,
  menuItemHref,
  menuPlacesFor,
  supplyPath,
  type MenuItemKey,
  type MenuOptions,
  type TeamPlaceId,
} from '../../lib/ux/team-map';
import {
  readServerTeamContext,
  readTeamContext,
  subscribeTeamContext,
} from '../../lib/ux/team-context';
import {
  readServerTeamSwitcher,
  readTeamSwitcher,
  sortTeamWorkspaces,
  subscribeTeamSwitcher,
  teamPageForWorkspace,
  type TeamWorkspace,
} from '../../lib/ux/team-desk-v41';
type Message = Parameters<ReturnType<typeof useLanguage>['t']>[0];
// The words that have a translation today. Every other label is an English word marked lang="en" until the native
// review of the new words is done (the review gate is open); no key is added for them.
const translated: Partial<Record<MenuItemKey, Message>> = {
  today: 'wse.team.today',
  missions: 'wse.team.missions',
  companies: 'wse.team.companies',
  meetings: 'wse.team.meetings',
  money: 'wse.team.quotes',
  reports: 'wse.team.reports',
  inbox: 'wse.shell.inbox',
};
const translatedHeadings: Record<string, Message | undefined> = { network: 'wse.team.network' };

type Words = ReturnType<typeof useLanguage>;

/** English words on a page in another language carry lang="en". */
function english(locale: Words['locale'], text: string): ReactNode {
  return locale !== 'en' ? <span lang="en">{text}</span> : text;
}

/**
 * The words of a menu item: in the chosen language where a key exists, otherwise its English label. `text` is the
 * plain string (the tooltip of the collapsed bar); `words` is what is drawn, marked lang="en" when it is English on a
 * page in another language.
 */
function labelFor(
  key: string,
  label: string,
  { t, locale }: Pick<Words, 't' | 'locale'>,
): { text: string; words: ReactNode } {
  const message = translated[key as MenuItemKey];
  const text = message ? t(message) : label;
  const untranslated = !message || text === translate('en', message);
  return { text, words: locale !== 'en' && untranslated ? <span lang="en">{text}</span> : text };
}

/**
 * One menu link. A `#` address, or any page that is not the workspace itself (`plain`), is a plain anchor: the
 * workspace reads the address once, so a soft change could show the old section. The name is also the tooltip of
 * the bar collapsed to icons.
 */
function NavLink({
  href,
  name,
  icon,
  plain,
  current,
  children,
}: {
  href: string;
  name: string;
  icon: string | null;
  plain: boolean;
  current: 'page' | 'true' | undefined;
  children: ReactNode;
}) {
  const content = (
    <>
      {icon ? <OperatorIcon name={icon} /> : null}
      <span>{children}</span>
    </>
  );
  return plain || href.includes('#') ? (
    <a href={href} title={name} aria-current={current}>
      {content}
    </a>
  ) : (
    <Link prefetch={false} href={href} title={name} aria-current={current}>
      {content}
    </Link>
  );
}

// The whole address after the path, for the item that is lit. The Settings sub-tabs change ?tab= without a page load
// or an event (history.replaceState), so the address is read again after a click or a key inside the page.
function subscribeToAddress(notify: () => void) {
  const later = () => window.setTimeout(notify, 0);
  const stopHash = subscribeToHash(notify);
  document.addEventListener('click', later);
  document.addEventListener('keyup', later);
  return () => {
    stopHash();
    document.removeEventListener('click', later);
    document.removeEventListener('keyup', later);
  };
}
const readAddress = () => window.location.search + window.location.hash;
const readServerAddress = () => '';

type SidebarProps = {
  urls: boolean;
  ownerPage?: boolean;
  /** Report a Problem is offered (the Inbox page then has its Problem reports list). */
  problemReports?: boolean;
  /** CORRIDRA_SUPPLY_SOURCES: the Supply Sources pages exist, so the menu may list Supply. */
  supply?: boolean;
  /** The Inbox page exists. Off, Inbox and Programmes open the Settings tabs that hold those lists. */
  inboxPage?: boolean;
  /** The applications list is offered, so Delegations has its one row. */
  programmeApplications?: boolean;
  invoiceIssuer?: boolean;
  /** The workspaces this person belongs to, as the server read them. Empty when it could not. */
  workspaces?: readonly TeamWorkspace[];
};

/**
 * The staff menu. Every item is one link; there is no second level and no expander. Which item a role sees and
 * where it leads is lib/ux/team-map.ts (`staffMap`); the addresses are the ones every earlier link used. Inbox shows
 * no number (team desk decision 5): this menu reads no queue.
 */
export function TeamSidebar({
  urls,
  ownerPage = false,
  problemReports = false,
  supply = false,
  inboxPage = true,
  programmeApplications = false,
  invoiceIssuer = false,
  workspaces = [],
}: SidebarProps) {
  const language = useLanguage();
  const { t, locale } = language;
  const pathname = usePathname() ?? '/operator';
  const address = useSyncExternalStore(subscribeToAddress, readAddress, readServerAddress);
  const { tenant, role } = useSyncExternalStore(
    subscribeTeamContext,
    readTeamContext,
    readServerTeamContext,
  );
  const switcher = useSyncExternalStore(
    subscribeTeamSwitcher,
    readTeamSwitcher,
    readServerTeamSwitcher,
  );
  const base = useId();
  // The workspace switch is on every team page. The loaded workspace publishes its list and its guarded change
  // (the unsaved-entries question). A page that does not mount it (the Inbox, a Supply page, a mission page) uses
  // the list the server read and opens the same page for the chosen workspace. The list is in one order always.
  const choices = sortTeamWorkspaces(switcher?.workspaces ?? workspaces);
  const chosen = switcher?.current ?? tenant;
  const switchReady = choices.some((entry) => entry.id === chosen);
  const chooseWorkspace = (id: string) =>
    switcher ? switcher.choose(id) : window.location.assign(teamPageForWorkspace(pathname, id));
  const cut = address.indexOf('#');
  const search = cut < 0 ? address : address.slice(0, cut);
  const hash = cut < 0 ? '' : address.slice(cut);
  const place = (currentTeamSection(pathname, hash, sectionForSlug) || 'home') as TeamPlaceId;
  const options: MenuOptions = {
    supply,
    problemReports,
    inboxPage,
    programmeApplications,
    ownerPage,
    invoiceIssuer,
  };
  const lit = menuItemForAddress({ place, pathname, search, hash }, role, options);
  // As in the sidebar before it: a section word on a page that is not the workspace is a full page change.
  const plain = pathname !== '/operator' && !sectionForSlug(pathname.split('/')[2] ?? '');
  // After a workspace change, one polite line says where the person is now. Nothing is said for the first workspace.
  const [known, setKnown] = useState({ id: chosen, said: '' });
  if (known.id !== chosen) {
    const name = choices.find((entry) => entry.id === chosen)?.name;
    setKnown({ id: chosen, said: known.id && name ? `Now in ${name}.` : '' });
  }
  const groups = menuGroupsFor(role, options);
  const renderItem = (item: (typeof groups)[number]['items'][number]) => {
    const { text, words } = labelFor(item.key, item.label, language);
    const target = menuItemHref(item, role, urls, tenant, options);
    const lead = menuPlacesFor(item, role)[0]?.id;
    // "page" only on the item whose own address is open; "true" when a segment, another queue tab or a page inside
    // it is open.
    const own =
      item.special === 'supply'
        ? pathname === supplyPath
        : item.special === 'allTools'
          ? pathname === allToolsPath
          : item.special === 'inbox' || item.special === 'programmes'
            ? pathname === inboxPath
            : lead === place && !/^\/operator\/[^/]+\/[^/]+/.test(pathname);
    const current = lit !== item.key ? undefined : own ? 'page' : 'true';
    return (
      <li key={item.key}>
        <NavLink
          href={target}
          name={text}
          icon={item.icon}
          plain={plain || !!item.special}
          current={current}
        >
          {words}
        </NavLink>
      </li>
    );
  };
  return (
    <nav
      id="workspace-navigation"
      tabIndex={-1}
      className="ux-team-sidebar ux-team-menu"
      data-menu="staff"
      aria-label={t('wse.team.nav')}
    >
      {/* The workspace switch sits at the top of the menu, on every team page. */}
      <div className="ux-team-menu-workspace">
        {switchReady ? (
          <div className="ux-team-menu-switch" lang={locale !== 'en' ? 'en' : undefined}>
            <label htmlFor="operator-workspace-select">Workspace</label>
            <select
              id="operator-workspace-select"
              disabled={switcher?.busy}
              value={chosen}
              title={choices.find((entry) => entry.id === chosen)?.name}
              onChange={(event) => chooseWorkspace(event.target.value)}
            >
              {choices.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </select>
          </div>
        ) : choices.length > 0 ? (
          // The page has not said which workspace is open yet (the server render and the first paint): the room
          // the control takes is kept, so the menu below does not move when it arrives. A page with no workspace
          // to offer ("Workspace access is unavailable") keeps no room.
          <div className="ux-team-menu-switch" data-pending="true" aria-hidden="true" />
        ) : null}
        <a href="/workspace" title="All Workspaces">
          <OperatorIcon name="grid" />
          <span>{english(locale, 'All Workspaces')}</span>
        </a>
      </div>
      {groups.map((group) => {
        // Today and the foot carry no heading: a heading "Today" over a row "Today" would be read twice.
        if (!group.label)
          return (
            <div
              key={group.key}
              className={group.key === 'tools' ? 'ux-team-menu-foot' : 'ux-team-menu-top'}
            >
              <ul>{group.items.map(renderItem)}</ul>
            </div>
          );
        const heading = `${base}-${group.key}`;
        const message = translatedHeadings[group.key];
        return (
          <div
            key={group.key}
            className="ux-team-menu-group"
            role="group"
            aria-labelledby={heading}
          >
            <p id={heading} className="ux-team-menu-heading">
              {message && t(message) !== group.label ? t(message) : english(locale, group.label)}
            </p>
            <ul>{group.items.map(renderItem)}</ul>
          </div>
        );
      })}
      <p className="sr-only" role="status" lang={locale !== 'en' ? 'en' : undefined}>
        {known.said}
      </p>
    </nav>
  );
}
