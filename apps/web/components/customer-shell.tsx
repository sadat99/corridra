import { realUseEnabled } from '@corridra/auth/customer-production';
import { Suspense, type ReactNode } from 'react';
import { customerBillingEnabled } from '@corridra/auth/customer-billing';
import { customerAccountLifecycleEnabled } from '@corridra/auth/customer-account-lifecycle';
import { customerCompaniesEnabled } from '@corridra/auth/customer-companies';
import { customerOrganisationProfilesEnabled } from '@corridra/auth/customer-organisation-profiles';
import { uxSwitchOn } from '../lib/ux-switches';
import { ActingFor } from './ux/acting-for';
import { journeyModesOn } from '../lib/ux/journey-modes-on';
import type { JourneyMode } from '../lib/ux/journey-mode';
import type { MoveModel } from '../lib/move-cards';
import { JourneyModeProvider } from './ux/journey-mode-context';
import { JourneySwitchAction } from './ux/journey-switch-action';
import { CustomerNav, type CustomerTab } from './customer-nav';
import { T } from './language-provider';
import { customerProgrammesEnabled } from '@corridra/auth/customer-programmes';
import { customerParticipantsEnabled } from '@corridra/auth/customer-participants';
import { customerWorkspacesEnabled } from '@corridra/auth/customer-workspaces';
import { readNeonAuthConfig } from '@corridra/config';
import {
  customerBusinessLinks,
  customerGroupLinks,
  customerJourneyLinks,
  customerTabs,
  type CustomerTabKey,
} from '../lib/ux/customer-navigation';
import { readJourneyCounts, readPocketSignals } from '../lib/work-items/journey-counts-server';
import { notificationSettingsAvailable } from '../lib/ux/notification-settings';
import { supportWhatsappHref } from '../lib/ux/support-whatsapp';
import { PocketButton } from './ux/pocket-button';
import { CustomerBarNote } from './ux/customer-bar-note';
import { CustomerBarIdentity } from './ux/customer-bar-identity';
import { LeftNavFrame } from './ux/left-nav';
import { CustomerPhoneBar } from './ux/customer-phone-bar';
import {
  CustomerRailFoot,
  CustomerRailTop,
  CustomerSideNav,
  type CustomerSideItem,
} from './ux/customer-rail';
import { WorkspaceShell } from './workspace-shell';
import { pageFrameSlots, type PageFrameProps } from './ux/page-frame';
import { IdentifiedClosedAccountGate } from './customer-closed-account-server';

const navId = 'customer-navigation';
/** The bar's landmark name (customer account v18): "Main" at every width, the bar and the rail below 1024 px, the sidebar from it. */
const barLabel = 'Main';
const words = {
  navLabel: 'Customer navigation',
  menuLabel: 'Menu',
  closeLabel: 'Close menu',
  collapseLabel: 'Collapse menu',
  expandLabel: 'Expand menu',
};

/**
 * The signed-in customer frame. With CORRIDRA_UX_SHELLS_V2 on (the switch that gives a signed-in page its
 * own header): the locked customer destinations as a left bar (a drawer below 1024 px) and the page heading,
 * with no eyebrow and no amber banner; the privacy or preview line is a quiet line in the account menu. The
 * slim header row, which holds the drawer opener, is in components/ux/app-header.tsx. With it off the header
 * is the public one and has no opener, so the frame is exactly what it was: eyebrow, notice and tab row.
 * Server only.
 */
export function CustomerShell(props: CustomerShellProps) {
  // Journey modes: only with that switch on is the mode read (by a small async parent, so the frame itself is the
  // same plain function). With it off the frame is given no mode and is exactly what it was.
  const frame = journeyModesOn() ? <JourneyFrame {...props} /> : <CustomerFrame {...props} />;
  // With the account module off nothing is added: the frame is exactly what it was. A page that opts out
  // (`closedAccountReads`) is drawn for a closed account too; the closed-account screen then links to it.
  return customerAccountLifecycleEnabled() && !props.closedAccountReads ? (
    <IdentifiedClosedAccountGate>{frame}</IdentifiedClosedAccountGate>
  ) : (
    frame
  );
}

