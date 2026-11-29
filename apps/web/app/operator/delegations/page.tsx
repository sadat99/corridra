import '../operator-overview.css';
import { delegationViews } from '@corridra/domain/staff-delegations';
import { PageFrameLead } from '../../../components/ux/page-frame';
import { deskFrameClass } from '../../../components/ux/desk-frame';
import { TeamContextPublisher } from '../../../components/ux/team-context-publisher';
import { WorkspaceShell } from '../../../components/workspace-shell';
import { wsLane3En as words } from '../../../lib/i18n/ws/ws-lane3';
import { programmeApplicationsOffered } from '../../../lib/programme-applications-offered';
import { privatePageMetadata } from '../../../lib/ux/page-metadata';
import { inboxHref } from '../../../lib/ux/team-inbox';
import { uxSwitchOn } from '../../../lib/ux-switches';
import { DelegationsLists } from './delegations-lists';
import { delegationsSession } from './delegations-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = privatePageMetadata('Delegations');

/**
 * Delegations (Option D, S06; ADR-095 section 1): the programmes Corridra runs for its clients and the public programmes
 * of independent organisers, read only. Option D ships with no off switch. Which views a role sees follows the permission
 * matrix (delivery.read for Corridra-managed, programme.desk.read for the other two); the route and the database decide
 * again on every read. Nothing is read on the server here but the session and what is offered, so no count is drawn
 * before a read the person's role allows.
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string }>;
}) {
  const session = await delegationsSession('/operator/delegations', (await searchParams).workspace);
  if (session.kind === 'page') return session.page;
  const { services, tenant } = session;
  const views = delegationViews(tenant.role);
  // The Inbox page exists only with the team shell and desk switches on, and lists applications only where they are offered.
  const inboxOpen = uxSwitchOn('CORRIDRA_UX_SHELLS_V2') && uxSwitchOn('CORRIDRA_UX_TEAM_DESK_V41');
  const applicationsHref =
    views.includes('applications') && inboxOpen && (await programmeApplicationsOffered())
      ? inboxHref(tenant.id, 'applications')
      : null;
  return (
    <WorkspaceShell
      title={words['l3.del.title']}
      lead={<PageFrameLead helper={words['l3.del.purpose']} />}
      className={'ux-operator-home ' + deskFrameClass}
    >
      <TeamContextPublisher tenant={tenant.id} role={tenant.role} />
      <DelegationsLists
        tenant={tenant.id}
        views={views}
        managedOffered={process.env.CORRIDRA_DELIVERY_ENABLED === 'true'}
        independentOffered={
          views.includes('independent') && (await services.staffProgrammeDesk.offered())
        }
        applicationsHref={applicationsHref}
      />
    </WorkspaceShell>
  );
}
