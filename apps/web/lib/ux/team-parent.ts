// The parent of a staff page that is more than one level deep (operator v3, OV3-06): where its one back link leads.
// Every page under Business goes back to the Business landing; the Invoice Issuer goes back to All Tools (owner decision
// N6) and the customer preview goes back to Team and Access. Pure, so it is tested without a browser. The back link is
// navigation only: it grants nothing, and the parent page still checks the role.
import { teamSectionHref, workspaceQuery } from './shells';
import { allToolsPath, businessPath, staffMap } from './team-map';

export type TeamBack = { label: string; href: string };

export const businessBack = (workspace = ''): TeamBack => ({
  label: 'Back to Business',
  href: businessPath + workspaceQuery(workspace),
});

export const allToolsBack = (workspace = ''): TeamBack => ({
  label: 'Back to All Tools',
  href: allToolsPath + workspaceQuery(workspace),
});

/** The customer preview (/operator/view-as) belongs to Team and Access (/operator/controls with section addresses on). */
export const teamAccessBack = (urls: boolean, workspace = ''): TeamBack => ({
  label: 'Back to Team and Access',
  href: teamSectionHref('workspace-controls', urls, workspace),
});

/** The places that sit under Business: the places of its pages (Money to Readiness, Owner Controls) and All Tools. */
const businessPlaces = new Set<string>([
  'all-tools',
  ...staffMap
    .filter((entry) => entry.key === 'business')
    .flatMap((entry) => entry.pages.flatMap((page) => page.places.map((place) => place.id))),
]);

/** The back link of a place in view: Business for every page under it, otherwise none (a top page has no parent link). */
export function teamBackForPlace(place: string, workspace = ''): TeamBack | null {
  return businessPlaces.has(place) ? businessBack(workspace) : null;
}
