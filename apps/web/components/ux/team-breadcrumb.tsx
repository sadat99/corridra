'use client';
// The breadcrumb of the staff header (operator v3): plain text that names where the person is, such as
// "Commercial Work / Missions" or "Business / System Status". It is text, not links: the menu is the one path to a
// place (no repeated links), and the page title carries the rest. No workspace name leads it (every staff member has
// one workspace). It shows from 640 px (shells.css).
// Its name is "You are in" (an English word for now: no translation key exists and the native review is pending), so
// a page that draws its own Breadcrumb (the mission and Supply pages) never has two.
// A place that no menu row holds (the Authenticator, Problem Reports) shows no breadcrumb.
import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import { subscribeToHash } from '../../lib/address-store';
import { sectionForSlug } from '../../lib/operator-urls';
import { currentTeamSection } from '../../lib/ux/shells';
import { teamBreadcrumbFor, type TeamPlaceId } from '../../lib/ux/team-map';
import {
  readServerTeamContext,
  readTeamContext,
  subscribeTeamContext,
} from '../../lib/ux/team-context';
import {
  readServerTeamNavOptions,
  readTeamNavOptions,
  subscribeTeamNavOptions,
} from '../../lib/ux/team-nav-options';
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
  const { role } = useSyncExternalStore(
    subscribeTeamContext,
    readTeamContext,
    readServerTeamContext,
  );
  const options = useSyncExternalStore(
    subscribeTeamNavOptions,
    readTeamNavOptions,
    readServerTeamNavOptions,
  );
  const cut = address.indexOf('#');
  const search = cut < 0 ? address : address.slice(0, cut);
  const hash = cut < 0 ? '' : address.slice(cut);
  const place = (currentTeamSection(pathname, hash, sectionForSlug) || 'home') as TeamPlaceId;
  const where = teamBreadcrumbFor({ place, pathname, search, hash }, role, options);
  if (!where) return null;
  return (
    <nav
      className="ux-team-breadcrumb"
      aria-label="You are in"
      lang={locale !== 'en' ? 'en' : undefined}
    >
      <ol>
        {where.parts.map((part, index) => (
          <li
            key={part}
            data-part={index === where.parts.length - 1 ? 'item' : 'group'}
            aria-current={
              index === where.parts.length - 1 ? (where.own ? 'page' : 'location') : undefined
            }
          >
            {part}
          </li>
        ))}
      </ol>
    </nav>
  );
}
