import { invoiceIssuerEnabled } from '@corridra/auth/customer-invoicing-real-issuer';
import { ownerPageEnabled } from '../../lib/owner-access';
import { problemReportsOffered } from '../../lib/problem-reports-offered';
import { programmeApplicationsOffered } from '../../lib/programme-applications-offered';
import { uxSwitchOn } from '../../lib/ux-switches';

/**
 * What the server tells the staff shell and the All Tools page: which optional pages exist. One source for the layout
 * and the page, read concurrently. Navigation only: every page and the server still decide who may open what, and a
 * read that fails answers "not offered" (never a fake page).
 *
 * `inboxPage` is the team desk switch, read for one reason only: the Inbox page body does not exist without it, so
 * with it off the Inbox and Programmes rows open the Settings tabs that hold those lists. The switch no longer
 * chooses the menu.
 */
export async function staffShellOptions() {
  const [problemReports, programmeApplications] = await Promise.all([
    problemReportsOffered(),
    programmeApplicationsOffered(),
  ]);
  return {
    urls: uxSwitchOn('CORRIDRA_UX_OPERATOR_URLS'),
    ownerPage: ownerPageEnabled(),
    problemReports,
    supply: uxSwitchOn('CORRIDRA_SUPPLY_SOURCES'),
    programmeApplications,
    invoiceIssuer: invoiceIssuerEnabled(),
    inboxPage: uxSwitchOn('CORRIDRA_UX_TEAM_DESK_V41'),
  };
}
