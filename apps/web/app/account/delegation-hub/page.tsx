import { Suspense } from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { customerParticipantsEnabled } from '@corridra/auth/customer-participants';
import { customerProgrammesEnabled } from '@corridra/auth/customer-programmes';
import { customerProgrammeTemplatesEnabled } from '@corridra/auth/customer-programme-templates';
import { customerProgrammeTermsEnabled } from '@corridra/auth/customer-programme-terms';
import { readNeonAuthConfig } from '@corridra/config';
import { CustomerShell } from '../../../components/customer-shell';
import { neonAuth } from '../../../lib/neon-auth';
import { uxSwitchOn } from '../../../lib/ux-switches';
import {
  v18DelegationWords as words,
  v18OrganisingWords as organisingWords,
  v18TakingPartWords as takingPartWords,
} from '../../../lib/ux/account-v18-words';
import { startRequestHref } from '../../../lib/ux/start-request-href';
import { customerProgrammePagesEnabled } from '@corridra/auth/customer-programme-publication';
import { customerProgrammeProjectionsEnabled } from '@corridra/auth/customer-programme-projections';
import { DelegationList } from './delegation-list';
import { registrationIdOf } from './delegation-rows';
import { RegistrationHashRedirect } from './registration-hash-redirect';
import {
  DelegationTabs,
  delegationHubPath,
  parseDelegationTab,
  type DelegationTab,
} from './delegation-tabs';
import { libraryEntryHref } from './library/library-views';
import { readDelegations } from './read-delegations';
import './delegation-hub.css';
import './taking-part-list.css';
import './organising-style.css';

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
  organisingV2,
  libraryOn,
  workspace,
  archived,
}: {
  tab: DelegationTab;
  startHref: string;
  takingPartV2: boolean;
  organisingV2: boolean;
  /** The Library is on, so the Organising list offers its card. */
  libraryOn: boolean;
  /** The workspace the address named (`?workspace=`), for the Organising filter. */
  workspace?: string;
  archived: boolean;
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
      joinHref={customerParticipantsEnabled() ? '/account/delegations?join=1' : undefined}
      stepsOn={customerParticipantsEnabled() && customerProgrammeTermsEnabled()}
      groupedOn={takingPartV2}
      organising={
        organisingV2
          ? {
              workspaces: read.workspaces,
              workspace,
              archived,
              participantsOn: customerParticipantsEnabled(),
              projectionsOn: customerProgrammeProjectionsEnabled(),
              pagesOn: customerProgrammePagesEnabled(),
              libraryOn,
              roomV2: uxSwitchOn('CORRIDRA_UX_ROOM_V2'),
            }
          : undefined
      }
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
 * is `lib/ux/new-request-goal.ts`); Organise a Delegation opens the page that already exists (named New Programme while the
 * Organising list is on; the Library link joins it when the Library page exists). Asking Corridra to run one
 * is a request like any other, so the old Request Assistance card is gone from here (its page is unchanged).
 */
export default async function Page({
  searchParams,
}: {
  searchParams?: Promise<{
    tab?: string | string[];
    workspace?: string | string[];
    archived?: string | string[];
  }>;
} = {}) {
  // Customer account v18 (live by default); set to "false", this page does not exist, as before.
  if (!uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')) notFound();
  const query = await searchParams;
  const tab = parseDelegationTab(query?.tab);
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const startHref = await startRequestHref('delegation');
  // Taking part list and programme page (live by default): exactly "false" gives back the earlier list and Continue buttons.
  const takingPartV2 = uxSwitchOn('CORRIDRA_UX_TAKING_PART_V2');
  // Organising list (live by default): exactly "false" gives back the earlier Organising card list and its button words.
  const organisingV2 = takingPartV2 && uxSwitchOn('CORRIDRA_UX_ORGANISING_V2');
  // Canvas 6 Dec 2026: the page is named for the tab it shows. Switch off, it is Delegations, as before.
  const title = takingPartV2
    ? tab === 'organising'
      ? words.organising
      : words.takingPart
    : words.title;
  // Library (live by default): a link beside New Programme and a card after the groups of the Organising list. Exactly "false" removes both.
  const libraryOn =
    organisingV2 &&
    customerProgrammesEnabled() &&
    customerProgrammeTemplatesEnabled() &&
    uxSwitchOn('CORRIDRA_UX_LIBRARY');
  const libraryLink =
    libraryOn && tab === 'organising' ? (
      <Link
        prefetch={false}
        className="button button-secondary deleg18-library"
        href={libraryEntryHref(first(query?.workspace))}
      >
        {organisingWords.library}
      </Link>
    ) : null;
  const organise = customerProgrammesEnabled() ? (
    <>
      {libraryLink}
      <Link
        prefetch={false}
        className={`button button-secondary deleg18-organise${organisingV2 && tab === 'organising' ? ' deleg18-organise--phone' : ''}`}
        href="/account/delegations/organise"
      >
        {organisingV2 ? organisingWords.newProgramme : words.organiseAction}
      </Link>
    </>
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
          ) : organisingV2 && tab === 'organising' ? (
            organisingWords.lead
          ) : (
            <>
              {words.leadBefore}
              <Link prefetch={false} className="text-link" href={startHref}>
                {words.startRequest}
              </Link>
            </>
          ),
        primary:
          takingPartV2 &&
          customerParticipantsEnabled() &&
          !(organisingV2 && tab === 'organising') ? (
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
      <div
        className="deleg18"
        data-surface={organisingV2 && tab === 'organising' ? 'organising' : undefined}
      >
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
          <Delegations
            tab={tab}
            startHref={startHref}
            takingPartV2={takingPartV2}
            organisingV2={organisingV2}
            libraryOn={libraryOn}
            workspace={first(query?.workspace)}
            archived={first(query?.archived) === '1'}
          />
        </Suspense>
      </div>
    </CustomerShell>
  );
}
