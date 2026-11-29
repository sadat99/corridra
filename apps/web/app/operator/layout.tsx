import type { ReactNode } from 'react';
import { headers } from 'next/headers';
import { foundations } from '../../lib/foundations';
import type { TeamWorkspace } from '../../lib/ux/team-desk-v41';
import { TeamFrame } from '../../components/ux/team-frame';
import { uxSwitchOn } from '../../lib/ux-switches';
import { staffShellOptions } from './staff-shell-options';

/**
 * The staff shell (D14 and Operator OS Option D), behind CORRIDRA_UX_SHELLS_V2, the platform switch of every signed-in
 * shell. With it off this layout adds nothing. With it on, workspace pages get the left sidebar and the in-place
 * authenticator dialog (D12); sign-in and recovery pages stay plain. There is no switch for the Option D menu itself:
 * CORRIDRA_UX_TEAM_DESK_V41 is read only for what the page bodies still need (see below) and CORRIDRA_UX_OPERATOR_DESK
 * is not read. Who may see what is still decided by each page and the server; the sidebar is navigation only.
 */
/**
 * Team desk v4.1: the workspaces of the signed-in person, for the menu's workspace switch on the team pages that
 * do not load the workspace themselves (the Inbox, Supply and mission pages). The same read every team page
 * already makes for its own list, and names only: it grants nothing, and each page and the server still decide.
 * Signed out, not configured or failed, the list is empty and the menu shows no switch.
 */
async function teamWorkspaces(): Promise<TeamWorkspace[]> {
  const services = foundations();
  if (!services) return [];
  // Read outside the guard below: the framework uses this call to mark the page as rendered per request.
  const requestHeaders = await headers();
  try {
    await services.ready;
    const identity = await services.provider.getSession(requestHeaders);
    if (!identity) return [];
    const tenants = await services.access.tenants(identity.token);
    return tenants.map((tenant) => ({ id: tenant.id, name: tenant.name }));
  } catch {
    // The menu then shows no switch; the page itself still reads and reports its own access. No personal data.
    console.error(JSON.stringify({ event: 'team_menu_workspaces_read_failed' }));
    return [];
  }
}

export default async function OperatorLayout({ children }: { children: ReactNode }) {
  if (!uxSwitchOn('CORRIDRA_UX_SHELLS_V2')) return children;
  // Page bodies still read the team desk switch: the context tells the workspace page to publish its guarded switcher
  // and hide its own select, and the list is read only then so two selects never share one id.
  const deskV41 = uxSwitchOn('CORRIDRA_UX_TEAM_DESK_V41');
  const options = await staffShellOptions();
  return (
    <TeamFrame {...options} deskV41={deskV41} workspaces={deskV41 ? await teamWorkspaces() : []}>
      {children}
    </TeamFrame>
  );
}
