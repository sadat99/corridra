// Words for the page frame (components/ux/page-frame.tsx) that a page and its section component both need. A section
// drawn on its own, as the fixture specs do, still shows its own back link and helper line; with `framed` set the page
// frame shows the helper line once, under the title, and the section leaves both out. The account pages pass no back
// link to the frame (UI/UX.v4.1: inside main the menu is the one global path). Safe in server and client code.
import { realCustomerInput } from '@corridra/domain/customer-input-mode';

export const registrationsBack = { label: 'Back to my account', href: '/account' };

export function registrationsHelper(): string {
  return realCustomerInput()
    ? 'An invitation gives no access to the organiser’s workspace or private commercial details. Organisers see only the display name you agree to share.'
    : 'Fictional sample registration only. An invitation grants no organiser workspace membership or private commercial access. Only the display name you consent to share is visible to programme organisers.';
}

export const savedRequestBack = {
  label: 'Back to my saved requests',
  href: '/account#customer-requests',
};

export const savedRequestHelper =
  'Your submitted information. A request is not an accepted engagement, confirmed meeting or deal.';

// Home, Requests and All Tools (UI/UX.v3 audit, screens batch A): one helper line under the page title.
export const homeHelper = 'Start a request, or pick up where you left off.';
export const requestsHelper = 'Everything you sent, and the workspaces it belongs to.';
// Customer account v18 (gap spec 4.1): the three My Work tabs share one title and each has its own helper line. The
// Requests line is the shipped wording, not the canvas's: requests are private to the person who sent them, so
// "everything you can act on" would claim more than the page holds.
export const myWorkTitle = 'My work.';
export const myWorkHelpers = {
  requests: 'Everything you sent, across your businesses.',
  meetings: 'Meetings and visits the Corridra team sets up for your requests, in date order.',
  results: 'Reports and results for your requests, with the request each one belongs to.',
} as const;
// Customer account v18 (gap spec 7.1): Companies has the canvas title and one helper line. "My Businesses" is plain words
// here, because the sidebar already links to it. The profile link stays reachable from My Businesses.
export const companiesTitle = 'Companies.';
export const companiesHelper =
  'Other companies Corridra has found or introduced for your requests: suppliers and buyers. Not your own company; that is under My Businesses.';
// Customer account v18 (gap spec 8.1, 10.1, 11.1): the Delegations hub, Join or continue and Request assistance have the
// canvas titles. The Join helper leaves out the canvas line about looking around without an account: the page is signed in.
export const delegationsTitle = 'Delegations.';
export const delegationsHelper =
  'Group trips and programmes. Organise your own, take part in one, or ask Corridra to run one for you.';
export const joinTitle = 'Join or continue.';
export const joinHelper = 'Start with a code or link, or pick up where you left off.';
export const assistTitle = 'Ask Corridra to run a delegation.';
// Customer account v18 (gap spec 12.1 and 12.2): My Businesses has the canvas title and helper. The card text is the shipped
// wording, not the canvas's: "the requests the company owns" would claim a shared request list the server does not have,
// and the Personal sentence needs a Personal context that does not exist yet.
export const businessesTitle = 'My businesses.';
export const businessesHelper = 'Acting for a company is a choice at the top of every page.';
export const businessIntroTitle = 'What is a business here?';
export const businessIntro =
  'A business is a company you act for. It holds the team, the company profile, the requests sent for it, its invoices and its delegations. You can belong to several. What you can do depends on your role: owner, admin or member.';
// Customer account v18 (gap spec 13.1): Plan and Invoices has the canvas title. The helper names the business when it is
// known and says only what is limited: members can read the plan, invoices are for owners and admins (invoices-section.tsx);
// the canvas sentence about members seeing fees needs server work (ADR-096 contract 6) and is not shown.
export const billingTitle = 'Plan, invoices and billing.';
export function billingHelper(business: string | null): string {
  return business
    ? `${business} · invoices for owners and admins.`
    : 'Invoices for owners and admins.';
}
// Customer account v18 (gap spec 14.1): More has the canvas title and helper. My Businesses and Plan and Invoices are in the
// sidebar's Business group, so More no longer lists them.
export const moreTitle = 'More.';
export const moreHelper = 'Everything else, in one place.';
export const allToolsHelper = 'Search by name, or pick a group. Every page you can open is here.';

export function profileHelper(): string {
  return realCustomerInput()
    ? 'Company details, kept private to this workspace. Everything here is self-reported and unverified, and it is not linked to any company record.'
    : 'Sample details only, kept private to this workspace. Everything here is self-reported and unverified, and it is not linked to any company record.';
}
