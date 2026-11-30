import { notFound } from 'next/navigation';
import { z } from 'zod';
import { customerInvoicingEnabled } from '@corridra/auth/customer-invoicing';
import { customerRealInvoicingEnabled } from '@corridra/auth/customer-invoicing-real';
import { customerSimulatedPaymentsEnabled } from '@corridra/auth/customer-payments-simulated';
import { realUseEnabled } from '@corridra/auth/customer-production';
import { CustomerShell } from '../../../../components/customer-shell';
import { BillingOverviewView } from '../billing-overview';
import { InvoicesSection } from '../invoices-section';
import { RealInvoicesSection } from '../real-invoices-section';
import { SimulatedPaymentsSection } from '../simulated-payments-section';
import { billingSession } from '../session';
import { billingBusinessName } from '../business-name';
import { uxSwitchOn } from '../../../../lib/ux-switches';
import { billingHelper, billingTitle } from '../../frame-copy';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = {
  title: 'Plan and billing | Corridra',
  robots: { index: false, follow: false },
};
export default async function Page({ params }: { params: Promise<{ workspaceId: string }> }) {
  const id = z.uuid().safeParse((await params).workspaceId);
  if (!id.success) notFound();
  const session = await billingSession();
  if ('notice' in session) return session.notice;
  // Customer account v18 (live by default); set to "false", the page keeps its earlier title and tabs.
  const v18 = uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18');
  const business = v18 ? await billingBusinessName(session.subject, session.issuer, id.data) : null;
  return (
    <CustomerShell
      tab="more"
      eyebrow="YOUR WORKSPACE"
      title={v18 ? billingTitle : 'Plan and billing'}
      frame={v18 ? { helper: billingHelper(business) } : undefined}
    >
      <BillingOverviewView
        v18={v18}
        subject={session.subject}
        issuer={session.issuer}
        workspaceId={id.data}
        invoicing={customerInvoicingEnabled()}
        sampleOnly={
          !realUseEnabled() && customerInvoicingEnabled() ? (
            <InvoicesSection
              subject={session.subject}
              issuer={session.issuer}
              workspaceId={id.data}
              v18={v18}
            />
          ) : null
        }
        extraTabs={[
          ...(realUseEnabled() && customerRealInvoicingEnabled()
            ? [
                {
                  id: 'invoices',
                  label: 'Invoices',
                  panel: (
                    <RealInvoicesSection
                      subject={session.subject}
                      issuer={session.issuer}
                      workspaceId={id.data}
                      v18={v18}
                    />
                  ),
                },
              ]
            : []),
          ...(realUseEnabled() && customerSimulatedPaymentsEnabled()
            ? [
                {
                  id: 'payments',
                  label: 'Payments',
                  panel: (
                    <SimulatedPaymentsSection
                      subject={session.subject}
                      issuer={session.issuer}
                      workspaceId={id.data}
                    />
                  ),
                },
              ]
            : []),
        ]}
      />
    </CustomerShell>
  );
}
