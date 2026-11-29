'use client';
// The breadcrumb of the staff header (Operator OS Option D): plain text that names where the person is, such as
// "Commercial Work / Missions" or "Business / System Status". It is text, not links: the menu is the one path to a
// place (no repeated links), and the page title carries the rest. At 1024 px and wider the workspace name leads it, so
// the person always sees which workspace is open without a second select. It shows from 640 px (shells.css).
// Its name is "You are in" (an English word for now: no translation key exists and the native review is pending), so
// a page that draws its own Breadcrumb (the mission and Supply pages) never has two.
// A place that no menu row holds (the Authenticator, Problem Reports) shows no breadcrumb.
import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import { subscribeToHash } from '../../lib/address-store';
import { sectionForSlug } from '../../lib/operator-urls';
import { currentTeamSection } from '../../lib/ux/shells';
import {
  menuGroupsFor,
  menuItemForAddress,
  menuItemIsOwnPage,
  type TeamPlaceId,
} from '../../lib/ux/team-map';
import {
  readServerTeamContext,
  readTeamContext,
  subscribeTeamContext,
} from '../../lib/ux/team-context';
import {
  type TeamNavOptions,
  readServerTeamNavOptions,
  readTeamNavOptions,
  subscribeTeamNavOptions,
} from '../../lib/ux/team-nav-options';
import {
  readServerTeamSwitcher,
  readTeamSwitcher,
  subscribeTeamSwitcher,
} from '../../lib/ux/team-desk-v41';
import { useLanguage } from '../language-provider';

const readAddress = () => window.location.search + window.location.hash;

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

export function TeamBreadcrumb() {
  const { locale } = useLanguage();
  const pathname = usePathname() ?? '/operator';
  const address = useSyncExternalStore(subscribeToAddress, readAddress, () => '');
  const { tenant, role } = useSyncExternalStore(
    subscribeTeamContext,
    readTeamContext,
    readServerTeamContext,
  );
  const { workspaces, ...options }: TeamNavOptions = useSyncExternalStore(
    subscribeTeamNavOptions,
    readTeamNavOptions,
    readServerTeamNavOptions,
  );
  const switcher = useSyncExternalStore(
    subscribeTeamSwitcher,
    readTeamSwitcher,
    readServerTeamSwitcher,
  );
  const cut = address.indexOf('#');
  const search = cut < 0 ? address : address.slice(0, cut);
  const hash = cut < 0 ? '' : address.slice(cut);
  const place = (currentTeamSection(pathname, hash, sectionForSlug) || 'home') as TeamPlaceId;
  const lit = menuItemForAddress({ place, pathname, search, hash }, role, options);
  const found = menuGroupsFor(role, options)
    .map((group) => ({ group, item: group.items.find((item) => item.key === lit) }))
    .find((entry) => entry.item);
  if (!found?.item) return null;
  // "page" only where the row's own address is open (the sidebar's test); a segment or a page inside it is a location.
  const own = menuItemIsOwnPage(found.item, role, place, pathname);
  const workspace = (switcher?.workspaces ?? workspaces).find(
    (entry) => entry.id === (switcher?.current ?? tenant),
  )?.name;
  const parts = [
    ...(workspace ? [{ key: 'workspace', text: workspace }] : []),
    // Today and the foot have no group word: the row alone names the place.
    ...(found.group.label ? [{ key: 'group', text: found.group.label }] : []),
    { key: 'item', text: found.item.label },
  ];
  return (
    <nav
      className="ux-team-breadcrumb"
      aria-label="You are in"
      lang={locale !== 'en' ? 'en' : undefined}
    >
      <ol>
        {parts.map((part, index) => (
          <li
            key={part.key}
            data-part={part.key}
            aria-current={index === parts.length - 1 ? (own ? 'page' : 'location') : undefined}
          >
            {part.text}
          </li>
        ))}
      </ol>
    </nav>
  );
}
