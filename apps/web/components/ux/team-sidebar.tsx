'use client';
// The staff sidebar (operator v3, OV3-01): five rows and nothing else. Today, Commercial Work, Delegations, Network and
// Business, each one link, shown only where the role may open something in it. No group heading, no foot row, no
// workspace switch: every staff member has one workspace. Every workspace section, the owner page and the mission page
// keep their address; lib/ux/team-map.ts says where each is found, the page draws its family row under its title and
// the Business landing lists the pages under Business. Convenience only: each section still checks the role and the
// server decides every action. Owner: S4.
import './shells.css';
import './team-nav.css';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSyncExternalStore, type ReactNode } from 'react';
import { OperatorIcon } from '../operator-icon';
import { useLanguage } from '../language-provider';
import { translate } from '../../lib/i18n/messages';
import { subscribeToHash } from '../../lib/address-store';
import { sectionForSlug } from '../../lib/operator-urls';
import { currentTeamSection } from '../../lib/ux/shells';
import {
  menuEntriesFor,
  menuEntryForAddress,
  menuEntryHref,
  menuEntryIsOwnPage,
  type MenuEntry,
  type MenuKey,
  type MenuOptions,
  type TeamPlaceId,
} from '../../lib/ux/team-map';
import {
  readServerTeamContext,
  readTeamContext,
  subscribeTeamContext,
} from '../../lib/ux/team-context';
type Message = Parameters<ReturnType<typeof useLanguage>['t']>[0];
// The words that have a translation today. Every other row word is an English word marked lang="en" until the native
// review of the new words is done (the review gate is open); no key is added for them.
const translated: Partial<Record<MenuKey, Message>> = {
  today: 'wse.team.today',
  network: 'wse.team.network',
};

type Words = ReturnType<typeof useLanguage>;

/**
 * The words of a row: in the chosen language where a key exists, otherwise its English label. `text` is the plain
 * string (the tooltip of the collapsed bar); `words` is what is drawn, marked lang="en" when it is English on a page in
 * another language.
 */
function labelFor(
  key: MenuKey,
  label: string,
  { t, locale }: Pick<Words, 't' | 'locale'>,
): { text: string; words: ReactNode } {
  const message = translated[key];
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
  icon: string;
  plain: boolean;
  current: 'page' | 'true' | undefined;
  children: ReactNode;
}) {
  const content = (
    <>
      <OperatorIcon name={icon} />
      <span>{children}</span>
    </>
  );
  return plain ? (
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
  /** CORRIDRA_SUPPLY_SOURCES: the Supply Sources pages exist, so Network may list Supply. */
  supply?: boolean;
  /** The Inbox page exists. Off, Inbox and Programmes open the Settings tabs that hold those lists. */
  inboxPage?: boolean;
  /** The applications list is offered, so Delegations has its one row. */
  programmeApplications?: boolean;
  invoiceIssuer?: boolean;
};

/** Whether an address is the workspace itself (`/operator` or a section word), where a soft change reads the section. */
function opensWorkspace(href: string): boolean {
  if (href.includes('#')) return false;
  const path = href.split('?')[0] ?? '';
  return path === '/operator' || !!sectionForSlug(path.split('/')[2] ?? '');
}

/**
 * The staff menu. Every row is one link; there is no second level and no expander. Which row a role sees and where
 * it leads is lib/ux/team-map.ts (`staffMap`); the addresses are the ones every earlier link used. Inbox shows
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
}: SidebarProps) {
  const language = useLanguage();
  const { t } = language;
  const pathname = usePathname() ?? '/operator';
  const address = useSyncExternalStore(subscribeToAddress, readAddress, readServerAddress);
  const { tenant, role } = useSyncExternalStore(
    subscribeTeamContext,
    readTeamContext,
    readServerTeamContext,
  );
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
  const lit = menuEntryForAddress({ place, pathname, search, hash }, role, options);
  // As in the sidebar before it: a section word on a page that is not the workspace is a full page change.
  const plain = pathname !== '/operator' && !sectionForSlug(pathname.split('/')[2] ?? '');
  const renderEntry = (entry: MenuEntry) => {
    const { text, words } = labelFor(entry.key, entry.label, language);
    const target = menuEntryHref(entry, role, urls, tenant, options);
    // "page" only on the row whose own address is open; "true" when another page of the row, another queue tab or a
    // page inside it is open.
    const own = menuEntryIsOwnPage(entry, role, place, pathname, options);
    const current = lit !== entry.key ? undefined : own ? 'page' : 'true';
    return (
      <li key={entry.key}>
        <NavLink
          href={target}
          name={text}
          icon={entry.icon}
          plain={plain || !opensWorkspace(target)}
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
      <ul>{menuEntriesFor(role, options).map(renderEntry)}</ul>
    </nav>
  );
}
