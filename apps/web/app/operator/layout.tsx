import type { ReactNode } from 'react';
import { TeamFrame } from '../../components/ux/team-frame';
import { uxSwitchOn } from '../../lib/ux-switches';
import { staffShellOptions } from './staff-shell-options';

/**
 * The staff shell (D14 and Operator OS Option D), behind CORRIDRA_UX_SHELLS_V2, the platform switch of every signed-in
 * shell. With it off this layout adds nothing. With it on, workspace pages get the left sidebar and the in-place
 * authenticator dialog (D12); sign-in and recovery pages stay plain. There is no switch for the Option D menu itself:
 * CORRIDRA_UX_TEAM_DESK_V41 is read only for what the page bodies still need (see below) and the operator desk switch
 * is not read. Who may see what is still decided by each page and the server; the sidebar is navigation only.
 */
export default async function OperatorLayout({ children }: { children: ReactNode }) {
  if (!uxSwitchOn('CORRIDRA_UX_SHELLS_V2')) return children;
  // Page bodies still read the team desk switch: the context tells the workspace page that the desk pattern is on.
  const deskV41 = uxSwitchOn('CORRIDRA_UX_TEAM_DESK_V41');
  const options = await staffShellOptions();
  return (
    <TeamFrame {...options} deskV41={deskV41}>
      {children}
    </TeamFrame>
  );
}
