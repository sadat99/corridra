'use client';
// The parts of a team desk page header that follow the address (team desk v4.1, unit D4): the title, the
// purpose line with the one primary action, and the rows of links under them: the family row of the menu row the page
// belongs to (operator v3: Missions, Meetings, Inbox; Companies, Supply, Helpers) and the segments of its group. All read
// ONE place, so they always agree: a `#` part wins (an old link), then the section word of the address, and
// the place the server named is used for the server render and for an address that names no place. The role
// comes from the loaded workspace, the same read the team menu uses. Convenience only: a segment is listed for
// a role that may open it and the server still decides. With the role not yet known only what every role may
// open is listed, so nothing is offered and then taken away.
import { usePathname } from 'next/navigation';
import { useSyncExternalStore, type ReactNode } from 'react';
import { subscribeToHash } from '../../lib/address-store';
import { sectionForSlug } from '../../lib/operator-urls';
import {
  deskOwnPages,
  deskPattern,
  deskPlaceAllowed,
  deskSegmentsFor,
  isDeskPlace,
  type DeskPlaceId,
} from '../../lib/ux/page-pattern';
import { currentTeamSection } from '../../lib/ux/shells';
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
import { businessStripFor, menuFamilyFor } from '../../lib/ux/team-map';
import { PageFrameLead } from './page-frame';
import { SegmentLinks } from './sub-tabs';
import { BusinessStrip } from './business-strip';
import { TeamFamilyTabs } from './team-family-tabs';

/** The place in view. `place` is what the server rendered; the address is read once the page is in the browser. */
export function useDeskPlace(place: DeskPlaceId): DeskPlaceId {
  const pathname = usePathname() ?? '/operator';
  const hash = useSyncExternalStore(
    subscribeToHash,
    () => window.location.hash,
    () => '',
  );
  const section = currentTeamSection(pathname, hash, sectionForSlug);
  const { role } = useSyncExternalStore(
    subscribeTeamContext,
    readTeamContext,
    readServerTeamContext,
  );
  // A page of its own (the Inbox, a Supply page) is the place its server named: its address names no section.
  if (Object.hasOwn(deskOwnPages, place)) return place;
  // A section the loaded role may not open shows Today (the workspace says so there), so the header is Today's
  // and never the title and purpose line of a page that is not on screen. Until the role is known nothing moves.
  // The Authenticator is a pop-up over Today (ADR-099), so the page behind it keeps Today's header.
  if (section === 'workspace-authenticator') return 'home';
  if (section && isDeskPlace(section) && role !== null && !deskPlaceAllowed(section, role))
    return 'home';
  if (section) return isDeskPlace(section) ? section : place;
  // No `#` part and no section word: the workspace home, or a page of its own that named its place.
  return pathname === '/operator' ? 'home' : place;
}

export function DeskTitle({ place }: { place: DeskPlaceId }) {
  return deskPattern(useDeskPlace(place)).title;
}

/**
 * The header's primary-action slot for a workspace section whose one primary action needs the section's loaded
 * data (unit D11: "Propose Meeting"). The section draws its button into this element; it stays empty, and takes
 * no room, for a role or a state that has no such action.
 */
export const deskPrimarySlotId = 'ux-desk-primary-slot';
const slotPlaces: readonly DeskPlaceId[] = ['workspace-meetings'];

export function DeskLead({ place, primary }: { place: DeskPlaceId; primary?: ReactNode }) {
  const current = useDeskPlace(place);
  const slot = slotPlaces.includes(current) ? (
    <div id={deskPrimarySlotId} className="ux-desk-primary-slot" />
  ) : undefined;
  return <PageFrameLead helper={deskPattern(current).purpose} primary={primary ?? slot} />;
}

export function TeamPageSegments({
  place,
  urls,
  ownerPage,
}: {
  place: DeskPlaceId;
  urls: boolean;
  ownerPage: boolean;
}) {
  const current = useDeskPlace(place);
  const pathname = usePathname() ?? '/operator';
  const { tenant, role } = useSyncExternalStore(
    subscribeTeamContext,
    readTeamContext,
    readServerTeamContext,
  );
  const navOptions = useSyncExternalStore(
    subscribeTeamNavOptions,
    readTeamNavOptions,
    readServerTeamNavOptions,
  );
  const { label, segments } = deskSegmentsFor(current, role, {
    urls,
    ownerPage,
    workspace: tenant,
  });
  // A page more than one level deep (a mission room) is inside its row's page and has its own back link, so only the
  // top pages of a row draw the family row.
  const family = /^\/operator\/[^/]+\/[^/]+/.test(pathname)
    ? null
    : menuFamilyFor(current, role, { ...navOptions, urls, workspace: tenant });
  // The Business pages draw the Business strip (ADR-099); a page inside one (a deeper address) does not.
  const business = /^\/operator\/[^/]+\/[^/]+/.test(pathname)
    ? null
    : businessStripFor(role, { ...navOptions, place: current, urls, workspace: tenant });
  // A destination is linked once on a page: where the open page's own row already links the page the strip marks
  // as open (Settings, Team, System), the strip draws that word lit and the row carries the link.
  const addressOf = (href: string) => {
    const url = new URL(href, 'http://corridra.invalid');
    return url.pathname + url.hash;
  };
  const rowPlaces = new Set(segments.map((segment) => addressOf(segment.href)));
  const stripTabs = business
    ? business.segments.map((tab) =>
        tab.current && segments.length >= 2 && rowPlaces.has(addressOf(tab.href))
          ? { ...tab, plain: true as const }
          : tab,
      )
    : [];
  return (
    <>
      {family ? <TeamFamilyTabs label={family.label} tabs={family.segments} /> : null}
      {business && business.segments.length > 0 ? (
        // The strip and the open page's own tabs share one row where there is room, and stack where there is not.
        <div className="ux-business-row">
          <BusinessStrip label={business.label} tabs={stripTabs} />
          <SegmentLinks label={label} segments={segments} />
        </div>
      ) : (
        <SegmentLinks label={label} segments={segments} />
      )}
    </>
  );
}
