import { redirect, notFound } from 'next/navigation';
import { readNeonAuthConfig } from '@corridra/config';
import { customerCompaniesEnabled } from '@corridra/auth/customer-companies';
import { customerServiceRequestsEnabled } from '@corridra/auth/customer-service-requests';
import { WorkspaceShell } from '../../../../components/workspace-shell';
import { CustomerShell } from '../../../../components/customer-shell';
import { neonAuth } from '../../../../lib/neon-auth';
import { companyIdPattern } from '../../../../lib/ux/company-page';
import { uxSwitchOn } from '../../../../lib/ux-switches';
import { companiesTitle } from '../../frame-copy';
import { CompanyDetail } from '../company-detail';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = {
  title: 'Your approved companies | Corridra',
  robots: { index: false, follow: false },
};

/**
 * One approved company, read-only (customer account v18). This page checks the switch, the module and the session and
 * draws the frame; it reads nothing about any company. The company is read in the browser, like the Companies list,
 * so no company detail is in the page the server sends.
 */
export default async function Page({ params }: { params: Promise<{ companyId: string }> }) {
  // Customer account v18 (live by default); set to "false", this page does not exist, as before.
  if (!uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')) notFound();
  const { companyId } = await params;
  if (!companyIdPattern.test(companyId)) notFound();
  if (!customerCompaniesEnabled())
    return (
      <WorkspaceShell eyebrow="YOUR ACCOUNT" title={companiesTitle} compact>
        <p role="status">Approved companies are unavailable.</p>
        <a className="text-link" href="/account">
          Return to your account
        </a>
      </WorkspaceShell>
    );
  const issuer = readNeonAuthConfig()?.NEON_AUTH_BASE_URL;
  const auth = neonAuth();
  const session = await auth?.getSession({ query: { disableCookieCache: true } }).catch(() => null);
  if (!issuer || !session || session.error)
    return (
      <WorkspaceShell eyebrow="YOUR ACCOUNT" title={companiesTitle} compact>
        <p role="alert">Your account could not be checked. Return to your account and try again.</p>
        <a className="text-link" href="/account">
          Return to your account
        </a>
      </WorkspaceShell>
    );
  if (!session.data?.user)
    redirect(`/signin?next=${encodeURIComponent('/account/companies/' + companyId)}`);
  if (session.data.user.emailVerified !== true) redirect('/verify-email');
  return (
    <CustomerShell tab="companies" eyebrow="YOUR COMMERCIAL WORKSPACE" title={null} quietTitle>
      <CompanyDetail
        id={companyId}
        subject={session.data.user.id}
        issuer={issuer}
        serviceRequestsEnabled={customerServiceRequestsEnabled()}
      />
    </CustomerShell>
  );
}
