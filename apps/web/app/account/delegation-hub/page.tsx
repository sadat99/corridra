import { Suspense } from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { customerParticipantsEnabled } from '@corridra/auth/customer-participants';
import { customerProgrammesEnabled } from '@corridra/auth/customer-programmes';
import { customerProgrammeTermsEnabled } from '@corridra/auth/customer-programme-terms';
import { readNeonAuthConfig } from '@corridra/config';
import { CustomerShell } from '../../../components/customer-shell';
import { neonAuth } from '../../../lib/neon-auth';
import { uxSwitchOn } from '../../../lib/ux-switches';
import { v18DelegationWords as words } from '../../../lib/ux/account-v18-words';
import { startRequestHref } from '../../../lib/ux/start-request-href';
import { DelegationList } from './delegation-list';
import {
  DelegationTabs,
  delegationHubPath,
  parseDelegationTab,
  type DelegationTab,
} from './delegation-tabs';
import { readDelegations } from './read-delegations';
import './delegation-hub.css';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = {
  title: 'Delegations | Corridra',
  robots: { index: false, follow: false },
};

/**
 * The person's delegations, read after the page frame is drawn, so nothing above waits for the reads. The person is
 * checked here: a page that cannot check the account draws no list.
 */
async function Delegations({ tab, startHref }: { tab: DelegationTab; startHref: string }) {
  const issuer = readNeonAuthConfig()?.NEON_AUTH_BASE_URL;
  const session = issuer
    ? await neonAuth()
        ?.getSession({ query: { disableCookieCache: true } })
        .catch(() => null)
    : null;
  if (!issuer || !session) return null;
  if (session.error)
    return (
      <div className="deleg18-state">
        <p role="alert" lang="en">
          {words.loadError}
        </p>
        <Link
          prefetch={false}
          className="text-link"
          href={`${delegationHubPath}?tab=${tab}`}
          lang="en"
        >
          {words.tryAgain}
        </Link>
      </div>
    );
  if (!session.data?.user)
    redirect(`/signin?next=${encodeURIComponent(`${delegationHubPath}?tab=${tab}`)}`);
  const read = await readDelegations(session.data.user.id, issuer);
  return (
    <DelegationList
      rows={read.rows}
      tab={tab}
      partial={tab === 'organising' ? read.organisePartial : read.participatePartial}
      unread={read.unread}
      startHref={startHref}
      joinHref={customerParticipantsEnabled() ? '/account/delegations' : undefined}
      stepsOn={customerParticipantsEnabled() && customerProgrammeTermsEnabled()}
      subject={session.data.user.id}
      issuer={issuer}
    />
  );
}

/**
 * Delegations (customer account v18, canvas 3 Dec 2026): one page for the programmes a person takes part in and the ones
 * they organise, as two links (`?tab=`). Start a Request opens New Request with the delegation goal chosen (the address
 * is `lib/ux/new-request-goal.ts`); Organise a Delegation opens the page that already exists. Asking Corridra to run one
 * is a request like any other, so the old Request Assistance card is gone from here (its page is unchanged).
 */
export default async function Page({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string | string[] }>;
} = {}) {
  // Customer account v18 (live by default); set to "false", this page does not exist, as before.
  if (!uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')) notFound();
  const tab = parseDelegationTab((await searchParams)?.tab);
  const startHref = await startRequestHref('delegation');
  return (
    <CustomerShell
      tab="delegations"
      eyebrow="DELEGATIONS"
      title={words.title}
      frame={{
        helper: (
          <>
            {words.leadBefore}
            <Link prefetch={false} className="text-link" href={startHref}>
              {words.startRequest}
            </Link>
          </>
        ),
        primary: customerProgrammesEnabled() ? (
          <Link
            prefetch={false}
            className="button button-secondary deleg18-organise"
            href="/account/delegations/organise"
          >
            {words.organiseAction}
          </Link>
        ) : undefined,
      }}
    >
      <div className="deleg18">
        <DelegationTabs tab={tab} />
        <Suspense
          fallback={
            <p role="status" aria-busy="true">
              Loading your delegations…
            </p>
          }
        >
          <Delegations tab={tab} startHref={startHref} />
        </Suspense>
      </div>
    </CustomerShell>
  );
}
