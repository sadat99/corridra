// The optional pages the server says exist, for the parts of the staff shell that cannot be given them as props (the
// header breadcrumb and the family row under a page title): the frame publishes them once, those parts read them.
// Convenience only: they decide which row the breadcrumb names and which pages a family row lists, never what a role
// may open. Owner: S4.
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

const same = (a: TeamNavOptions, b: TeamNavOptions) =>
  a.supply === b.supply &&
  a.problemReports === b.problemReports &&
  a.inboxPage === b.inboxPage &&
  a.programmeApplications === b.programmeApplications &&
  a.ownerPage === b.ownerPage &&
  a.invoiceIssuer === b.invoiceIssuer;

export function publishTeamNavOptions(next: Partial<TeamNavOptions>) {
  const merged: TeamNavOptions = { ...empty, ...next };
  if (same(merged, current)) return;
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
