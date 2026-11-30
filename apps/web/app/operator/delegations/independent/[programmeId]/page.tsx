import '../../../operator-overview.css';
import { notFound } from 'next/navigation';
import { delegationViews } from '@corridra/domain/staff-delegations';
import { AccessState } from '../../../../../components/access-state';
import { deskFrameClass } from '../../../../../components/ux/desk-frame';
import { TeamContextPublisher } from '../../../../../components/ux/team-context-publisher';
import { WorkspaceShell } from '../../../../../components/workspace-shell';
import { wsLane3En as words } from '../../../../../lib/i18n/ws/ws-lane3';
import { privatePageMetadata } from '../../../../../lib/ux/page-metadata';
import { delegationsSession } from '../../delegations-session';
import { IndependentProgramme } from '../../independent-programme';
import { ProgrammeCrumbs, ProgrammeTitle } from '../../programme-tabs';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = privatePageMetadata('Programme');

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * One independent organiser programme (Option D, S07; ADR-095 section 1), read only, counts and page facts only. Owners
 * and admins only: anyone else gets the plain denial before anything is read, and the route and the database refuse
 * them again. The body reads in the browser, so the fresh authenticator check is asked for in place.
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ programmeId: string }>;
  searchParams: Promise<{ workspace?: string }>;
}) {
  const { programmeId } = await params;
  if (!uuid.test(programmeId)) notFound();
  const session = await delegationsSession(
    `/operator/delegations/independent/${programmeId}`,
    (await searchParams).workspace,
  );
  if (session.kind === 'page') return session.page;
  const { services, tenant } = session;
  const allowed = delegationViews(tenant.role).includes('independent');
  const offered = allowed && (await services.staffProgrammeDesk.offered());
  return (
    <WorkspaceShell
      above={<ProgrammeCrumbs tenant={tenant.id} />}
      title={<ProgrammeTitle />}
      className={'ux-operator-home ' + deskFrameClass}
    >
      <TeamContextPublisher tenant={tenant.id} role={tenant.role} />
      {!allowed ? (
        <AccessState kind="denied">
          <p>{words['l3.del.detail.denied']}</p>
        </AccessState>
      ) : !offered ? (
        <AccessState kind="unavailable">
          <p>{words['l3.del.independent.unavailable']}</p>
        </AccessState>
      ) : (
        <IndependentProgramme tenant={tenant.id} programmeId={programmeId} />
      )}
    </WorkspaceShell>
  );
}
