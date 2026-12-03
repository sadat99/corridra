import { realCustomerInput } from '@corridra/domain/customer-input-mode';
import { z } from 'zod';
import { redirect, notFound } from 'next/navigation';
import { WorkspaceShell } from '../../../../components/workspace-shell';
import { CustomerShell } from '../../../../components/customer-shell';
import { customerRequestsEnabled } from '@corridra/auth/customer-requests';
import { customerWorkspacesEnabled } from '@corridra/auth/customer-workspaces';
import { customerMissionDraftsEnabled } from '@corridra/auth/customer-mission-drafts';
import { readNeonAuthConfig } from '@corridra/config';
import { neonAuth } from '../../../../lib/neon-auth';
import { foundations } from '../../../../lib/foundations';
import { PrivateRequestIntake } from '../private-request-intake';
import { NewRequestWizard } from '../../../plan/wizard-v18';
import { goalFrom } from '../../../../lib/ux/new-request-goal';
import { markedBusinessName } from '../../../../lib/business-name-mark';
import { uxSwitchOn } from '../../../../lib/ux-switches';
import { SendingFor } from './sending-for';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = {
  title: realCustomerInput() ? 'Private request | Corridra' : 'Private sample request | Corridra',
  robots: { index: false, follow: false },
};
function unavailable(
  message = realCustomerInput()
    ? 'Private requests are unavailable.'
    : 'Private sample requests are unavailable.',
  back = { href: '/account', label: 'Return to your account' },
) {
  const title = realCustomerInput() ? 'Private request' : 'Private sample request';
  const body = (
    <>
      <p role="status">{message}</p>
      <a className="text-link" href={back.href}>
        {back.label}
      </a>
    </>
  );
  // Customer account v18: the closed and failed branches sit in the same customer frame as the form (sidebar, phone bar and
  // header), never the older workspace header. With the switch at "false" they are exactly as before.
  if (uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18'))
    return (
      <CustomerShell tab="work" eyebrow="REQUESTS" title={title}>
        {body}
      </CustomerShell>
    );
  return (
    <WorkspaceShell eyebrow="YOUR ACCOUNT" title={title} compact>
      {body}
    </WorkspaceShell>
  );
}
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>;
  searchParams?: Promise<{ goal?: string | string[] }>;
}) {
  // A closed gate must not read provider state, optional schema or private data.
  if (!customerRequestsEnabled() || !customerWorkspacesEnabled()) return unavailable();
  const id = z.uuid().safeParse((await params).workspaceId);
  if (!id.success) notFound();
  const issuer = readNeonAuthConfig()?.NEON_AUTH_BASE_URL;
  const auth = neonAuth();
  if (!issuer || !auth) return unavailable();
  const session = await auth.getSession({ query: { disableCookieCache: true } }).catch(() => null);
  if (!session || session.error)
    return unavailable('Your account could not be checked. Please try again.');
  const { data } = session;
  if (!data?.user) redirect('/signin');
  if (data.user.emailVerified !== true) redirect('/verify-email');
  const services = foundations();
  if (!services) return unavailable();
  let name: string;
  // The person as the account names them: the display name, else the address they signed in with.
  const person =
    (typeof data.user.name === 'string' ? data.user.name.trim() : '') || data.user.email || '';
  let realMode = false;
  const v18 = uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18');
  try {
    await services.ready;
    // Independent request admission and selected workspace membership are both
    // checked using fresh server proofs; neither browser props nor email grant it.
    await services.customerRequests.list({ pageSize: 1 }, data.user.id, issuer);
    const workspaces = await services.customerWorkspaces.list(data.user.id, issuer);
    const selected = workspaces.find((workspace) => workspace.id === id.data);
    if (!selected)
      return unavailable('Private request access for this workspace could not be confirmed.');
    // The database refuses a new request for an archived business on submit as well; the page says so first,
    // and never offers the form. Restoring the business brings the form back.
    if (selected.archived)
      return unavailable('This business is archived. Restore it to start a request.', {
        href: '/account/businesses',
        label: 'Return to My Businesses',
      });
    // Customer account v18: a made-up example business says so in a live account, in the header, the card and the form.
    name = uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')
      ? markedBusinessName(selected.name, selected.synthetic)
      : selected.name;
    realMode = selected.synthetic === false;
  } catch {
    return unavailable(
      'Private request access could not be confirmed. Reload your account before continuing.',
    );
  }
  return (
    <CustomerShell tab="work" eyebrow="REQUESTS" title="What do you want to achieve?">
      {v18 && <SendingFor person={person} business={name} />}
      {/* Customer account v18: a real business opens the six-step dialog (name, email and business come from the account
          and Acting for). A sample business keeps the five-step form, which asks for the test address a sample request
          needs; with the switch at "false" every business keeps it. */}
      {v18 && realMode ? (
        <NewRequestWizard
          scope={{ issuer, subject: data.user.id, workspaceId: id.data }}
          person={{
            name: typeof data.user.name === 'string' ? data.user.name.trim() : '',
            email: typeof data.user.email === 'string' ? data.user.email : '',
          }}
          business={name}
          draftsEnabled={customerMissionDraftsEnabled()}
          resume={false}
          presetGoal={goalFrom((await searchParams)?.goal)}
        />
      ) : (
        <PrivateRequestIntake
          issuer={issuer}
          subject={data.user.id}
          workspaceId={id.data}
          realMode={realMode}
          workspaceName={name}
          windowDesign={uxSwitchOn('CORRIDRA_UX_PLAN_V10')}
        />
      )}
    </CustomerShell>
  );
}
