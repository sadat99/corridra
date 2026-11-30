import { customerBillingEnabled } from '@corridra/auth/customer-billing';
import { CustomerShell } from '../../../components/customer-shell';
import { WorkspaceChooser } from '../../../components/workspace-chooser';
import { uxSwitchOn } from '../../../lib/ux-switches';
import { billingHelper, billingTitle } from '../frame-copy';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = {
  title: 'Plan and billing | Corridra',
  robots: { index: false, follow: false },
};
export default function Page() {
  // Customer account v18 (live by default); set to "false", the page keeps its earlier title.
  const v18 = uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18');
  return (
    <CustomerShell
      tab="more"
      eyebrow="ACCOUNT"
      title={v18 ? billingTitle : 'Plan and billing'}
      frame={v18 ? { helper: billingHelper(null) } : undefined}
    >
      <WorkspaceChooser kind="billing" enabled={customerBillingEnabled()} />
    </CustomerShell>
  );
}
