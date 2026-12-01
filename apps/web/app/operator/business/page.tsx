import '../operator-overview.css';
import { deskFrame } from '../../../components/ux/desk-frame';
import { TeamContextPublisher } from '../../../components/ux/team-context-publisher';
import { WorkspaceShell } from '../../../components/workspace-shell';
import { privatePageMetadata } from '../../../lib/ux/page-metadata';
import { businessPath, businessRowsFor } from '../../../lib/ux/team-map';
import { delegationsSession } from '../delegations/delegations-session';
import { staffShellOptions } from '../staff-shell-options';
import { BusinessList } from './business-list';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = privatePageMetadata('Business');

/**
 * Business (operator v3, OV3-04): the landing list of the pages under it: Money, Reports, Routes and Settings, Team and
 * Access, System Status and All Tools, each only where the role may open it. It is a parent, never a sign-in default or a
 * return address: signing in comes back to Today. The list is derived on the server from the same gates as the menu
 * (lib/ux/team-map.ts), so it has no loading flash and no count; a row is convenience only and every page and the server
 * still decide who may open it. A signed-out visit goes to sign in without naming a role or a page.
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string }>;
}) {
  const session = await delegationsSession(businessPath, (await searchParams).workspace);
  if (session.kind === 'page') return session.page;
  const { tenant } = session;
  const options = await staffShellOptions();
  const frame = deskFrame({ place: 'business', urls: options.urls, ownerPage: false });
  return (
    <WorkspaceShell
      title={frame.title}
      lead={frame.lead}
      className={'ux-operator-home ' + frame.className}
    >
      <TeamContextPublisher tenant={tenant.id} role={tenant.role} />
      <BusinessList rows={businessRowsFor(tenant.role, { ...options, workspace: tenant.id })} />
    </WorkspaceShell>
  );
}
