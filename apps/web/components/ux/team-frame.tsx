'use client';
// The Team shell frame (D14): the shared left navigation (components/ux/left-nav.tsx) holding the Option D
// staff sidebar. On wide screens the bar sits beside the page; on phones it is a drawer opened from the "Menu"
// button in the header. Sign-in and recovery pages under /operator keep the plain
// public frame. Owner: WS-E.
import './shells.css';
import { usePathname } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useLanguage } from '../language-provider';
import { localeMeta } from '../../lib/i18n/locales';
import { subscribeToHash } from '../../lib/address-store';
import { teamSidebarShown } from '../../lib/ux/shells';
import { TeamDeskV41Context, type TeamWorkspace } from '../../lib/ux/team-desk-v41';
import { publishTeamFlags } from '../../lib/ux/team-flags';
import { publishTeamNavOptions } from '../../lib/ux/team-nav-options';
import { LeftNavFrame } from './left-nav';
import { setLeftNavOpen } from './left-nav-store';
import { useMarkedWord } from './marked-word';
import { StepUpDialog } from './step-up-dialog';
import { TeamPalette } from './team-palette';
import { TeamSidebar } from './team-sidebar';

export function TeamFrame({
  children,
  urls,
  ownerPage,
  problemReports,
  deskV41 = false,
  supply = false,
  inboxPage = true,
  programmeApplications = false,
  invoiceIssuer = false,
  workspaces = [],
}: {
  children: ReactNode;
  urls: boolean;
  ownerPage: boolean;
  /** Report a Problem is installed with the customer's own word removal: the header menus link it. */
  problemReports: boolean;
  /**
   * CORRIDRA_UX_TEAM_DESK_V41, read for the page bodies only (the context below): it no longer chooses the menu.
   */
  deskV41?: boolean;
  /** CORRIDRA_SUPPLY_SOURCES: the Supply Sources pages exist, so the menu may list Supply. */
  supply?: boolean;
  /** The Inbox page exists. Off, Inbox and Programmes open the Settings tabs that hold those lists. */
  inboxPage?: boolean;
  /** The programme applications list is offered, so Delegations has its row. */
  programmeApplications?: boolean;
  /** The invoice issuer page exists (the All Tools index and the breadcrumb read it). */
  invoiceIssuer?: boolean;
  /** The workspaces this person belongs to, for the switch on a page that does not mount the workspace. */
  workspaces?: readonly TeamWorkspace[];
}) {
  const pathname = usePathname();
  const { locale, t } = useLanguage();
  const word = useMarkedWord();
  const shown = teamSidebarShown(pathname);
  // The header's account menu builds its addresses the way the sidebar does.
  useEffect(() => publishTeamFlags({ urls, problemReports }), [urls, problemReports]);
  // The header breadcrumb names the row that is lit, so it reads the same options as the sidebar.
  useEffect(
    () =>
      publishTeamNavOptions({
        supply,
        problemReports,
        inboxPage,
        programmeApplications,
        ownerPage,
        invoiceIssuer,
        workspaces,
      }),
    [
      supply,
      problemReports,
      inboxPage,
      programmeApplications,
      ownerPage,
      invoiceIssuer,
      workspaces,
    ],
  );
  // A new page closes the drawer. An old "Back to workspace sections" link (#workspace-navigation)
  // opens it (on a wide screen the bar is already beside the page).
  useEffect(() => {
    if (!shown) return;
    setLeftNavOpen(false);
    const read = () => {
      if (window.location.hash === '#workspace-navigation') setLeftNavOpen(true);
    };
    read();
    return subscribeToHash(read);
  }, [pathname, shown]);
  if (!shown) return <>{children}</>;
  const meta = localeMeta[locale];
  return (
    <TeamDeskV41Context.Provider value={deskV41}>
      <LeftNavFrame
        navId="workspace-navigation"
        lang={meta.html}
        dir={meta.dir}
        words={{
          navLabel: t('wse.team.nav'),
          menuLabel: t('header.menu'),
          closeLabel: word('wse.shell.closeMenu'),
          collapseLabel: word('wse.shell.collapseMenu'),
          expandLabel: word('wse.shell.expandMenu'),
        }}
        nav={
          <TeamSidebar
            urls={urls}
            ownerPage={ownerPage}
            problemReports={problemReports}
            supply={supply}
            inboxPage={inboxPage}
            programmeApplications={programmeApplications}
            invoiceIssuer={invoiceIssuer}
            workspaces={workspaces}
          />
        }
      >
        {children}
      </LeftNavFrame>
      <TeamPalette
        urls={urls}
        ownerPage={ownerPage}
        supply={supply}
        problemReports={problemReports}
        inboxPage={inboxPage}
        programmeApplications={programmeApplications}
        invoiceIssuer={invoiceIssuer}
      />
      <StepUpDialog />
    </TeamDeskV41Context.Provider>
  );
}
