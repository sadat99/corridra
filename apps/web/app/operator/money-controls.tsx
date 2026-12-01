'use client';
import { StepUpReads } from '../../components/ux/step-up-reads';
import { CustomerServiceRequests } from './customer-service-requests';
import { CustomerBilling } from './customer-billing';
import { CustomerInvoicing } from './customer-invoicing';
import { CustomerRealInvoicing } from './customer-real-invoicing';
import { CustomerSimulatedPayments } from './customer-simulated-payments';
import { useOperatorFlags } from './operator-flags';
import { issuerLinkFor, ownerIssuerLinkLabel } from '../../lib/owner-access';
import './money-controls.css';

/**
 * Option D, Money (S13): the workspace's plans, invoices and payments, moved here from Reports unchanged. Owners and
 * admins only, the same check Reports made; each block keeps its id (the addresses `#billing-...` land on it), its
 * component and its reads, and the group keeps one re-verify line for the fresh authenticator check the reads need.
 * The issuer link is drawn only for the owner while the server says the issuer screen is switched on. The hub sits in
 * one closed fold so Money keeps its page budget; it stays mounted while closed, and an address naming a block inside
 * it opens the fold (the workspace's openFoldsAround).
 */
export function MoneyControls({ tenant, role }: { tenant: string; role: string }) {
  const { invoiceIssuer } = useOperatorFlags();
  if (!['owner', 'admin'].includes(role)) return null;
  const issuerLink = issuerLinkFor({ id: tenant, role }, invoiceIssuer);
  return (
    <details id="money-billing" className="money-billing-fold">
      <summary>
        <h3>Plans, Invoices and Payments</h3>
      </summary>
      <section aria-label="Plans, Invoices and Payments" className="billing-hub">
        {issuerLink ? (
          <div className="money-controls-head">
            <a className="text-link" href={issuerLink} lang="en">
              {ownerIssuerLinkLabel}
            </a>
          </div>
        ) : null}
        <nav aria-label="Jump to a billing section" className="billing-jump">
          <a href="#billing-services">Services</a>
          <a href="#billing-plans">Plans</a>
          <a href="#billing-sample-invoices">Sample Invoices</a>
          <a href="#billing-invoices">Invoices</a>
          <a href="#billing-payments">Payments</a>
        </nav>
        <StepUpReads what="plans, invoices and payments">
          <div id="billing-services" tabIndex={-1}>
            <CustomerServiceRequests tenant={tenant} />
          </div>
          <div id="billing-plans" tabIndex={-1}>
            <CustomerBilling tenant={tenant} />
          </div>
          <div id="billing-sample-invoices" tabIndex={-1}>
            <CustomerInvoicing tenant={tenant} />
          </div>
          <div id="billing-invoices" tabIndex={-1}>
            <CustomerRealInvoicing tenant={tenant} />
          </div>
          <div id="billing-payments" tabIndex={-1}>
            <CustomerSimulatedPayments tenant={tenant} />
          </div>
        </StepUpReads>
      </section>
    </details>
  );
}
