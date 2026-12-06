import { AssignedMissions } from './assigned-missions';
import { customerDeliveryEnabled } from '@corridra/auth/customer-assigned-missions';
import { WorkspaceShell } from '../../components/workspace-shell';
import { CustomerShell } from '../../components/customer-shell';
import { MyWorkTabs } from '../../components/ux/my-work-tabs';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { neonAuth } from '../../lib/neon-auth';
import { AccountSignout } from './signout';
import { ThisDevice } from './this-device';
import { CustomerMissions } from './customer-missions';
import { SavedMissions } from './saved-missions';
import { MemberReports } from './member-reports';
import { memberAccessOn } from '../../lib/member-access';
import { customerSavedMissionsEnabled } from '@corridra/auth/customer-saved-missions';
import { customerCompaniesEnabled } from '@corridra/auth/customer-companies';
import { OperatorInvitationHint } from '../../components/operator-invitation-hint';
import { customerWorkspacesEnabled } from '@corridra/auth/customer-workspaces';
import { CustomerWorkspaces } from './customer-workspaces';
import { customerOrganisationProfilesEnabled } from '@corridra/auth/customer-organisation-profiles';
import { customerMissionDraftsEnabled } from '@corridra/auth/customer-mission-drafts';
import { customerMemberRolesEnabled } from '@corridra/auth/customer-member-roles';
import { customerOrganisationLinksEnabled } from '@corridra/auth/customer-organisation-links';
import { customerServiceRequestsEnabled } from '@corridra/auth/customer-service-requests';
import { customerBillingEnabled } from '@corridra/auth/customer-billing';
import { customerProgrammesEnabled } from '@corridra/auth/customer-programmes';
import { customerProgrammeTemplatesEnabled } from '@corridra/auth/customer-programme-templates';
import { customerParticipantsEnabled } from '@corridra/auth/customer-participants';
import { readNeonAuthConfig } from '@corridra/config';
import { customerRequestDetailsEnabled } from '@corridra/auth/customer-request-details';
import { customerRequestsEnabled } from '@corridra/auth/customer-requests';
import { missionStatus } from '@corridra/domain/missions';
import { CustomerRequests } from './customer-requests';
import { foundations } from '../../lib/foundations';
import { companyProfilesTitle } from '../../lib/workspace-choice';
import { AccountHashRedirect } from './hash-redirect';
import { DeliveredReports } from './delivered-reports';
import { uxSwitchOn } from '../../lib/ux-switches';
import { customerIssuerFromEnv, realUseEnabled } from '@corridra/auth/customer-production';
import { PendingRequestNotice } from '../../components/pending-request-notice';
import { customerProgrammePagesEnabled } from '@corridra/auth/customer-programme-publication';
import { ProgrammeApplyNotice } from '../../components/programme-apply-notice';
import { Suspense } from 'react';
import { WorkList } from './work-list';
import { HomeNextStep } from './home-next-step';
import { HomeWork } from './home-work';
import { RequestsTabs } from './requests-tabs';
import { ReportsTabs } from './reports-tabs';
import { AccountSettings } from './account-settings';
import { PersonalProfile } from './personal-profile';
import { accountSecurityCapabilities } from '../../lib/account-security-capabilities';
import { profilePictureCapability } from '../../lib/profile-picture-capability';
import { AccountClosure, AccountClosureComingSoon } from './account-closure';
import { ContrastRow, LessMovementRow, TextSizeRow } from '../../components/ux/comfort-controls';
import { customerAccountLifecycleEnabled } from '@corridra/auth/customer-account-lifecycle';
import { customerNotificationsEnabled } from '@corridra/auth/customer-notifications';
import { InvitationProvider, OpenInvitationButton } from './invitation-dialog';
import { parseWorkFilter, parseWorkStatusFilter } from '../../lib/work-items/view';
import { homeHelper, myWorkHelpers, myWorkTitle, requestsHelper } from './frame-copy';
import { MoreCards } from './more-cards-v18';
import { moreGroups } from '../../lib/ux/more-cards';
import { v18MoreWords } from '../../lib/ux/account-v18-words';
import { notificationSettingsAvailable } from '../../lib/ux/notification-settings';
import { supportWhatsappHref } from '../../lib/ux/support-whatsapp';
import { activeJourneyMode } from '../../lib/ux/journey-mode-server';
import { journeyModeOfWork, journeyModeWords } from '../../lib/ux/journey-mode';
import { ShowEverything } from '../../components/ux/journey-note';
import { JourneyScoped } from '../../components/ux/journey-scoped';
import { actingForView } from '../../lib/ux/acting-for-server';
import { BusinessNote } from '../../components/ux/acting-for-menu';
import { loadWorkItems } from '../../lib/work-items/load';
import {
  DeliveredReportsV18,
  deliveredCount,
  readDelivered,
  requestContexts,
  shownDelivered,
  type DeliveredRead,
  type RequestContext,
} from './delivered-reports-v18';
import './my-work-v18.css';
import { readJourneyReportScope } from '../../lib/work-items/journey-scope-server';
import './calm-lists.css';
import '../../components/ux/row-list.css';
export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Your account | Corridra',
  robots: { index: false, follow: false },
};
const views = ['home', 'work', 'results', 'more'] as const;
/** The Reports view, named once for the journey scope below. */
const reportsView = views[2];
/** The More view, named once for the v18 title and cards. */
const moreView = views[3];
type View = (typeof views)[number];
const headings: Record<View, { eyebrow: string; title: string }> = {
  home: { eyebrow: 'HOME', title: 'What would you like to do?' },
  work: { eyebrow: 'REQUESTS', title: 'Your requests and workspaces.' },
  results: { eyebrow: 'REPORTS', title: 'Reports and missions shared with you.' },
  more: { eyebrow: 'ACCOUNT', title: 'Your account and settings.' },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    view?: string | string[];
    work?: string | string[];
    status?: string | string[];
    business?: string | string[];
  }>;
}) {
  const query = await searchParams;
  const requested = query.view;
  const view: View = views.find((item) => item === requested) ?? 'home';
  const auth = neonAuth();
  if (!auth) redirect('/signin');
  const { data, error } = await auth.getSession({ query: { disableCookieCache: true } });
  if (error)
    return (
      <WorkspaceShell
        eyebrow="YOUR ACCOUNT"
        title="Account access is temporarily unavailable."
        compact
      >
        <p>Please try again in a moment.</p>
        <a className="text-link" href="/account">
          Retry account access
        </a>
        <Link prefetch={false} className="text-link" href="/signin">
          Return to sign-in
        </Link>
      </WorkspaceShell>
    );
  if (!data?.user) redirect('/signin');
  if (!data.user.emailVerified)
    return (
      <WorkspaceShell eyebrow="YOUR ACCOUNT" title="Verify your email." compact>
        <p>Verify the email address on your account to continue.</p>
        <PendingRequestNotice where="verify" enabled={realUseEnabled()} />
        <Link prefetch={false} className="primary-link" href="/verify-email">
          Verify Email
        </Link>
        <AccountSignout />
      </WorkspaceShell>
    );
  // UX update: the bare address is the front door, Your Move, once both switches are on. Any `?view=` address
  // and the older hashes keep working, so no saved link breaks.
  if (requested === undefined && uxSwitchOn('CORRIDRA_UX_NAV') && uxSwitchOn('CORRIDRA_UX_MOVE'))
    redirect('/account/move');
  const workspaceIssuer = customerWorkspacesEnabled()
    ? readNeonAuthConfig()?.NEON_AUTH_BASE_URL
    : undefined;
  const accountIssuer = readNeonAuthConfig()?.NEON_AUTH_BASE_URL;
  const requestIssuer = customerRequestsEnabled()
    ? readNeonAuthConfig()?.NEON_AUTH_BASE_URL
    : undefined;
  const savedMissionIssuer = customerSavedMissionsEnabled()
    ? readNeonAuthConfig()?.NEON_AUTH_BASE_URL
    : undefined;
  let requestCreationEnabled = false;
  if (requestIssuer && workspaceIssuer) {
    const services = foundations();
    if (services)
      try {
        await services.ready;
        await services.customerRequests.list({ pageSize: 1 }, data.user.id, requestIssuer);
        requestCreationEnabled = true;
      } catch {
        /* The independent request section provides the bounded unavailable/denied state. */
      }
  }
  // ADR-087 U5: the Members' Reports tab only for someone who owns or manages a workspace with at least one other current
  // member. The probe reads no member item and records nothing; any failure means no tab.
  let memberReportsVisible = false;
  if (savedMissionIssuer && memberAccessOn()) {
    const services = foundations();
    if (services)
      try {
        await services.ready;
        memberReportsVisible =
          (
            await services.customerMemberAccess.workspaces(data.user.id, savedMissionIssuer)
          )?.workspaces.some((workspace) => workspace.others > 0) ?? false;
      } catch {
        /* No tab: the person owns or manages nothing reachable, or the module is not installed. */
      }
  }
  // Customer account v18: Home shows the work of the business Acting for (the address word, then the cookie). Off, or
  // with no business chosen, every row is shown as before.
  const v18 = uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18');
  const homeBusiness =
    view === 'home' && uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')
      ? ((await actingForView(query.business)).chosen ?? null)
      : null;
  // My Work (Requests and Results) shows the business Acting for the same way (the address word, then the cookie).
  const workBusiness =
    (view === 'work' || view === reportsView) && v18
      ? ((await actingForView(query.business)).chosen ?? null)
      : null;
  // Customer account v18: one title for the three My Work tabs, each with its own helper line.
  const heading =
    v18 && (view === 'work' || view === reportsView)
      ? { ...headings[view], title: myWorkTitle }
      : v18 && view === moreView
        ? { ...headings.more, title: v18MoreWords.title }
        : headings[view];
  // Journey modes (null while that switch is off): on Requests the address's own filter wins, then the journey
  // chosen in the sidebar, so a plain click on Requests opens the chosen journey.
  const mode = await activeJourneyMode(view === 'work' ? journeyModeOfWork(query.work) : null);
  const scoped = mode && mode !== 'all' ? mode : null;
  const workFilter = scoped && query.work === undefined ? scoped : parseWorkFilter(query.work);
  // Reports in a journey: the requests the shared work list places in another journey. Their delivered reports are
  // left out; a list with no request id (saved, shared, members') stays whole and says it is not sorted.
  const reportScope =
    scoped && view === reportsView ? await readJourneyReportScope(scoped) : undefined;
  const journeyName = scoped ? journeyModeWords[scoped] : undefined;
  // Customer account v18, Results: the delivered reports are read once here, so the Delivered segment can say how many
  // there are and each row can name its request and business from the work list. Never a count nobody read.
  let resultsV18: {
    read: DeliveredRead;
    contexts: Map<string, RequestContext>;
    names: Map<string, string>;
    count: string | undefined;
  } | null = null;
  if (v18 && view === reportsView && requestIssuer) {
    const read = await readDelivered(data.user.id, requestIssuer);
    const list = accountIssuer
      ? await loadWorkItems(data.user.id, accountIssuer, {
          rooms: uxSwitchOn('CORRIDRA_UX_ROAD'),
        }).catch(() => null)
      : null;
    const contexts = list ? requestContexts(list) : new Map<string, RequestContext>();
    const shown =
      read.state === 'ok'
        ? shownDelivered(read.reports, contexts, reportScope, workBusiness).shown.length
        : 0;
    resultsV18 = {
      read,
      contexts,
      names: new Map((list?.workspaces ?? []).map((workspace) => [workspace.id, workspace.name])),
      // The assigned deliveries are read by their own list in the same tab, so no single count is true for it.
      count:
        savedMissionIssuer && customerDeliveryEnabled() ? undefined : deliveredCount(read, shown),
    };
  }
  // Customer account v18, More: the cards, from what is on. Read only for that view.
  const moreGroupRows =
    v18 && view === moreView
      ? moreGroups({
          businesses: customerWorkspacesEnabled(),
          billing: customerBillingEnabled(),
          programmes: customerProgrammesEnabled(),
          library: uxSwitchOn('CORRIDRA_UX_LIBRARY') && customerProgrammeTemplatesEnabled(),
          notifications: notificationSettingsAvailable(),
          allTools: uxSwitchOn('CORRIDRA_UX_NAV'),
        })
      : [];
  return (
    <CustomerShell
      tab={view}
      eyebrow={heading.eyebrow}
      title={heading.title}
      journeyMode={mode}
      frame={
        v18 && (view === 'work' || view === reportsView)
          ? { helper: myWorkHelpers[view === 'work' ? 'requests' : 'results'] }
          : v18 && view === moreView
            ? undefined
            : view === 'home'
              ? { helper: homeHelper }
              : view === 'work'
                ? { helper: requestsHelper }
                : undefined
      }
    >
      <AccountHashRedirect view={view} v18={v18} />
      {view === 'home' && (
        <>
          <PendingRequestNotice where="account" enabled={realUseEnabled()} />
          {customerProgrammePagesEnabled() && <ProgrammeApplyNotice />}
          <HomeNextStep
            title="New request"
            text={
              requestCreationEnabled
                ? 'Choose a workspace, then say what you want to achieve.'
                : 'Tell us your goal. It takes a few minutes.'
            }
            href={requestCreationEnabled ? '/account?view=work#customer-workspaces' : '/plan'}
          />
          {workspaceIssuer && (
            <Suspense fallback={<p role="status">Loading your work…</p>}>
              <HomeWork
                subject={data.user.id}
                issuer={workspaceIssuer}
                rooms={uxSwitchOn('CORRIDRA_UX_ROAD')}
                business={homeBusiness}
              />
            </Suspense>
          )}
          <section className="guide-area ux-account-groups home-open" aria-labelledby="open-title">
            <h2 id="open-title">Have something to open?</h2>
            <ul className="ux-quick-links">
              {workspaceIssuer && (
                <li>
                  <Link prefetch={false} href="/account?view=work">
                    <strong>Join a workspace</strong>
                    <span>Use an invitation from a workspace owner.</span>
                  </Link>
                </li>
              )}
              <li>
                <Link prefetch={false} href="/account?view=results&tab=shared">
                  <strong>Open a shared mission</strong>
                  <span>Paste the private link you were sent.</span>
                </Link>
              </li>
              <li>
                <Link prefetch={false} href="/plan#receipt-check">
                  <strong>Check a request receipt</strong>
                  <span>See progress and replies on a request you sent.</span>
                </Link>
              </li>
              {customerCompaniesEnabled() && (
                <li>
                  <Link prefetch={false} href="/account/companies">
                    <strong>Browse approved companies</strong>
                    <span>Companies we have cleared to work with.</span>
                  </Link>
                </li>
              )}
            </ul>
          </section>
        </>
      )}
      {view === 'work' && (
        <div id="my-work" tabIndex={-1} className="ux-account-groups">
          {uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18') && (
            <MyWorkTabs current="requests" meetings={uxSwitchOn('CORRIDRA_UX_SHELLS_V2')} />
          )}
          {v18 ? (
            <>
              {workspaceIssuer && (
                <Suspense fallback={<p role="status">Loading your work…</p>}>
                  <JourneyScoped mode={scoped}>
                    <WorkList
                      subject={data.user.id}
                      issuer={workspaceIssuer}
                      filter={workFilter}
                      rooms={uxSwitchOn('CORRIDRA_UX_ROAD')}
                      showAll={scoped ? <ShowEverything /> : undefined}
                      v18={{
                        business: workBusiness,
                        workspacesHref: '/account/businesses#customer-workspaces',
                        status: parseWorkStatusFilter(query.status),
                      }}
                    />
                  </JourneyScoped>
                </Suspense>
              )}
              {/* The workspaces are on My Businesses. The saved requests keep their own place, and their old address. */}
              {requestIssuer && (
                <div id="customer-requests" tabIndex={-1}>
                  <CustomerRequests
                    detailsEnabled={customerRequestDetailsEnabled()}
                    subject={data.user.id}
                    issuer={requestIssuer}
                    statuses={missionStatus.options}
                    canSubmit={requestCreationEnabled}
                    business={
                      workBusiness
                        ? { id: workBusiness.id, note: <BusinessNote name={workBusiness.name} /> }
                        : null
                    }
                  />
                </div>
              )}
              {workspaceIssuer && customerParticipantsEnabled() && (
                <p>
                  <Link
                    prefetch={false}
                    className="text-link ux-action"
                    href="/account/delegations"
                  >
                    Delegation registrations
                  </Link>
                </p>
              )}
            </>
          ) : (
            <RequestsTabs
              requests={
                workspaceIssuer && (
                  <Suspense fallback={<p role="status">Loading your work…</p>}>
                    <JourneyScoped mode={scoped}>
                      <WorkList
                        subject={data.user.id}
                        issuer={workspaceIssuer}
                        filter={workFilter}
                        rooms={uxSwitchOn('CORRIDRA_UX_ROAD')}
                        framed
                        showAll={scoped ? <ShowEverything /> : undefined}
                      />
                    </JourneyScoped>
                  </Suspense>
                )
              }
              workspaces={
                <>
                  {workspaceIssuer && (
                    <div id="customer-workspaces" tabIndex={-1}>
                      <CustomerWorkspaces
                        key={`${workspaceIssuer}:${data.user.id}`}
                        subject={data.user.id}
                        issuer={workspaceIssuer}
                        requestsEnabled={requestCreationEnabled}
                        programmesEnabled={customerProgrammesEnabled()}
                        profilesEnabled={customerOrganisationProfilesEnabled()}
                        draftsEnabled={customerMissionDraftsEnabled()}
                        memberRolesEnabled={customerMemberRolesEnabled()}
                        linksEnabled={customerOrganisationLinksEnabled()}
                        serviceRequestsEnabled={customerServiceRequestsEnabled()}
                        billingEnabled={customerBillingEnabled()}
                        framed
                      />
                    </div>
                  )}
                  {workspaceIssuer && customerParticipantsEnabled() && (
                    <p>
                      <Link
                        prefetch={false}
                        className="text-link ux-action"
                        href="/account/delegations"
                      >
                        Delegation registrations
                      </Link>
                    </p>
                  )}
                </>
              }
              saved={
                requestIssuer && (
                  <div id="customer-requests" tabIndex={-1}>
                    <CustomerRequests
                      detailsEnabled={customerRequestDetailsEnabled()}
                      subject={data.user.id}
                      issuer={requestIssuer}
                      statuses={missionStatus.options}
                      canSubmit={requestCreationEnabled}
                    />
                  </div>
                )
              }
            />
          )}
        </div>
      )}
      {view === 'results' && (
        <div id="results" tabIndex={-1} className="ux-account-groups">
          {uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18') && (
            <MyWorkTabs current="results" meetings={uxSwitchOn('CORRIDRA_UX_SHELLS_V2')} />
          )}
          <div id="customer-missions" tabIndex={-1}>
            <InvitationProvider>
              <OpenInvitationButton />
              <ReportsTabs
                journey={!!scoped}
                v18={
                  v18 ? { deliveredCount: resultsV18?.count, business: !!workBusiness } : undefined
                }
                delivered={
                  (requestIssuer || (savedMissionIssuer && customerDeliveryEnabled())) && (
                    <JourneyScoped mode={scoped}>
                      {requestIssuer && (
                        <>
                          {resultsV18 ? (
                            <DeliveredReportsV18
                              read={resultsV18.read}
                              contexts={resultsV18.contexts}
                              names={resultsV18.names}
                              scope={reportScope}
                              journey={journeyName}
                              business={workBusiness}
                              showEmpty={!(savedMissionIssuer && customerDeliveryEnabled())}
                            />
                          ) : (
                            <DeliveredReports
                              subject={data.user.id}
                              issuer={requestIssuer}
                              showEmpty={!(savedMissionIssuer && customerDeliveryEnabled())}
                              scope={reportScope}
                              journey={journeyName}
                            />
                          )}
                        </>
                      )}
                      {workBusiness && savedMissionIssuer && customerDeliveryEnabled() && (
                        <p className="work18-quiet" lang="en">
                          Missions delivered to you are not sorted by business.
                        </p>
                      )}
                      {savedMissionIssuer && customerDeliveryEnabled() && (
                        <AssignedMissions
                          subject={data.user.id}
                          issuer={savedMissionIssuer}
                          scope={reportScope}
                          journey={journeyName}
                        />
                      )}
                    </JourneyScoped>
                  )
                }
                saved={
                  savedMissionIssuer && (
                    <div id="saved-commercial-missions">
                      <SavedMissions subject={data.user.id} issuer={savedMissionIssuer} />
                      {customerCompaniesEnabled() && (
                        <p>
                          <Link
                            prefetch={false}
                            className="text-link ux-action"
                            href="/account/companies"
                          >
                            Browse Approved Companies
                          </Link>
                        </p>
                      )}
                    </div>
                  )
                }
                shared={
                  <>
                    <CustomerMissions
                      key={data.user.id}
                      beforeSend={uxSwitchOn('CORRIDRA_UX_BEFORE_SEND')}
                    />
                    {customerCompaniesEnabled() && (
                      <p>
                        <Link
                          prefetch={false}
                          className="text-link ux-action"
                          href="/account/companies"
                        >
                          Browse Approved Companies
                        </Link>
                      </p>
                    )}
                  </>
                }
                members={
                  savedMissionIssuer &&
                  memberReportsVisible && (
                    <MemberReports subject={data.user.id} issuer={savedMissionIssuer} />
                  )
                }
              />
              {v18 && (
                <p className="work18-quiet" lang="en">
                  A report does not confirm a meeting, an order or a payment.
                </p>
              )}
              {workBusiness ? <BusinessNote name={workBusiness.name} /> : null}
            </InvitationProvider>
          </div>
        </div>
      )}
      {view === 'more' && (
        <div id="more" tabIndex={-1} className="ux-account-groups ux-account-settings">
          {uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18') && (
            // One grid item, drawn as a block (more-v18.css). Owner, 5 Dec 2026: five groups and Sign Out, with the
            // profile, this device and closing the account inside their groups, so no second block of tabs follows.
            <div className="more18-wrap">
              <MoreCards
                groups={moreGroupRows}
                whatsappHref={supportWhatsappHref() ?? undefined}
                youBlock={
                  <>
                    <PersonalProfile
                      subject={data.user.id}
                      issuer={customerIssuerFromEnv()}
                      name={
                        typeof data.user.name === 'string' ? data.user.name.trim() || null : null
                      }
                      email={data.user.email}
                      nameEditable={accountSecurityCapabilities.updateName}
                      detailsEnabled={customerWorkspacesEnabled()}
                      pictureEnabled={profilePictureCapability.profilePicture}
                      foldDetails
                    />
                    <OperatorInvitationHint
                      key={data.user.id}
                      headingLevel={3}
                      className="ux-account-card ux-account-row"
                    />
                    {!uxSwitchOn('CORRIDRA_UX_NAV') && <WaysIn />}
                  </>
                }
                privacyBlock={
                  <details className="more18-details">
                    <summary>{v18MoreWords.deviceDisclosure}</summary>
                    <ThisDevice />
                    {customerAccountLifecycleEnabled() && accountIssuer ? (
                      <AccountClosure subject={data.user.id} issuer={accountIssuer} />
                    ) : (
                      <AccountClosureComingSoon />
                    )}
                    <p>
                      Data export is not available yet. To ask for a copy of your data, use the
                      contact on the{' '}
                      <Link prefetch={false} className="text-link" href="/privacy#rights">
                        privacy page
                      </Link>
                      .
                    </p>
                  </details>
                }
              />
            </div>
          )}
          {!uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18') && (
            <>
              <AccountSettings
                profile={
                  <section
                    className="ux-account-profile ux-account-card"
                    aria-label="Your verified profile"
                  >
                    <h2>Profile and Identity</h2>
                    <PersonalProfile
                      subject={data.user.id}
                      issuer={customerIssuerFromEnv()}
                      name={
                        typeof data.user.name === 'string' ? data.user.name.trim() || null : null
                      }
                      email={data.user.email}
                      nameEditable={accountSecurityCapabilities.updateName}
                      detailsEnabled={customerWorkspacesEnabled()}
                      pictureEnabled={profilePictureCapability.profilePicture}
                    />
                  </section>
                }
                security={
                  <section aria-label="Sign-in and security" className="ux-account-panel">
                    <h2>Sign-in and Security</h2>
                    {/* Customer account v18: the Sign Out card above is the one Sign Out of this page, so none is drawn twice. */}
                    {!uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18') && (
                      <div className="ux-account-actions">
                        <AccountSignout />
                      </div>
                    )}
                    <p>
                      <Link
                        prefetch={false}
                        className="text-link ux-action"
                        href="/forgot-password"
                      >
                        Reset Your Password
                      </Link>
                    </p>
                    <p>We email you a link to choose a new password.</p>
                    <OperatorInvitationHint
                      key={data.user.id}
                      headingLevel={3}
                      className="ux-account-card ux-account-row"
                    />
                    {!uxSwitchOn('CORRIDRA_UX_NAV') && <WaysIn />}
                  </section>
                }
                privacy={
                  <section aria-label="Privacy and data" className="ux-account-panel">
                    <h2>Privacy and Data</h2>
                    <p>Read how we use and keep your data.</p>
                    <p>
                      <Link prefetch={false} className="text-link ux-action" href="/privacy">
                        Read the Privacy Notice
                      </Link>
                    </p>
                    <p>
                      Data export is not available yet. To ask for a copy of your data, use the
                      contact on the{' '}
                      <Link prefetch={false} className="text-link" href="/privacy#rights">
                        privacy page
                      </Link>
                      .
                    </p>
                    {customerAccountLifecycleEnabled() && accountIssuer ? (
                      <AccountClosure subject={data.user.id} issuer={accountIssuer} />
                    ) : (
                      <AccountClosureComingSoon />
                    )}
                  </section>
                }
                preferences={
                  uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18') ? undefined : (
                    <section
                      aria-label="Preferences and notifications"
                      className="ux-account-panel"
                    >
                      <h2>Preferences and Notifications</h2>
                      {customerNotificationsEnabled() && (
                        <>
                          <ul className="ux-link-list">
                            <li>
                              <Link prefetch={false} href="/account/notifications">
                                <strong>Choose what we email you</strong>
                                <span>Turn each kind of email on or off.</span>
                              </Link>
                            </li>
                          </ul>
                          <p>Emails sent one at a time have a link to mute that request.</p>
                        </>
                      )}
                      <h3>Reading comfort</h3>
                      <TextSizeRow label="Text Size" variant="page" />
                      <ContrastRow label="Stronger Colours" variant="page" />
                      <LessMovementRow label="Less Movement" variant="page" />
                      <p>These choices are kept on this device only.</p>
                      <ThisDevice />
                    </section>
                  )
                }
                workspaces={
                  uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18') ? undefined : (
                    <section aria-label="Workspaces and billing" className="ux-account-panel">
                      <h2>Workspaces and Billing</h2>
                      <ManageYourWork />
                      {customerBillingEnabled() && (
                        <ul className="ux-link-list">
                          <li>
                            <Link prefetch={false} href="/account/billing">
                              <strong>Plan and billing</strong>
                              <span>Your current plan and the plans on offer.</span>
                            </Link>
                          </li>
                        </ul>
                      )}
                    </section>
                  )
                }
              />
              {/* All Tools is in the left bar from 1024 px when it carries the link; this row is the way in below that. */}
              {uxSwitchOn('CORRIDRA_UX_NAV') ? (
                <div className="ux-account-actions ux-account-alltools">
                  <Link prefetch={false} className="text-link ux-action" href="/account/all-tools">
                    All Tools
                  </Link>
                </div>
              ) : null}
            </>
          )}
        </div>
      )}
    </CustomerShell>
  );
}

