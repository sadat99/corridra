// The staff addresses that stopped being pages (ADR-099): the Business list, All Tools and the customer preview
// (View As). Each one still resolves: the proxy sends it to Business, Money, with the chosen workspace kept. The target
// set is closed (one section address from `teamSectionHref`), so this can never be used as an open redirect.
import { teamSectionHref } from './shells';

const retired = /^\/operator\/(?:business|all-tools|view-as)(?:\/.*)?$/;

/** Where a retired address leads, or null for every other address. */
export function retiredAddressTarget(
  pathname: string,
  workspace: string | null,
  urls: boolean,
): string | null {
  return retired.test(pathname)
    ? teamSectionHref('workspace-commercial', urls, workspace ?? '')
    : null;
}
