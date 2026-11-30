import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { customerRequestsEnabled } from '@corridra/auth/customer-requests';
import { customerWorkspacesEnabled } from '@corridra/auth/customer-workspaces';
import { readNeonAuthConfig } from '@corridra/config';
import { WorkspaceShell } from '../../../components/workspace-shell';
import { CustomerShell } from '../../../components/customer-shell';
import { meetingCard, requestTitleFallback } from '../../../lib/meetings/cards';
import { groupMeetings, serverNowMs } from '../../../lib/meetings/group';
import { loadMeetings, meetingReportCap } from '../../../lib/meetings/load';
import { meetingsPartial, requestsMayBeMissing } from '../../../lib/meetings/notice';
import { neonAuth } from '../../../lib/neon-auth';
import { uxSwitchOn } from '../../../lib/ux-switches';
import { loadWorkItems } from '../../../lib/work-items/load';
import { MeetingsList, RequestsSection, type MeetingGroup } from './meetings-list';
import { MeetingsTabs } from './meetings-tabs';
import { MeetingsListV18, type MeetingGroupKey, type MeetingRowV18 } from './meetings-list-v18';
import { myWorkHelpers, myWorkTitle } from '../frame-copy';
import { journeyOfFamily } from '../move/journeys';
import { BusinessNote, ShowAllBusinesses } from '../../../components/ux/acting-for-menu';
import '../my-work-v18.css';
import { MyWorkTabs } from '../../../components/ux/my-work-tabs';
import { activeJourneyMode } from '../../../lib/ux/journey-mode-server';
import { meetingRequests } from '../../../lib/work-items/journey-scope';
import { JourneyScoped } from '../../../components/ux/journey-scoped';
import '../rooms/[requestId]/room-view.css';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = {
  title: 'Meetings | Corridra',
  robots: { index: false, follow: false },
};

