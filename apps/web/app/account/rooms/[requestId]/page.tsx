import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { customerDecisionsEnabled } from '@corridra/auth/customer-decisions';
import { specificationConfirmationForPage } from '../../../../lib/specification-availability';
import { customerRequestDetailsEnabled } from '@corridra/auth/customer-request-details';
import { customerServiceRequestsEnabled } from '@corridra/auth/customer-service-requests';
import { CustomerShell } from '../../../../components/customer-shell';
import { WorkspaceShell } from '../../../../components/workspace-shell';
import { customerPageSession } from '../../../../lib/customer-page-session';
import { initialLensFor } from '../../../../lib/room';
import { loadRoomLink } from '../../../../lib/room-loader';
import { uxSwitchOn } from '../../../../lib/ux-switches';
import { roomTabFor, roomTabHref } from '../../../../lib/ux/room-tabs';
import { memberAccessForPage } from '../../../../lib/foundations';
import { requestReference } from '../../../../lib/work-items/request-reference';
import { requestContext } from '../../../../lib/work-items/request-context';
import { RoomView } from './room-view';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = {
  title: 'Your request | Corridra',
  robots: { index: false, follow: false },
};

/**
 * The Room: one request in one place. Behind `CORRIDRA_UX_ROAD`: with the switch off this address does
 * not exist, and the saved request page and the saved mission page are exactly as they were.
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ requestId: string }>;
  searchParams: Promise<{
    view?: string | string[];
    report?: string | string[];
    tab?: string | string[];
    sent?: string | string[];
  }>;
}) {
  if (!uxSwitchOn('CORRIDRA_UX_ROAD')) notFound();
  const parsed = z.uuid().safeParse((await params).requestId);
  if (!parsed.success) notFound();
  if (!customerRequestDetailsEnabled())
    return (
      <WorkspaceShell eyebrow="YOUR ACCOUNT" title="Your request" compact>
        <p role="status">Saved request details are unavailable.</p>
        <a className="text-link" href="/account">
          Return to your account
        </a>
      </WorkspaceShell>
    );
  const session = await customerPageSession(
    uxSwitchOn('CORRIDRA_STATUS_LINK') ? `/account/rooms/${parsed.data}` : undefined,
  );
  if (!session.ok)
    return (
      <WorkspaceShell eyebrow="YOUR ACCOUNT" title="Your request" compact>
        <p role="alert">{session.message}</p>
        <a className="text-link" href="/account">
          Return to your account
        </a>
      </WorkspaceShell>
    );
  const query = await searchParams;
  // Customer account v18 has four views as links (`?tab=`). An earlier name, in a bookmark or a link from Meetings, goes to
  // the view that now holds it. With the switch at "false" the earlier `view` words below work as they did.
  const v18 = uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18');
  const wanted = roomTabFor(query.tab, query.view);
  if (v18 && wanted.redirect)
    redirect(
      roomTabHref(
        parsed.data,
        wanted.tab,
        typeof query.report === 'string' ? { report: query.report } : undefined,
      ),
    );
  // `report` names one delivered report, from a Home card or after a save. It is a hint only: it is checked as a
  // uuid here and then only chooses among the reports this person's own list returns for this request.
  const hint = z.uuid().safeParse(query.report);
  const load = await loadRoomLink(
    parsed.data,
    session.subject,
    session.issuer,
    hint.success ? hint.data : undefined,
  );
  // Meetings opens the Room on its Trip lens, and a saved report on its comparison. Display choices only: the same
  // reads, the same guards.
  const initialLens = initialLensFor(query.view, {
    trip: uxSwitchOn('CORRIDRA_UX_TRIP'),
    lenses: uxSwitchOn('CORRIDRA_UX_LENSES'),
  });
  // Customer account v18: the request's own title is the page's one h1, drawn by the Room, so the frame draws no h1.
  // The business and reference come from the person's own list. With the switch at "false" nothing here changes.
  const context = v18 ? await requestContext(session.subject, session.issuer, parsed.data) : null;
  return (
    <CustomerShell
      tab="work"
      eyebrow="ROOM"
      title={v18 ? null : <span className="sr-only">Your request, in one place.</span>}
      quietTitle={v18 ? true : undefined}
    >
      <RoomView
        requestId={parsed.data}
        subject={session.subject}
        issuer={session.issuer}
        link={load.link}
        task={load.status === 'ok' ? load.task : undefined}
        hintClosed={load.status === 'ok' && load.hintClosed}
        unreadable={load.status === 'unreadable'}
        reportCount={load.status === 'ok' ? load.count : 0}
        serviceRequestsEnabled={customerServiceRequestsEnabled()}
        decisionsEnabled={customerDecisionsEnabled()}
        specificationConfirmationsEnabled={await specificationConfirmationForPage()}
        lenses={uxSwitchOn('CORRIDRA_UX_LENSES')}
        trip={uxSwitchOn('CORRIDRA_UX_TRIP')}
        accountV18={v18}
        tab={wanted.tab}
        landed={query.sent === '1'}
        memberAccess={(await memberAccessForPage()).memberAccess}
        initialLens={initialLens}
        reference={
          (await requestReference(session.subject, session.issuer, parsed.data)) ??
          context?.reference
        }
        business={context?.business}
      />
    </CustomerShell>
  );
}
