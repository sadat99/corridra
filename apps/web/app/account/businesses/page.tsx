import '../../../components/ux/row-list.css';
import '../calm-lists.css';
import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import { customerWorkspacesEnabled } from '@corridra/auth/customer-workspaces';
import { customerProgrammesEnabled } from '@corridra/auth/customer-programmes';
import { customerOrganisationProfilesEnabled } from '@corridra/auth/customer-organisation-profiles';
import { customerMissionDraftsEnabled } from '@corridra/auth/customer-mission-drafts';
import { customerMemberRolesEnabled } from '@corridra/auth/customer-member-roles';
import { customerOrganisationLinksEnabled } from '@corridra/auth/customer-organisation-links';
import { customerServiceRequestsEnabled } from '@corridra/auth/customer-service-requests';
import { customerBillingEnabled } from '@corridra/auth/customer-billing';
import { customerRequestsEnabled } from '@corridra/auth/customer-requests';
import { readNeonAuthConfig } from '@corridra/config';
import { CustomerShell } from '../../../components/customer-shell';
import { neonAuth } from '../../../lib/neon-auth';
import { uxSwitchOn } from '../../../lib/ux-switches';
import { AccountSection, AccountWord } from '../../../components/ux/account-word';
import { CustomerWorkspaces } from '../customer-workspaces';
import { BusinessRequests } from './business-requests';

// The catalogue keys these words use, written whole so the catalogue usage check finds each one.
const WORDS = {
  'biz.invite': 'home.v44.acct.biz.invite',
  'biz.invite.note': 'home.v44.acct.biz.invite.note',
  'biz.loading': 'home.v44.acct.biz.loading',
  'biz.owned': 'home.v44.acct.biz.owned',
  'biz.owned.note': 'home.v44.acct.biz.owned.note',
  'biz.requests.loading': 'home.v44.acct.biz.requests.loading',
  'biz.unavailable': 'home.v44.acct.biz.unavailable',
  soon: 'home.v44.acct.soon',
} as const;
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = {
  title: 'My Businesses | Corridra',
  robots: { index: false, follow: false },
};

/**
 * My Businesses (customer account v18): every business the person owns or belongs to, with its team, profile,
 * plan and invoices, drawn by the same workspace list the account has always used. Owners, admins and members
 * keep exactly the rights the server gives them. While customer requests are on, each business the server lists for
 * this person has a Start a Request link, and the request page checks the membership again. Invitations by email and
 * a request list the whole team shares need server work, so they are tagged Coming soon here.
 */
export default async function Page() {
  // Customer account v18 (live by default); set to "false", this page does not exist, as before.
  if (!uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')) notFound();
  const auth = neonAuth();
  if (!auth) redirect('/signin');
  const { data } = await auth.getSession({ query: { disableCookieCache: true } });
  if (!data?.user) redirect('/signin');
  const issuer = customerWorkspacesEnabled() ? readNeonAuthConfig()?.NEON_AUTH_BASE_URL : undefined;
  return (
    <CustomerShell tab="more" eyebrow="MORE" title="My Businesses">
      {issuer ? (
        <Suspense
          fallback={
            <p role="status">
              <AccountWord k={WORDS['biz.loading']} />
            </p>
          }
        >
          <div id="customer-workspaces" tabIndex={-1}>
            <CustomerWorkspaces
              key={`${issuer}:${data.user.id}`}
              subject={data.user.id}
              issuer={issuer}
              requestsEnabled={customerRequestsEnabled()}
              programmesEnabled={customerProgrammesEnabled()}
              profilesEnabled={customerOrganisationProfilesEnabled()}
              draftsEnabled={customerMissionDraftsEnabled()}
              memberRolesEnabled={customerMemberRolesEnabled()}
              linksEnabled={customerOrganisationLinksEnabled()}
              serviceRequestsEnabled={customerServiceRequestsEnabled()}
              billingEnabled={customerBillingEnabled()}
              framed
            />
          </div>
        </Suspense>
      ) : (
        <p role="status">
          <AccountWord k={WORDS['biz.unavailable']} />
        </p>
      )}
      {issuer && (
        <Suspense
          fallback={
            <p role="status">
              <AccountWord k={WORDS['biz.requests.loading']} />
            </p>
          }
        >
          <BusinessRequests subject={data.user.id} issuer={issuer} />
        </Suspense>
      )}
      <AccountSection k={WORDS['soon']} className="ux-rows guide-area">
        <ul>
          <li className="ux-row">
            <div className="ux-row-link" aria-disabled="true">
              <span className="ux-row-title">
                <AccountWord k={WORDS['biz.invite']} />
              </span>
              <span className="ux-row-cell">
                <AccountWord k={WORDS['biz.invite.note']} />
              </span>
              <span className="ux-badge">
                <AccountWord k={WORDS['soon']} />
              </span>
            </div>
          </li>
          <li className="ux-row">
            <div className="ux-row-link" aria-disabled="true">
              <span className="ux-row-title">
                <AccountWord k={WORDS['biz.owned']} />
              </span>
              <span className="ux-row-cell">
                <AccountWord k={WORDS['biz.owned.note']} />
              </span>
              <span className="ux-badge">
                <AccountWord k={WORDS['soon']} />
              </span>
            </div>
          </li>
        </ul>
      </AccountSection>
    </CustomerShell>
  );
}