type CustomerShellProps = {
  tab: CustomerTab;
  /** Shown only while the shells switch is off; the left-bar frame has no eyebrow. */
  eyebrow?: string;
  title: ReactNode;
  /** The page draws its own h1; the title is then drawn as a quiet line above it (Your Move only). */
  quietTitle?: boolean;
  /** What waits for the person, shown as a small count beside Home in the left bar. */
  count?: number;
  /** Home only: the replies that may be new on this device; each adds to the count beside Home, as the page's heading counts them. */
  countReplies?: MoveModel['replyCandidates'];
  /**
   * The page is drawn for a closed account instead of the closed-account screen. Only for pages a closed account may still
   * use (reading its problem reports and removing their words, ADR-078 decision 4); every other page keeps the gate.
   */
  closedAccountReads?: boolean;
  /** The page frame (components/ux/page-frame.tsx): back link, chips, helper, the one primary action and tabs. */
  frame?: PageFrameProps;
  /**
   * Journey modes only: the mode a page already knows from its own address (Home's `?journey=`, Requests' `?work=`)
   * or has already resolved. It wins over the cookie. Ignored while the switch is off.
   */
  journeyMode?: JourneyMode | null;
  children: ReactNode;
};

/** Reads the chosen journey (the page's own word, then the cookie) and hands it to the frame. Switch on only. */
async function JourneyFrame({ journeyMode, ...props }: CustomerShellProps) {
  const { activeJourneyMode } = await import('../lib/ux/journey-mode-server');
  return <CustomerFrame {...props} mode={(await activeJourneyMode(journeyMode)) ?? undefined} />;
}

