import { customerOrganisationLinksEnabled } from '@corridra/auth/customer-organisation-links';
import { customerServiceRequestsEnabled } from '@corridra/auth/customer-service-requests';

// Whether the two staff queues that the Inbox mounts as tabs five and six are offered in this environment. Server
// only, and only the switches each route checks first (so a tab never appears for a route that would answer 503).
// Nothing is read from the database and no count is made: who may read a request is still decided by the route.
const deliveryOn = () => process.env.CORRIDRA_DELIVERY_ENABLED === 'true';

/** The paid service request queue has its switches on: customer service requests and client delivery. */
export const paidServicesOffered = () => customerServiceRequestsEnabled() && deliveryOn();

/** The company link review has its switches on: customer organisation links and client delivery. */
export const companyLinksOffered = () => customerOrganisationLinksEnabled() && deliveryOn();
