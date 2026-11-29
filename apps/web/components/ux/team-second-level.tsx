'use client';
// The segment strip of the staff shell (Operator OS Option D): the places of the group the page belongs to, as a
// row of links under the page header, on every staff page. Where the page already draws its own strip under its
// title this draws nothing, so a person never sees two. A single place shows no row.
// Counts are not shown until a real count exists for a place; no number is invented. The server still decides.
// Owner: S4.
import { useContext } from 'react';
import { TeamDeskV41Context } from '../../lib/ux/team-desk-v41';
import { pageDrawsOwnStrip } from '../../lib/ux/page-pattern';
import { TeamPageSegments, useDeskPlace } from './desk-segments';

export function TeamSecondLevel({
  urls,
  ownerPage,
}: {
  urls: boolean;
  ownerPage: boolean;
  /** Still passed by the page bodies; the shell no longer reads it. */
  desk?: boolean;
}) {
  const deskContext = useContext(TeamDeskV41Context);
  const place = useDeskPlace('home');
  // The page draws its own strip only where it knows the place (see pageDrawsOwnStrip); everywhere else this does.
  if (pageDrawsOwnStrip({ deskContext, urls, place })) return null;
  return <TeamPageSegments place="home" urls={urls} ownerPage={ownerPage} />;
}
