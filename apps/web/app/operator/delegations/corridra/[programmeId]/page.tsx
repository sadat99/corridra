import '../../../operator-overview.css';
import { notFound } from 'next/navigation';
import { delegationViews } from '@corridra/domain/staff-delegations';
import { AccessState } from '../../../../../components/access-state';
import { deskFrameClass } from '../../../../../components/ux/desk-frame';
import { TeamContextPublisher } from '../../../../../components/ux/team-context-publisher';
import { WorkspaceShell } from '../../../../../components/workspace-shell';
import { wsLane3En as words } from '../../../../../lib/i18n/ws/ws-lane3';
import { privatePageMetadata } from '../../../../../lib/ux/page-metadata';
import { uxSwitchOn } from '../../../../../lib/ux-switches';
import { delegationsSession } from '../../delegations-session';
import { ManagedProgramme } from '../../managed-programme';
import { ProgrammeCrumbs, ProgrammeTitle } from '../../programme-tabs';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = privatePageMetadata('Programme');

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * One Corridra-managed programme (Option D, S07; ADR-095 section 1), read only, for every role that may read delivery.
 * The body reads it in the browser through the Delegations route, which cuts the delivery read down to metadata.
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ programmeId: string }>;
  searchParams: Promise<{ workspace?: string; page?: string }>;
}) {
  const { programmeId } = await params;
  if (!uuid.test(programmeId)) notFound();
  const { workspace, page } = await searchParams;
  const session = await delegationsSession(
    `/operator/delegations/corridra/${programmeId}`,
    workspace,
  );
  if (session.kind === 'page') return session.page;
  const { tenant } = session;
  const offset = /^\d{1,6}$/.test(page ?? '') ? Math.min(Number(page), 100000) : 0;
  return (
    <WorkspaceShell
      above={<ProgrammeCrumbs tenant={tenant.id} />}
      title={<ProgrammeTitle />}
      className={'ux-operator-home ' + deskFrameClass}
    >
      <TeamContextPublisher tenant={tenant.id} role={tenant.role} />
      {delegationViews(tenant.role).includes('corridra') ? (
        <ManagedProgramme
          tenant={tenant.id}
          programmeId={programmeId}
          offset={offset}
          missionRoom={uxSwitchOn('CORRIDRA_UX_MISSIONS_V2')}
        />
      ) : (
        <AccessState kind="denied">
          <p>{words['l3.del.denied']}</p>
        </AccessState>
      )}
    </WorkspaceShell>
  );
}
