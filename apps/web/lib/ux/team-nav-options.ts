// The optional pages the server says exist, for the parts of the staff shell that cannot be given them as props (the
// header breadcrumb): the frame publishes them once, the breadcrumb reads them. Convenience only: they decide which
// row the breadcrumb names, never what a role may open. Owner: S4.
import type { MenuOptions } from './team-map';

export type TeamNavOptions = Required<MenuOptions>;

const empty: TeamNavOptions = {
  supply: false,
  problemReports: false,
  inboxPage: true,
  programmeApplications: false,
  ownerPage: false,
  invoiceIssuer: false,
};
let current: TeamNavOptions = empty;
const listeners = new Set<() => void>();

export function publishTeamNavOptions(next: Partial<TeamNavOptions>) {
  const merged: TeamNavOptions = { ...empty, ...next };
  if (
    (Object.keys(merged) as (keyof TeamNavOptions)[]).every((key) => merged[key] === current[key])
  )
    return;
  current = merged;
  listeners.forEach((listener) => listener());
}
export function subscribeTeamNavOptions(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export const readTeamNavOptions = () => current;
export const readServerTeamNavOptions = () => empty;