function CustomerFrame({
  tab,
  eyebrow,
  title,
  quietTitle,
  count,
  countReplies,
  frame,
  mode,
  children,
}: Omit<CustomerShellProps, 'journeyMode'> & { mode?: JourneyMode }) {
  const slots = pageFrameSlots(frame);
  const plainNames = uxSwitchOn('CORRIDRA_UX_NAV');
  const move = uxSwitchOn('CORRIDRA_UX_MOVE');
  const translated = uxSwitchOn('CORRIDRA_UX_SHELLS_V2');
  const real = realUseEnabled();
  if (!translated)
    return (
      <WorkspaceShell
        className={uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18') ? 'ux-account-v18' : undefined}
        eyebrow={eyebrow}
        title={title}
        quietTitle={quietTitle}
        above={slots.above}
        lead={slots.lead}
        notice={
          <p className="ux-testmode" role="note">
            {real ? (
              <>Your work stays private to the people given access.</>
            ) : (
              <>
                <strong>Preview workspace:</strong> use made-up names and details here.
              </>
            )}
          </p>
        }
        nav={
          <>
            <CustomerNav
              current={tab}
              companies={customerCompaniesEnabled()}
              plainNames={plainNames}
              move={move}
              translated={false}
            />
            {slots.tabs}
          </>
        }
      >
        {children}
      </WorkspaceShell>
    );
  // Navigation v1 and the owner's 12 Nov 2026 rule (main navigation on the left for every signed-in user): the
  // sidebar beside the page from 1024 px, and below that the same sidebar as a left drawer opened from the header's
  // Menu button (owner, 14 Nov 2026, "B": the phone bottom tab bar is gone, one navigation). Both list the five destinations from one model. Account, Company Profile, Plan and Billing and the rest are under the avatar.
  // Home is Your Move only with both the navigation and the Move switches, exactly as the old list decided.
  const companies = customerCompaniesEnabled();
  const homeIsMove = plainNames && move;
  // Customer account v18 (live by default): set to "false", the earlier five destinations and no Acting for.
  const v18 = uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18');
  const tabs = mode
    ? customerTabs({ companies, move: homeIsMove, journey: mode, v18 })
    : customerTabs({ companies, move: homeIsMove, v18 });
  const here: CustomerTabKey | null =
    tab === 'home' || tab === 'move'
      ? 'home'
      : tab === 'work'
        ? 'requests'
        : !v18
          ? tab === 'results'
            ? 'reports'
            : tab === 'companies' || tab === 'meetings'
              ? tab
              : null
          : tab === 'results' || tab === 'meetings'
            ? 'requests'
            : tab === 'companies' || tab === 'more' || tab === 'delegations'
              ? tab
              : null;
  const items: CustomerSideItem[] = tabs.map((item) => ({
    key: item.key,
    // A word with no reviewed translation yet (Meetings, and the home.v44 words of account v18) is marked as English.
    label:
      item.labelKey && !item.labelKey.startsWith('home.v44.') ? (
        <T k={item.labelKey} />
      ) : item.labelKey ? (
        <span lang="en">
          <T k={item.labelKey} />
        </span>
      ) : (
        <span lang="en">{item.label}</span>
      ),
    href: item.href,
    icon: item.icon,
    count: item.key === 'home' && here === 'home' ? count : undefined,
    countReplies: item.key === 'home' && here === 'home' ? countReplies : undefined,
  }));
  // Your Journeys and Groups (owner-approved mockups, revision 2): pages that were reachable only from links inside
  // pages, now in the sidebar too, each under the same switch or gate as its page and its account-page link.
  // Customer account v18 draws no Your Journeys; their counts are read only for the Journey switcher (journey modes).
  const journeys: CustomerSideItem[] = (!v18 || mode ? customerJourneyLinks(move) : []).map(
    (link) => ({
      ...link,
      label: <span lang="en">{link.label}</span>,
    }),
  );
  const groups: CustomerSideItem[] = customerGroupLinks({
    programmes: customerProgrammesEnabled(),
    registrations:
      customerParticipantsEnabled() &&
      customerWorkspacesEnabled() &&
      !!readNeonAuthConfig()?.NEON_AUTH_BASE_URL,
  }).map((link) => ({ ...link, label: <span lang="en">{link.label}</span> }));
  // Customer account v18: the Business group replaces Your Journeys and Groups (customer-rail.tsx, V18SideNav).
  const business: CustomerSideItem[] | undefined = v18
    ? customerBusinessLinks({
        businesses: customerWorkspacesEnabled(),
        billing: customerBillingEnabled(),
      }).map((link) => ({ ...link, label: <span lang="en">{link.label}</span> }))
    : undefined;
  // Customer account v18, phone bottom bar (owner, 29 Nov 2026, relayed via G77): below 1024 px the five places are a bar
  // at the bottom edge instead of the drawer. With journey modes on the drawer stays (it holds the Journey switcher), and
  // with the v18 switch at "false" nothing here changes.
  const phoneBar = v18 && !journeyModesOn();
  return (
    <LeftNavFrame
      navId={navId}
      words={words}
      narrow={phoneBar ? 'tabs' : 'drawer'}
      bar={
        phoneBar ? (
          <CustomerPhoneBar label={barLabel} items={items} current={here ?? ''} />
        ) : undefined
      }
      nav={
        <CustomerSideNav
          id={navId}
          label={v18 ? barLabel : words.navLabel}
          items={items}
          current={here ?? ''}
          journeys={journeys}
          journeyCounts={journeys.length ? readJourneyCounts() : undefined}
          journeyMode={mode}
          groups={groups}
          business={business}
        />
      }
      top={<CustomerRailTop />}
      // The Help on WhatsApp row (and All Tools) stay in the rail foot: their own owner rule pins them (revamp-s2 verification).
      foot={<CustomerRailFoot href={supportWhatsappHref()} allTools={plainNames} />}
    >
      <CustomerBarNote
        billing={customerBillingEnabled()}
        notificationSettings={notificationSettingsAvailable()}
        organisationProfiles={customerOrganisationProfilesEnabled()}
        companies={companies}
        move={homeIsMove}
        accountV18={v18}
        text={
          real
            ? 'Your work stays private to the people given access.'
            : 'Preview workspace: use made-up names and details here.'
        }
      />
      {/* Acting for: the page reads the person's businesses and the header draws the menu (customer-header.tsx). */}
      {v18 ? <ActingFor /> : null}
      {/* Streams after the frame: the identity is for the header's Search only and nothing waits for it. */}
      <Suspense fallback={null}>
        <CustomerBarIdentity />
      </Suspense>
      <WorkspaceShell
        title={title}
        quietTitle={quietTitle}
        customer
        className={v18 ? 'ux-account-v18' : undefined}
        above={slots.above}
        lead={slots.lead}
        nav={slots.tabs || undefined}
      >
        {mode ? (
          <JourneyModeProvider mode={mode}>
            <JourneySwitchAction>{children}</JourneySwitchAction>
          </JourneyModeProvider>
        ) : (
          children
        )}
      </WorkspaceShell>
      {/* Pocket (phone): drawn at once as New Request; its words upgrade when the sidebar's work list read arrives. */}
      {!v18 && uxSwitchOn('CORRIDRA_UX_POCKET') ? (
        <PocketButton
          signals={readPocketSignals()}
          whatsappHref={supportWhatsappHref() ?? undefined}
        />
      ) : null}
    </LeftNavFrame>
  );
}
