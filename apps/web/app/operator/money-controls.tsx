'use client';
import { StepUpReads } from '../../components/ux/step-up-reads';
import { CustomerServiceRequests } from './customer-service-requests';
import { CustomerBilling } from './customer-billing';
import { CustomerInvoicing } from './customer-invoicing';
import { CustomerRealInvoicing } from './customer-real-invoicing';
import { CustomerSimulatedPayments } from './customer-simulated-payments';
import { useOperatorFlags } from './operator-flags';
import { issuerLinkFor } from '../../lib/owner-access';
import { wsLane4En as words } from '../../lib/i18n/ws/ws-lane4';
import './money-controls.css';

/**
 * Option D, Money (S13): the workspace's plans, invoices and payments, moved here from Reports unchanged. Owners and
 * admins only, the same check Reports made; each block keeps its id (the addresses `#billing-...` land on it), its
 * component and its reads, and the group keeps one re-verify line for the fresh authenticator check the reads need.
 * The issuer link is drawn only for the owner while the server says the issuer screen is switched on.
 */
export function MoneyControls({ tenant, role }: { tenant: string; role: string }) {
  const { invoiceIssuer } = useOperatorFlags();
  if (!['owner', 'admin'].includes(role)) return null;
  const issuerLink = issuerLinkFor({ id: tenant, role }, invoiceIssuer);
  return (
    <section aria-label="Plans, invoices and payments" className="billing-hub">
      <div className="money-controls-head">
        <h3>Plans, invoices and payments</h3>
        {issuerLink ? (
          <a className="text-link" href={issuerLink} lang="en">
            {words['wsl4.money.issuerLink']}
          </a>
        ) : null}
      </div>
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
  );
}
