import '../page-budget.css';
import { customerProgrammeProjectionsEnabled } from '@corridra/auth/customer-programme-projections';
import { realCustomerInput } from '@corridra/domain/customer-input-mode';
import { customerProgrammeContextEnabled } from '@corridra/auth/customer-programme-context';
import { customerMissionSharesEnabled } from '@corridra/auth/customer-mission-shares';
import { customerMissionDraftsEnabled } from '@corridra/auth/customer-mission-drafts';
import { redirect } from 'next/navigation';
import { customerParticipantsEnabled } from '@corridra/auth/customer-participants';
import { customerProgrammeCoordinationEnabled } from '@corridra/auth/customer-programme-coordination';
import { customerProgrammeTermsEnabled } from '@corridra/auth/customer-programme-terms';
import { readNeonAuthConfig } from '@corridra/config';
import { WorkspaceShell } from '../../../components/workspace-shell';
import { CustomerShell } from '../../../components/customer-shell';
import { neonAuth } from '../../../lib/neon-auth';
import { uxSwitchOn } from '../../../lib/ux-switches';
import {
  customerProgrammePagesEnabled,
  programmeAddress,
} from '@corridra/auth/customer-programme-publication';
import { foundations } from '../../../lib/foundations';
import { ParticipantAccount } from './participant-account';
import { joinHelper, joinTitle, registrationsHelper } from '../frame-copy';
import { actingForView } from '../../../lib/ux/acting-for-server';
import { newRequestFor } from '../../../lib/ux/customer-navigation';
import { DelegationContext } from './context-line';
import { ProgrammeApplications, type ApplyTarget } from './programme-applications';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Delegation registrations | Corridra',
  robots: { index: false, follow: false },
};
function unavailable(
  message = realCustomerInput()
    ? 'Delegation participation is unavailable.'
    : 'Sample delegation participation is unavailable.',
) {
  return (
    <WorkspaceShell eyebrow="YOUR ACCOUNT" title="Delegation registrations" compact>
      <p role="status">{message}</p>
      <a className="text-link" href="/account">
        Return to your account
      </a>
    </WorkspaceShell>
  );
}
// The programme a person chose to apply to, read from its public page. Only what that page shows is passed on.
async function applyTarget(address: string): Promise<ApplyTarget | null> {
  const s = foundations();
  if (!s) return null;
  await s.ready;
  const page = await s.programmePageReader.read(address).catch(() => null);
  if (!page || page.state === 'unknown') return null;
  return {
    address: page.address,
    version: page.version,
    title: page.programme.title,
    organiser: page.programme.organiser,
    open: page.state === 'OPEN',
  };
}
/**
 * What Join or continue needs from Acting for: the business the header shows (the menu's own rule: the chosen one, the
 * only one, else All Businesses), null when the person has no business so there is no menu to change it in, and the
 * address New Request opens (the same one the header uses). It never throws: a read that fails draws no card.
 */
async function actingFor(): Promise<{ acting: string | null; startRequestHref: string }> {
  try {
    const { workspaces, chosen } = await actingForView();
    const shown = chosen ?? (workspaces.length === 1 ? workspaces[0] : null);
    return {
      acting: workspaces.length === 0 ? null : (shown?.name ?? 'All Businesses'),
      startRequestHref: shown ? `/account/request/${shown.id}` : newRequestFor(workspaces),
    };
  } catch {
    return { acting: null, startRequestHref: newRequestFor([]) };
  }
}
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!customerParticipantsEnabled()) return unavailable();
  const pagesOn = customerProgrammePagesEnabled();
  const asked = pagesOn ? (await searchParams).apply : undefined;
  const address =
    typeof asked === 'string' && programmeAddress.safeParse(asked).success ? asked : null;
  const issuer = readNeonAuthConfig()?.NEON_AUTH_BASE_URL,
    auth = neonAuth();
  if (!issuer || !auth) return unavailable();
  const session = await auth.getSession({ query: { disableCookieCache: true } }).catch(() => null);
  if (!session || session.error)
    return unavailable('Your account could not be checked. Return and try again.');
  if (!session.data?.user) redirect(`/signin?next=${encodeURIComponent('/account/delegations')}`);
  if (session.data.user.emailVerified !== true) redirect('/verify-email');
  // Customer account v18 (live by default): Join or continue, with three cards and the Continue list. Set to "false",
  // the page is the earlier Delegation registrations.
  const v18 = uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18');
  const applications = pagesOn ? (
    <ProgrammeApplications
      subject={session.data.user.id}
      issuer={issuer}
      target={address ? await applyTarget(address) : null}
      asked={typeof asked === 'string'}
      v18={v18}
    />
  ) : null;
  return (
    <CustomerShell
      tab={v18 ? 'delegations' : 'work'}
      eyebrow={v18 ? 'DELEGATIONS' : 'REQUESTS'}
      title={v18 ? joinTitle : 'Delegation registrations'}
      frame={
        v18
          ? { context: <DelegationContext here="Participate" />, helper: joinHelper }
          : { helper: registrationsHelper() }
      }
    >
      <div className="account-compact">
        {v18 ? null : applications}
        <ParticipantAccount
          contextEnabled={customerProgrammeContextEnabled()}
          missionSharesEnabled={customerMissionSharesEnabled()}
          coordinationEnabled={customerProgrammeCoordinationEnabled()}
          termsEnabled={customerProgrammeTermsEnabled()}
          projectionsEnabled={customerProgrammeProjectionsEnabled()}
          objectivePathEnabled={pagesOn && customerMissionSharesEnabled()}
          draftsEnabled={customerMissionDraftsEnabled()}
          homeEnabled={uxSwitchOn('CORRIDRA_DELEGATION_FIRST_RUN')}
          subject={session.data.user.id}
          issuer={issuer}
          framed
          v18={v18 ? { ...(await actingFor()), apply: applications } : undefined}
        />
        {v18 ? <p className="join18-note">{registrationsHelper()}</p> : null}
      </div>
    </CustomerShell>
  );
}
