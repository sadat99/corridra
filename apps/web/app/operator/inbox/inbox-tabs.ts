// The tabs of the Inbox page and their order, in one place so the order is tested without a browser. The four
// first tabs keep the order they have always had; Paid services and Company link requests follow them. A tab that is
// not offered in this environment is absent.
export type InboxOffers = {
  /** Report a Problem is offered, so its list exists. */
  problemReports: boolean;
  /** Programme applications are offered. */
  programmeApplications: boolean;
  /** The helper interest register answered that it is installed. */
  helpers: boolean;
  /** The paid service request queue is offered. */
  paidServices: boolean;
  /** The company link review is offered. */
  companyLinks: boolean;
};

export type InboxTabKey = 'reports' | 'erasure' | 'applications' | 'helpers' | 'services' | 'links';

/** The layout budget: at most five tabs show in all, More included. */
export const inboxMaxTabs = 5;

/**
 * The tabs that show and the queues under More. Up to five queues each have a tab. With more, the first four keep
 * their tab and the rest sit under More, so five tabs show in all.
 */
export function splitInboxTabs(order: readonly InboxTabKey[]) {
  if (order.length <= inboxMaxTabs) return { visible: [...order], more: [] as InboxTabKey[] };
  return { visible: order.slice(0, inboxMaxTabs - 1), more: order.slice(inboxMaxTabs - 1) };
}

export function inboxTabOrder(offers: InboxOffers): InboxTabKey[] {
  return [
    ...(offers.problemReports ? (['reports'] as const) : []),
    'erasure',
    ...(offers.programmeApplications ? (['applications'] as const) : []),
    ...(offers.helpers ? (['helpers'] as const) : []),
    ...(offers.paidServices ? (['services'] as const) : []),
    ...(offers.companyLinks ? (['links'] as const) : []),
  ];
}
