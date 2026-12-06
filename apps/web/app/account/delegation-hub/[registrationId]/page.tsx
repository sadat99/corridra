import '../../page-budget.css';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { customerMissionDraftsEnabled } from '@corridra/auth/customer-mission-drafts';
import { customerMissionSharesEnabled } from '@corridra/auth/customer-mission-shares';
import { customerParticipantsEnabled } from '@corridra/auth/customer-participants';
import { customerProgrammeContextEnabled } from '@corridra/auth/customer-programme-context';
import { customerProgrammeCoordinationEnabled } from '@corridra/auth/customer-programme-coordination';
import { customerProgrammeProjectionsEnabled } from '@corridra/auth/customer-programme-projections';
import { customerProgrammePagesEnabled } from '@corridra/auth/customer-programme-publication';
import { customerProgrammeTermsEnabled } from '@corridra/auth/customer-programme-terms';
import { readNeonAuthConfig } from '@corridra/config';
import { CustomerShell } from '../../../../components/customer-shell';
import { neonAuth } from '../../../../lib/neon-auth';
import { uxSwitchOn } from '../../../../lib/ux-switches';
import { v18TakingPartWords as words } from '../../../../lib/ux/account-v18-words';
import { DelegationContext } from '../../delegations/context-line';
import { delegationHubPath } from '../delegation-tabs';
import '../delegation-hub.css';
import { ProgrammeJourney } from './programme-journey';
import { readRegistration } from './read-registration';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = {
  title: 'Taking part | Corridra',
  robots: { index: false, follow: false },
};

const registrationId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const listPath = `${delegationHubPath}?tab=taking-part`;

/**
 * One programme the person takes part in (owner prototype, 6 Dec 2026). The person is signed in and has a verified email,
 * as on the registrations page; the registration is read through the participant read their account already makes, so a
 * registration that is not theirs, or that they left, is "not on your account" and no other person's details are drawn.
 */
export default async function Page({ params }: { params: Promise<{ registrationId: string }> }) {
  if (!uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18') || !uxSwitchOn('CORRIDRA_UX_TAKING_PART_V2'))
    notFound();
  const { registrationId: id } = await params;
  if (!registrationId.test(id) || !customerParticipantsEnabled()) notFound();
  const issuer = readNeonAuthConfig()?.NEON_AUTH_BASE_URL;
  const auth = neonAuth();
  if (!issuer || !auth) notFound();
  const here = `${delegationHubPath}/${id}`;
  const session = await auth.getSession({ query: { disableCookieCache: true } }).catch(() => null);
  const frame = { context: <DelegationContext here={words.programme.contextHere} /> };
  const shell = (title: string, children: React.ReactNode) => (
    <CustomerShell tab="delegations" eyebrow="DELEGATIONS" title={title} frame={frame}>
      {children}
    </CustomerShell>
  );
  if (!session || session.error)
    return shell(
      words.programme.back,
      <div className="deleg18-state">
        <p role="alert" lang="en">
          {words.programme.loadError}
        </p>
        <Link prefetch={false} className="text-link" href={here} lang="en">
          Try Again
        </Link>
      </div>,
    );
  if (!session.data?.user) redirect(`/signin?next=${encodeURIComponent(here)}`);
  if (session.data.user.emailVerified !== true) redirect('/verify-email');
  const subject = session.data.user.id;
  const read = await readRegistration(id, subject, issuer);
  if (read.kind !== 'found')
    return shell(
      words.programme.back,
      <div className="deleg18-state">
        <p role={read.kind === 'failed' ? 'alert' : 'status'} lang="en">
          {read.kind === 'failed' ? words.programme.loadError : words.programme.notFound}
        </p>
        <Link
          prefetch={false}
          className={read.kind === 'failed' ? 'text-link' : 'button deleg18-btn'}
          href={read.kind === 'failed' ? here : listPath}
          lang="en"
        >
          {read.kind === 'failed' ? 'Try Again' : words.programme.backToList}
        </Link>
      </div>,
    );
  const pagesOn = customerProgrammePagesEnabled();
  const sharesOn = customerMissionSharesEnabled();
  return shell(
    read.registration.name,
    <ProgrammeJourney
      registration={read.registration}
      subject={subject}
      issuer={issuer}
      flags={{
        termsEnabled: customerProgrammeTermsEnabled(),
        contextEnabled: customerProgrammeContextEnabled(),
        missionSharesEnabled: sharesOn,
        coordinationEnabled: customerProgrammeCoordinationEnabled(),
        projectionsEnabled: customerProgrammeProjectionsEnabled(),
        objectivePathEnabled: pagesOn && sharesOn,
        draftsEnabled: customerMissionDraftsEnabled(),
      }}
    />,
  );
}
