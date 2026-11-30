import { foundations } from '../../../lib/foundations';
import { markedBusinessName } from '../../../lib/business-name-mark';

/**
 * The name of one business for the Plan and Invoices helper line (customer account v18), read for this person from the
 * same workspace list the account has always used. Display only: it grants nothing, and the billing reads check the role
 * again. Anything that cannot be read is no name, and the helper line then says only who the page is for.
 */
export async function billingBusinessName(
  subject: string,
  issuer: string,
  workspaceId: string,
): Promise<string | null> {
  const services = foundations();
  if (!services) return null;
  try {
    await services.ready;
    const business = (await services.customerWorkspaces.list(subject, issuer)).find(
      (row) => row.id === workspaceId,
    );
    if (!business) return null;
    return markedBusinessName(business.name, business.synthetic);
  } catch {
    return null;
  }
}
