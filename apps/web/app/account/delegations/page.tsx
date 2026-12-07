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
import { accountAccessPath, joinPath } from '../../../lib/account-return';
import { startRequestHref } from '../../../lib/ux/start-request-href';
import { DelegationContext } from './context-line';
import { v18TakingPartWords } from '../../../lib/ux/account-v18-words';
import { ProgrammeApplications, type ApplyTarget } from './programme-applications';
const joinWords = v18TakingPartWords.join;
const registrationId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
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
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!customerParticipantsEnabled()) return unavailable();
  const query = await searchParams;
  // Taking part list and programme page (live by default): this address keeps joining and applying; the Continue list now
  // lives on the Taking part list and each programme's own page, so every other old link is sent on.
  const takingPartV2 =
    uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18') && uxSwitchOn('CORRIDRA_UX_TAKING_PART_V2');
  if (takingPartV2) {
    const objective = query.objective;
    if (typeof objective === 'string' && registrationId.test(objective))
      redirect(`/account/delegation-hub/${objective}#objectives`);
    if (query.join === undefined && query.apply === undefined)
      redirect('/account/delegation-hub?tab=taking-part');
  }
  const pagesOn = customerProgrammePagesEnabled();
  const asked = pagesOn ? query.apply : undefined;
  const address =
    typeof asked === 'string' && programmeAddress.safeParse(asked).success ? asked : null;
  const issuer = readNeonAuthConfig()?.NEON_AUTH_BASE_URL,
    auth = neonAuth();
  if (!issuer || !auth) return unavailable();
  const session = await auth.getSession({ query: { disableCookieCache: true } }).catch(() => null);
  if (!session || session.error)
    return unavailable('Your account could not be checked. Return and try again.');
  // Sign-in and email verification bring the person back to the same address: only ?join=1 and a valid ?apply= address are kept.
  const back = address
    ? `/account/delegations?apply=${address}`
    : query.join !== undefined
      ? joinPath
      : '/account/delegations';
  if (!session.data?.user) redirect(`/signin?next=${encodeURIComponent(back)}`);
  if (session.data.user.emailVerified !== true)
    redirect(
      back === '/account/delegations' ? '/verify-email' : accountAccessPath('/verify-email', back),
    );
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
      title={v18 ? (takingPartV2 ? joinWords.title : joinTitle) : 'Delegation registrations'}
      frame={
        v18
          ? {
              context: <DelegationContext here={takingPartV2 ? 'Taking part' : 'Participate'} />,
              helper: takingPartV2 ? joinWords.lead : joinHelper,
            }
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
          v18={
            v18
              ? {
                  startRequestHref: await startRequestHref(),
                  apply: applications,
                  takingPart: takingPartV2,
                }
              : undefined
          }
        />
        {v18 ? <p className="join18-note">{registrationsHelper()}</p> : null}
      </div>
    </CustomerShell>
  );
}
