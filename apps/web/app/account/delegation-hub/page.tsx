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
import {
  v18DelegationWords as words,
  v18TakingPartWords as takingPartWords,
} from '../../../lib/ux/account-v18-words';
import { startRequestHref } from '../../../lib/ux/start-request-href';
import { DelegationList } from './delegation-list';
import { registrationIdOf } from './delegation-rows';
import { RegistrationHashRedirect } from './registration-hash-redirect';
import {
  DelegationTabs,
  delegationHubPath,
  parseDelegationTab,
  type DelegationTab,
} from './delegation-tabs';
import { readDelegations } from './read-delegations';
import './delegation-hub.css';
import './taking-part-list.css';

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
async function Delegations({
  tab,
  startHref,
  takingPartV2,
}: {
  tab: DelegationTab;
  startHref: string;
  takingPartV2: boolean;
}) {
  // Taking part list and programme page: the Taking part tab says how many registrations there are, once they are read.
  const tabs = (count?: string) =>
    takingPartV2 ? <DelegationTabs tab={tab} takingPartCount={count} /> : null;
  const issuer = readNeonAuthConfig()?.NEON_AUTH_BASE_URL;
  const session = issuer
    ? await neonAuth()
        ?.getSession({ query: { disableCookieCache: true } })
        .catch(() => null)
    : null;
  if (!issuer || !session) return tabs();
  if (session.error)
    return (
      <>
        {tabs()}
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
      </>
    );
  if (!session.data?.user)
    redirect(`/signin?next=${encodeURIComponent(`${delegationHubPath}?tab=${tab}`)}`);
  const read = await readDelegations(session.data.user.id, issuer);
  const registrations = read.rows.filter((row) => row.role === 'participate');
  const list = (
    <DelegationList
      rows={read.rows}
      tab={tab}
      partial={tab === 'organising' ? read.organisePartial : read.participatePartial}
      unread={read.unread}
      startHref={startHref}
      joinHref={customerParticipantsEnabled() ? '/account/delegations' : undefined}
      stepsOn={customerParticipantsEnabled() && customerProgrammeTermsEnabled()}
      groupedOn={takingPartV2}
      subject={session.data.user.id}
      issuer={issuer}
    />
  );
  if (!takingPartV2) return list;
  return (
    <>
      {tabs(
        customerParticipantsEnabled()
          ? `${registrations.length}${read.participatePartial ? '+' : ''}`
          : undefined,
      )}
      <RegistrationHashRedirect ids={registrations.map((row) => registrationIdOf(row.key))} />
      {list}
    </>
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
  // Taking part list and programme page (live by default): exactly "false" gives back the earlier list and Continue buttons.
  const takingPartV2 = uxSwitchOn('CORRIDRA_UX_TAKING_PART_V2');
  // Canvas 6 Dec 2026: the page is named for the tab it shows. Switch off, it is Delegations, as before.
  const title = takingPartV2
    ? tab === 'organising'
      ? words.organising
      : words.takingPart
    : words.title;
  const organise = customerProgrammesEnabled() ? (
    <Link
      prefetch={false}
      className="button button-secondary deleg18-organise"
      href="/account/delegations/organise"
    >
      {words.organiseAction}
    </Link>
  ) : undefined;
  return (
    <CustomerShell
      tab="delegations"
      eyebrow="DELEGATIONS"
      title={title}
      frame={{
        helper:
          takingPartV2 && tab === 'taking-part' ? (
            takingPartWords.lead
          ) : (
            <>
              {words.leadBefore}
              <Link prefetch={false} className="text-link" href={startHref}>
                {words.startRequest}
              </Link>
            </>
          ),
        primary:
          takingPartV2 && customerParticipantsEnabled() ? (
            <>
              <Link
                prefetch={false}
                className="button button-secondary deleg18-join"
                href="/account/delegations?join=1"
                lang="en"
              >
                {takingPartWords.joinAction}
              </Link>
              {organise}
            </>
          ) : (
            organise
          ),
      }}
    >
      <div className="deleg18">
        {takingPartV2 ? null : <DelegationTabs tab={tab} />}
        <Suspense
          fallback={
            <>
              {takingPartV2 ? <DelegationTabs tab={tab} /> : null}
              <p role="status" aria-busy="true">
                Loading your delegations…
              </p>
            </>
          }
        >
          <Delegations tab={tab} startHref={startHref} takingPartV2={takingPartV2} />
        </Suspense>
      </div>
    </CustomerShell>
  );
}
