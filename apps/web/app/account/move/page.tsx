import { notFound } from 'next/navigation';
import { customerNotificationsEnabled } from '@corridra/auth/customer-notifications';
import { customerProgrammePagesEnabled } from '@corridra/auth/customer-programme-publication';
import { WorkspaceShell } from '../../../components/workspace-shell';
import { CustomerShell } from '../../../components/customer-shell';
import { customerPageSession } from '../../../lib/customer-page-session';
import { buildMoveModel } from '../../../lib/move-cards';
import { loadMoveInput } from '../../../lib/move-loader';
import { uxSwitchOn } from '../../../lib/ux-switches';
import { realUseEnabled } from '@corridra/auth/customer-production';
import { PendingRequestNotice } from '../../../components/pending-request-notice';
import { ProgrammeApplyNotice } from '../../../components/programme-apply-notice';
import { EmailNudge } from '../../../components/email-nudge';
import { AccountHashRedirect } from '../hash-redirect';
import { MoveView } from './move-view';
import { Greeting } from './greeting';
import { loadWorkItems } from '../../../lib/work-items/load';
import {
  inProgressOf,
  isJourney,
  journeyOfTask,
  journeyTargets,
  journeysOf,
  workItemOfTask,
  type HomeV18,
  type Journey,
} from './journeys';
import { actingForView } from '../../../lib/ux/acting-for-server';
import { loadJourneyFacts } from '../../../lib/home-journeys/load';
import { activeJourneyMode } from '../../../lib/ux/journey-mode-server';
import { journeyModeOfJourney } from '../../../lib/ux/journey-mode';
import { JourneyScoped } from '../../../components/ux/journey-scoped';

export const dynamic = 'force-dynamic';

export const runtime = 'nodejs';
export const metadata = {
  title: 'Your Move | Corridra',
  robots: { index: false, follow: false },
};

/**
 * Your Move: the front door for a signed-in customer. One list of what is waiting for the person,
 * and what somebody else holds. It reads the records the customer screens already read, adds none and
 * invents none. Behind `CORRIDRA_UX_MOVE`: with the switch off this address does not exist.
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ journey?: string | string[]; business?: string | string[] }>;
}) {
  const params = await searchParams;
  const asked = params.journey;
  // Only a known journey filters; anything else shows everything, never an empty page.
  const inAddress: Journey | null = isJourney(asked) ? asked : null;
  if (!uxSwitchOn('CORRIDRA_UX_MOVE')) notFound();
  // Journey modes (null while that switch is off): the address wins, then the journey chosen in the sidebar.
  const mode = await activeJourneyMode(journeyModeOfJourney(asked));
  const journey: Journey | null = inAddress ?? (mode && mode !== 'all' ? mode : null);
  const session = await customerPageSession();
  if (!session.ok)
    return (
      <WorkspaceShell eyebrow="YOUR ACCOUNT" title="Your Move is unavailable." compact>
        <p role="status">{session.message}</p>
        <a className="text-link" href="/account">
          Return to your account
        </a>
      </WorkspaceShell>
    );

  const rooms = uxSwitchOn('CORRIDRA_UX_ROAD');
  // Your Move and the work list read the same records; the work list adds each request's title and journey.
  const [loaded, work] = await Promise.all([
    loadMoveInput(session.subject, session.issuer),
    loadWorkItems(session.subject, session.issuer, { rooms }).catch(() => null),
  ]);
  const model = buildMoveModel(loaded.input, { rooms });
  const journeys = work ? journeysOf(work, model.latest?.id ?? null) : null;
  const facts = await loadJourneyFacts(
    session.subject,
    session.issuer,
    journeyTargets(journeys?.cards ?? []),
  ).catch(() => null);
  // Each task's journey, by card id (and by request for an unread reply). Unknown is shown under All only.
  const taskJourneys: Record<string, Journey> = {};
  if (work) {
    for (const card of model.cards) {
      const j = journeyOfTask(work, card);
      if (j) taskJourneys[card.id] = j;
    }
    for (const row of model.waiting) {
      const j = journeyOfTask(work, row);
      if (j) taskJourneys[row.id] = j;
    }
    for (const reply of model.replyCandidates) {
      const j = journeyOfTask(work, {
        kind: 'reply',
        id: reply.requestId,
        requestId: reply.requestId,
      });
      if (j) taskJourneys[`reply:${reply.requestId}`] = j;
    }
  }
  // Customer account v18: the business Acting for shows (the address word, then the cookie), each task's business and
  // reference, and the In progress rows (the person's other work, newest first). Off, none of it is read or drawn.
  const accountV18 = uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18');
  const acting = accountV18 ? await actingForView(params.business) : null;
  let home: HomeV18 | null = null;
  if (accountV18) {
    const taskWork: HomeV18['taskWork'] = {};
    const taken = new Set<string>();
    if (work) {
      const note = (id: string, task: { kind: string; id: string; requestId?: string }) => {
        const item = workItemOfTask(work, task);
        if (!item) return;
        taskWork[id] = {
          workspaceId: item.workspaceId,
          ...(item.reference ? { reference: item.reference } : {}),
        };
        taken.add(item.key);
      };
      for (const card of model.cards) note(card.id, card);
      for (const reply of model.replyCandidates)
        note(`reply:${reply.requestId}`, {
          kind: 'reply',
          id: reply.requestId,
          requestId: reply.requestId,
        });
    }
    home = {
      business: acting?.chosen ? { id: acting.chosen.id, name: acting.chosen.name } : null,
      taskWork,
      progress: work ? inProgressOf(work, taken) : [],
      businessNames: Object.fromEntries((work?.workspaces ?? []).map((w) => [w.id, w.name])),
    };
  }
  const startHref = loaded.requestCreationEnabled
    ? '/account?view=work#customer-workspaces'
    : '/plan';
  return (
    <CustomerShell
      tab="move"
      eyebrow="YOUR MOVE"
      title={<Greeting name={session.name} business={home?.business?.name} />}
      quietTitle
      count={model.cards.length}
      journeyMode={mode}
    >
      <AccountHashRedirect view="move" />
      <PendingRequestNotice where="account" enabled={realUseEnabled()} />
      {customerProgrammePagesEnabled() && <ProgrammeApplyNotice />}
      {customerNotificationsEnabled() && <EmailNudge />}
      {/* Journey modes: in a journey Home says so, with the one way back to Everything. Off, nothing is added. */}
      <JourneyScoped mode={mode ? journey : null}>
        <MoveView
          model={model}
          startHref={startHref}
          skippedWorkspaces={loaded.skippedWorkspaces}
          partial={loaded.partial}
          unreadable={loaded.unreadable.length > 0}
          latestItem={journeys?.latest ?? null}
          journeys={journeys?.cards ?? []}
          facts={facts}
          journey={journey}
          taskJourneys={taskJourneys}
          viewer={session.subject}
          accountV18={uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')}
          home={home}
          sortIncomplete={
            !work || work.partial || work.unreadable.length > 0 || work.skippedWorkspaces > 0
          }
        />
      </JourneyScoped>
    </CustomerShell>
  );
}
