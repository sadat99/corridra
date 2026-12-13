import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { invoiceIssuerEnabled } from '@corridra/auth/customer-invoicing-real-issuer';
import { AccessState } from '../../../components/access-state';
import { TeamBackLink } from '../../../components/ux/team-back-link';
import { WorkspaceShell } from '../../../components/workspace-shell';
import { foundations } from '../../../lib/foundations';
import { settingsBack } from '../../../lib/ux/team-parent';
import { uxSwitchOn } from '../../../lib/ux-switches';
import { InvoiceIssuerForm } from './invoice-issuer-form';
import { chooseIssuerTenant } from './issuer-access';

export const dynamic = 'force-dynamic';
// With the switch off the page does not exist, so not even its name is sent in the 404 answer.
export function generateMetadata() {
  return {
    ...(invoiceIssuerEnabled() ? { title: 'Invoice issuer | Corridra' } : {}),
    robots: { index: false, follow: false },
  };
}

function Denied({ children, workspace }: { children: string; workspace?: string }) {
  return (
    <WorkspaceShell
      eyebrow="OWNER ONLY"
      title="Invoice issuer"
      above={
        <TeamBackLink back={settingsBack(uxSwitchOn('CORRIDRA_UX_OPERATOR_URLS'), workspace)} />
      }
    >
      <AccessState kind="denied">
        <p>{children}</p>
      </AccessState>
    </WorkspaceShell>
  );
}

/**
 * ADR-092 (unit B8). Owner only. With CORRIDRA_INVOICE_ISSUER off the page does not exist. The page itself reads
 * nothing about the issuer: the form asks the route, and the database decides again who may read and who may save.
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string }>;
}) {
  if (!invoiceIssuerEnabled()) notFound();
  const requested = (await searchParams).workspace;
  const s = foundations();
  if (!s)
    return (
      <Denied workspace={requested}>
        The protected workspace is not configured in this environment.
      </Denied>
    );
  await s.ready;
  const identity = await s.provider.getSession(await headers());
  if (!identity)
    redirect('/operator/signin?next=' + encodeURIComponent('/operator/invoice-issuer'));
  const tenant = chooseIssuerTenant(await s.access.tenants(identity.token), requested);
  if (!tenant)
    return (
      <Denied workspace={requested}>
        This page is for the workspace owner. Ask the owner to enter the issuer details.
      </Denied>
    );
  return (
    <WorkspaceShell
      eyebrow="OWNER ONLY"
      title="Invoice issuer"
      above={
        <TeamBackLink back={settingsBack(uxSwitchOn('CORRIDRA_UX_OPERATOR_URLS'), tenant.id)} />
      }
      className="ux-invoice-issuer"
      lead={
        <p>
          The company details printed on every real invoice. You type them here and confirm with
          your authenticator code.
        </p>
      }
    >
      <InvoiceIssuerForm tenant={tenant.id} />
    </WorkspaceShell>
  );
}