/** The Manage your work list in the Workspaces group: every link keeps its own switch. */
function ManageYourWork() {
  return (
    <section aria-label="Manage your work">
      <h3>Manage your work</h3>
      <ul className="ux-link-list">
        <li>
          <Link prefetch={false} href="/account?view=work&tab=workspaces">
            <strong>Workspaces and team</strong>
            <span>Your workspaces, who is on each team and your role.</span>
          </Link>
        </li>
        {customerOrganisationProfilesEnabled() && (
          <li>
            <Link prefetch={false} href="/account/profile">
              <strong>{companyProfilesTitle(customerOrganisationLinksEnabled())}</strong>
              <span>Your company details and supporting statements.</span>
            </Link>
          </li>
        )}
        {customerProgrammesEnabled() && (
          <li>
            <Link prefetch={false} href="/account/delegations/organise">
              <strong>Programmes</strong>
              <span>Programme terms, places, pricing and coordination.</span>
            </Link>
          </li>
        )}
        {customerServiceRequestsEnabled() && (
          <li>
            <Link prefetch={false} href="/account/service-requests">
              <strong>Service requests</strong>
              <span>Help requests, questions and quotes.</span>
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
}

/** The entry points All tools holds, kept on Account while the new navigation (and All tools) is off. */
function WaysIn() {
  return (
    <section aria-label="Other ways in" className="ux-ways-in ux-account-group">
      <h3>Other ways in</h3>
      <ul className="ux-link-list">
        <li>
          <Link prefetch={false} href="/plan">
            <strong>Plan a mission</strong>
            <span>Tell us your goal. It takes a few minutes.</span>
          </Link>
        </li>
        <li>
          <Link prefetch={false} href="/plan#receipt-check">
            <strong>Check a request receipt</strong>
            <span>Use the receipt we gave you to check progress and replies.</span>
          </Link>
        </li>
        <li>
          <Link prefetch={false} href="/operator/setup">
            <strong>Accept a team invitation</strong>
            <span>For invited Corridra team members.</span>
          </Link>
        </li>
        <li>
          <Link prefetch={false} href="/workspace">
            <strong>Start page</strong>
            <span>All the ways to use Corridra.</span>
          </Link>
        </li>
        <li>
          <Link prefetch={false} href="/contributor">
            <strong>Local helper tasks</strong>
            <span>For local helpers with assigned tasks.</span>
          </Link>
        </li>
      </ul>
    </section>
  );
}
