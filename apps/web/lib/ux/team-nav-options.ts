// The optional pages the server says exist and the workspaces of the signed-in person, for the parts of the staff shell
// that cannot be given them as props (the header breadcrumb): the frame publishes them once, the breadcrumb reads them. Convenience only: they decide which
// row the breadcrumb names, never what a role may open. Owner: S4.
import type { MenuOptions } from './team-map';
import type { TeamWorkspace } from './team-desk-v41';

export type TeamNavOptions = Required<MenuOptions> & { workspaces: readonly TeamWorkspace[] };

const empty: TeamNavOptions = {
  supply: false,
  problemReports: false,
  inboxPage: true,
  programmeApplications: false,
  ownerPage: false,
  invoiceIssuer: false,
  workspaces: [],
};
let current: TeamNavOptions = empty;
const listeners = new Set<() => void>();

const same = (a: TeamNavOptions, b: TeamNavOptions) =>
  a.supply === b.supply &&
  a.problemReports === b.problemReports &&
  a.inboxPage === b.inboxPage &&
  a.programmeApplications === b.programmeApplications &&
  a.ownerPage === b.ownerPage &&
  a.invoiceIssuer === b.invoiceIssuer &&
  a.workspaces.length === b.workspaces.length &&
  a.workspaces.every(
    (entry, index) =>
      entry.id === b.workspaces[index]?.id && entry.name === b.workspaces[index]?.name,
  );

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
