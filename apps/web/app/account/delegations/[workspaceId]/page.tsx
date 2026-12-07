import { customerProgrammePagesEnabled } from '@corridra/auth/customer-programme-publication';
import { customerProgrammeProjectionsEnabled } from '@corridra/auth/customer-programme-projections';
import { realCustomerInput } from '@corridra/domain/customer-input-mode';
import { customerProgrammeContextEnabled } from '@corridra/auth/customer-programme-context';
import { customerMissionSharesEnabled } from '@corridra/auth/customer-mission-shares';
import { redirect, notFound } from 'next/navigation';
import { z } from 'zod';
import { customerProgrammesEnabled } from '@corridra/auth/customer-programmes';
import { customerParticipantsEnabled } from '@corridra/auth/customer-participants';
import { customerProgrammeEconomicsEnabled } from '@corridra/auth/customer-programme-economics';
import { customerProgrammeCoordinationEnabled } from '@corridra/auth/customer-programme-coordination';
import { customerProgrammeTemplatesEnabled } from '@corridra/auth/customer-programme-templates';
import { customerProgrammeTermsEnabled } from '@corridra/auth/customer-programme-terms';
import { customerProgrammePricingEnabled } from '@corridra/auth/customer-programme-pricing';
import { customerServiceRequestsEnabled } from '@corridra/auth/customer-service-requests';
import { readNeonAuthConfig } from '@corridra/config';
import { WorkspaceShell } from '../../../../components/workspace-shell';
import { CustomerShell } from '../../../../components/customer-shell';
import { neonAuth } from '../../../../lib/neon-auth';
import { uxSwitchOn } from '../../../../lib/ux-switches';
import { CustomerProgrammes } from '../customer-programmes';
import { BackContext, DelegationContext } from '../context-line';
import { delegationHubPath } from '../../delegation-hub/delegation-tabs';
import { actingForView } from '../../../../lib/ux/acting-for-server';
import './organise-page-v18.css';
import { JourneyMismatchNote } from '../../../../components/ux/journey-mismatch-note';
import { ProgrammeRoomStyles } from '../programme-room-styles';
import { LibraryHashRedirect } from '../../delegation-hub/library/library-hash-redirect';
import { libraryHref, libraryViewForOldTab } from '../../delegation-hub/library/library-views';
import '../programme-frame.css';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = {
  title: realCustomerInput()
    ? 'Delegation planning | Corridra'
    : 'Sample delegation planning | Corridra',
  robots: { index: false, follow: false },
};
function unavailable(
  message = realCustomerInput()
    ? 'Delegation planning is unavailable.'
    : 'Sample delegation planning is unavailable.',
) {
  return (
    <WorkspaceShell
      eyebrow="YOUR ACCOUNT"
      title={realCustomerInput() ? 'Delegation planning' : 'Sample delegation planning'}
      compact
    >
      <p role="status">{message}</p>
      <a className="text-link" href="/account">
        Return to your account
      </a>
    </WorkspaceShell>
  );
}
/** The business this page is for, from the person's own list (the Acting for menu's read). Never throws. */
async function businessName(workspaceId: string): Promise<string | null> {
  try {
    return (
      (await actingForView()).workspaces.find((w) => w.id === workspaceId)?.name.trim() || null
    );
  } catch {
    return null;
  }
}
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>;
  searchParams?: Promise<{ tab?: string | string[]; section?: string | string[] }>;
}) {
  if (!customerProgrammesEnabled()) return unavailable();
  const id = z.uuid().safeParse((await params).workspaceId);
  if (!id.success) notFound();
  const issuer = readNeonAuthConfig()?.NEON_AUTH_BASE_URL;
  const auth = neonAuth();
  if (!issuer || !auth) return unavailable();
  const session = await auth.getSession({ query: { disableCookieCache: true } }).catch(() => null);
  if (!session || session.error)
    return unavailable('Your account could not be checked. Return to your account and try again.');
  if (!session.data?.user) redirect('/signin');
  if (session.data.user.emailVerified !== true) redirect('/verify-email');
  // Customer account v18 (live by default): an arrow context line "Delegations · Organise · For <business>", Delegations
  // current in the sidebar, and no frame h1, because the first run's step sentence (or the room) draws the heading.
  // Set to "false", the page is as it was.
  const v18 = uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18');
  // Library (live by default): templates, fee schedules, series and exports are on their own page, so the old tab addresses
  // land on the matching view. Set to "false", the tabs and their addresses are as they were.
  const library = v18 && uxSwitchOn('CORRIDRA_UX_LIBRARY') && customerProgrammeTemplatesEnabled();
  if (library) {
    const query = await searchParams;
    const word = (value: string | string[] | undefined) =>
      Array.isArray(value) ? value[0] : value;
    const view = libraryViewForOldTab(word(query?.tab), word(query?.section));
    if (view) redirect(libraryHref(view, id.data));
  }
  const organisingRoom = v18 && uxSwitchOn('CORRIDRA_UX_ROOM_V2');
  const business = v18 ? await businessName(id.data) : null;
  return (
    <CustomerShell
      tab={v18 ? 'delegations' : 'work'}
      eyebrow={v18 ? 'DELEGATIONS' : 'REQUESTS'}
      // UI/UX.v4.1: the menu is the way back, so the page frame carries no back link.
      title={
        // With the Organise room on, the programme's own title is the visible heading (approved work rooms).
        uxSwitchOn('CORRIDRA_UX_PROGRAMME') || v18 ? (
          <span className="sr-only">Plan delegations</span>
        ) : (
          'Plan delegations'
        )
      }
      quietTitle={v18 ? true : undefined}
      frame={
        v18
          ? {
              context: organisingRoom ? (
                // The way back lands on the Organising tab, where the person came from.
                <BackContext
                  href={`${delegationHubPath}?tab=organising`}
                  label="Delegations"
                  here={business ? `Organising · For ${business}` : 'Organising'}
                />
              ) : (
                <DelegationContext here={business ? `Organise · For ${business}` : 'Organise'} />
              ),
            }
          : undefined
      }
    >
      {library && <LibraryHashRedirect workspaceId={id.data} />}
      <JourneyMismatchNote family="ORGANISE" subject="programme" />
      {uxSwitchOn('CORRIDRA_UX_PROGRAMME') && <ProgrammeRoomStyles />}
      <CustomerProgrammes
        contextEnabled={customerProgrammeContextEnabled()}
        missionSharesEnabled={customerMissionSharesEnabled()}
        subject={session.data.user.id}
        issuer={issuer}
        workspaceId={id.data}
        participantsEnabled={customerParticipantsEnabled()}
        economicsEnabled={customerProgrammeEconomicsEnabled()}
        coordinationEnabled={customerProgrammeCoordinationEnabled()}
        templatesEnabled={customerProgrammeTemplatesEnabled()}
        termsEnabled={customerProgrammeTermsEnabled()}
        projectionsEnabled={customerProgrammeProjectionsEnabled()}
        pricingEnabled={customerProgrammePricingEnabled()}
        pagesEnabled={customerProgrammePagesEnabled()}
        serviceRequestsEnabled={customerServiceRequestsEnabled()}
        roomEnabled={uxSwitchOn('CORRIDRA_UX_PROGRAMME')}
        firstRunEnabled={uxSwitchOn('CORRIDRA_DELEGATION_FIRST_RUN')}
        boardEnabled={uxSwitchOn('CORRIDRA_DELEGATION_BOARD')}
        buyingTripEnabled={uxSwitchOn('CORRIDRA_DELEGATION_BUYING_TRIP')}
        framed
        v18={v18}
        roomV2={v18 && uxSwitchOn('CORRIDRA_UX_ROOM_V2')}
        libraryEnabled={library}
      />
    </CustomerShell>
  );
}