// Navigation v1, the Meetings tab. One list of every meeting and visit in the reports the person has saved, grouped
// by when they start, each opening in its Request. It is read only: the same list of requests the Requests page
// reads, the same assignments and saved reports the Room reads (up to meetingReportCap of them), with the same
// session proof, so it shows nothing the person could not already open. A changed schedule is shown without its old
// details, and nothing is claimed as empty that was not read to the end. The page is two tabs (Meetings, Your
// Requests) so it fits the layout budget; the partial notice sits above the tabs because it concerns both lists.
export default async function Page({
  searchParams,
}: {
  searchParams?: Promise<{ business?: string | string[] }>;
} = {}) {
  // The Meetings tab exists only with the shells switch, so the page does too: without it the address answers 404.
  if (!uxSwitchOn('CORRIDRA_UX_SHELLS_V2')) notFound();
  const issuer = readNeonAuthConfig()?.NEON_AUTH_BASE_URL;
  const auth = neonAuth();
  const session = await auth?.getSession({ query: { disableCookieCache: true } }).catch(() => null);
  if (!issuer || !session || session.error)
    return (
      <WorkspaceShell eyebrow="YOUR ACCOUNT" title="Meetings" compact>
        <p role="alert">Your account could not be checked. Return to your account and try again.</p>
        <a className="text-link" href="/account">
          Return to your account
        </a>
      </WorkspaceShell>
    );
  if (!session.data?.user) redirect(`/signin?next=${encodeURIComponent('/account/meetings')}`);
  if (session.data.user.emailVerified !== true) redirect('/verify-email');
  const list = await loadWorkItems(session.data.user.id, issuer, {
    rooms: uxSwitchOn('CORRIDRA_UX_ROAD'),
  });
  // Journey modes (null while that switch is off): in a journey only that journey's requests, and so only their
  // meetings, are shown. The list is the one already read; nothing more is read.
  const mode = await activeJourneyMode();
  const scoped = mode && mode !== 'all' ? mode : null;
  // Customer account v18: the business Acting for (the address word, then the cookie) keeps only its own requests, and so
  // only their meetings. Off, every request is read as before.
  const v18 = uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18');
  const requests = meetingRequests(list.items, scoped);
  const business = v18
    ? ((
        await (
          await import('../../../lib/ux/acting-for-server')
        ).actingForView((await searchParams)?.business)
      ).chosen ?? null)
    : null;
  const shownRequests = business
    ? requests.filter((item) => item.workspaceId === business.id)
    : requests;
  // The list is read only where the workspaces and requests modules are on. Where they are not, nothing was read, so
  // the page must not say there are no requests.
  const readable = customerWorkspacesEnabled() && customerRequestsEnabled();
  const meetings = await loadMeetings(session.data.user.id, issuer, shownRequests);
  const partial = meetingsPartial(list, meetings);
  const switches = {
    trip: uxSwitchOn('CORRIDRA_UX_TRIP'),
    road: uxSwitchOn('CORRIDRA_UX_ROAD'),
    lenses: uxSwitchOn('CORRIDRA_UX_LENSES'),
  };
  const grouped = groupMeetings(meetings.rows, serverNowMs());
  const groups: MeetingGroup[] = (['upcoming', 'past', 'undated', 'changed'] as const).map(
    (key) => ({
      key,
      cards: grouped[key].map((row, index) => meetingCard(row, index, switches)),
    }),
  );
  // v18: the rows in one list, coming up first, then the ones with no confirmed time, the changed ones, and the done ones.
  // Built only with the switch on, so the earlier page does no extra work.
  const rowsV18: MeetingRowV18[] = [];
  if (v18) {
    const requestById = new Map(shownRequests.map((request) => [request.id, request]));
    const workspaceNames = new Map(
      list.workspaces.map((workspace) => [workspace.id, workspace.name]),
    );
    const showBusiness = !business && workspaceNames.size > 1;
    let rowNumber = 0;
    for (const key of [
      'upcoming',
      'undated',
      'changed',
      'past',
    ] as const satisfies readonly MeetingGroupKey[])
      for (const row of grouped[key]) {
        const request = requestById.get(row.requestId);
        rowsV18.push({
          card: meetingCard(row, rowNumber++, switches),
          group: key,
          journey: request ? journeyOfFamily(request.family) : null,
          ...(request?.reference ? { reference: request.reference } : {}),
          ...(showBusiness && request ? { business: workspaceNames.get(request.workspaceId) } : {}),
        });
      }
  }
  const shown = meetings.rows.length;
  const libraryHref = '/account?view=results';
  const intro =
    'This page lists every meeting and visit the Corridra team has set up for your requests.';
  // With nothing shown, What Happens Next is the only explanation of the page, so it starts open.
  const whatNext = (
    <details className="ux-journey-disclosure" open={shown === 0}>
      <summary>What Happens Next</summary>
      <p>{intro} Each one is a step between your request and your decision.</p>
      {shown > 0 ? <p>Open a meeting in its Request to see what to do next.</p> : null}
      <p>
        Dates and places appear after the Corridra team reviews them. If a time changes, you see a
        notice. The old time stays hidden until a new one is reviewed. Nothing is booked or changed
        from this page.
      </p>
    </details>
  );
  const notSavedSentence =
    meetings.notSaved === 1
      ? '1 of your requests has a report that is not saved yet. Save it from your Library to see its meetings here.'
      : `${meetings.notSaved} of your requests have a report that is not saved yet. Save them from your Library to see their meetings here.`;
  const openLibrary = (
    <Link className="text-link" prefetch={false} href={libraryHref ?? '/account'}>
      Open Library
    </Link>
  );
  // With the meetings panel on show and the partial notice also showing, the three notices are one, above the tabs: the
  // page stays within the layout budget at 1440 and nothing is dropped. The cap sentence is true on both tabs there.
  const meetingsShown = readable && !(meetings.reportsOff && shownRequests.length > 0);
  const oneNotice = partial && meetingsShown;
  const meetingsPanel = (
    <div className="room">
      {whatNext}
      {meetings.capped && !oneNotice ? (
        <p role="status">
          We show meetings from the first {meetingReportCap} reports only. Some meetings may be
          missing. Open a request in the Your Requests tab to see all of its meetings.
        </p>
      ) : null}
      {meetings.notSaved > 0 && !oneNotice ? (
        <p className="ux-draft-notice">
          {notSavedSentence} {openLibrary}
        </p>
      ) : null}
      {shownRequests.length === 0 && !requestsMayBeMissing(list) ? (
        <p role="status">
          You have no requests yet.{' '}
          <Link className="text-link" prefetch={false} href="/plan">
            Start a Request
          </Link>
        </p>
      ) : null}
      {shownRequests.length > 0 && !partial && !meetings.capped && shown === 0 ? (
        <p className="ux-empty">
          No meetings or visits are ready to show yet. They appear here after the Corridra team
          reviews them. You can open any request in the Your Requests tab.
        </p>
      ) : null}
      {shown > 0 ? <MeetingsList groups={groups} /> : null}
    </div>
  );
  const requestsPanel =
    shownRequests.length > 0 ? (
      <RequestsSection
        withMeetings={shown > 0}
        requests={shownRequests.map((request) => ({
          key: request.key,
          title: request.title ?? requestTitleFallback,
          href: request.href,
        }))}
      />
    ) : null;
  // v18: the same notices as the Meetings tab, one list in place of the grouped cards, and no Your Requests tab (Requests is
  // the first My Work tab). The words that pointed to that tab point to the Requests tab instead.
  const meetingsPanelV18 = (
    <div className="room">
      {shown === 0 ? whatNext : null}
      {meetings.capped && !oneNotice ? (
        <p role="status">
          We show meetings from the first {meetingReportCap} reports only. Some meetings may be
          missing. Open a request to see all of its meetings.
        </p>
      ) : null}
      {meetings.notSaved > 0 && !oneNotice ? (
        <p className="ux-draft-notice">
          {notSavedSentence} {openLibrary}
        </p>
      ) : null}
      {shownRequests.length === 0 && business && !partial ? (
        <p role="status" lang="en">
          You have no requests for <span dir="auto">{business.name}</span> yet.{' '}
          <ShowAllBusinesses />
        </p>
      ) : shownRequests.length === 0 && !requestsMayBeMissing(list) ? (
        <p role="status">
          You have no requests yet.{' '}
          <Link className="text-link" prefetch={false} href="/plan">
            Start a Request
          </Link>
        </p>
      ) : null}
      {shownRequests.length > 0 && !partial && !meetings.capped && shown === 0 ? (
        <p className="ux-empty">
          No meetings or visits are ready to show yet. They appear here after the Corridra team
          reviews them. You can open any request from the Requests tab.
        </p>
      ) : null}
      {shown > 0 ? (
        <MeetingsListV18
          rows={rowsV18}
          opensRequest={switches.trip && switches.road && switches.lenses}
        />
      ) : null}
      {business && shownRequests.length > 0 ? <BusinessNote name={business.name} /> : null}
    </div>
  );
  const myWork = v18 ? { title: myWorkTitle, frame: { helper: myWorkHelpers.meetings } } : null;
  return (
    <CustomerShell
      tab="meetings"
      eyebrow="YOUR ACCOUNT"
      title={myWork?.title ?? 'Meetings'}
      frame={myWork?.frame}
      journeyMode={mode}
    >
      {uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18') && <MyWorkTabs current="meetings" meetings />}
      <JourneyScoped mode={scoped}>
        {readable ? null : <p>{intro}</p>}
        <div className="room">
          {partial ? (
            <p role="status">
              We could not check all your requests just now. Some meetings may be missing.{' '}
              <Link className="text-link" prefetch={false} href="/account/meetings">
                Try Again
              </Link>
              {oneNotice && meetings.capped ? (
                <>
                  {' '}
                  We show meetings from the first {meetingReportCap} reports only. Open a request to
                  see all of its meetings.
                </>
              ) : null}
              {oneNotice && meetings.notSaved > 0 ? (
                <>
                  {' '}
                  {notSavedSentence} {openLibrary}
                </>
              ) : null}
            </p>
          ) : null}
          {!readable ? <p role="status">Your requests list is not available here yet.</p> : null}
          {readable && !meetingsShown ? (
            <>
              {whatNext}
              <p role="status">
                Meetings and visits are not available here yet. Your requests are listed below.
              </p>
              {requestsPanel}
            </>
          ) : null}
          {meetingsShown ? (
            v18 ? (
              meetingsPanelV18
            ) : (
              <MeetingsTabs meetings={meetingsPanel} requests={requestsPanel} />
            )
          ) : null}
        </div>
      </JourneyScoped>
    </CustomerShell>
  );
}
