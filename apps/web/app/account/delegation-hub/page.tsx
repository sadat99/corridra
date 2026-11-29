import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import { customerParticipantsEnabled } from '@corridra/auth/customer-participants';
import { customerProgrammesEnabled } from '@corridra/auth/customer-programmes';
import { readNeonAuthConfig } from '@corridra/config';
import { CustomerShell } from '../../../components/customer-shell';
import { neonAuth } from '../../../lib/neon-auth';
import { uxSwitchOn } from '../../../lib/ux-switches';
import { delegationsHelper, delegationsTitle } from '../frame-copy';
import { DelegationCards } from './delegation-cards';
import { DelegationList } from './delegation-list';
import { readDelegations } from './read-delegations';
import './delegation-hub.css';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = {
  title: 'Delegations | Corridra',
  robots: { index: false, follow: false },
};

/**
 * The person's delegations, read after the cards are drawn, so nothing above waits for the reads. The person is checked
 * here (the cards need nobody): a page that cannot check the account still shows the three ways in and no list.
 */
async function Delegations() {
  const issuer = readNeonAuthConfig()?.NEON_AUTH_BASE_URL;
  const session = issuer
    ? await neonAuth()
        ?.getSession({ query: { disableCookieCache: true } })
        .catch(() => null)
    : null;
  if (!issuer || !session || session.error) return null;
  if (!session.data?.user)
    redirect(`/signin?next=${encodeURIComponent('/account/delegation-hub')}`);
  const read = await readDelegations(session.data.user.id, issuer);
  return (
    <DelegationList
      rows={read.rows}
      organisePartial={read.organisePartial}
      participatePartial={read.participatePartial}
      unread={read.unread}
    />
  );
}

/**
 * Delegations (customer account v18): one page for the three things a person does with a delegation, then the
 * delegations they organise and take part in. Organise and Participate open the pages that already exist; Request
 * assistance explains the steps and says plainly that sending the request is not available yet (ADR-096).
 */
export default function Page() {
  // Customer account v18 (live by default); set to "false", this page does not exist, as before.
  if (!uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')) notFound();
  return (
    <CustomerShell
      tab="delegations"
      eyebrow="DELEGATIONS"
      title={delegationsTitle}
      frame={{ helper: delegationsHelper }}
    >
      <div className="deleg18">
        <DelegationCards
          organiseHref={customerProgrammesEnabled() ? '/account/delegations/organise' : undefined}
          participateHref={customerParticipantsEnabled() ? '/account/delegations' : undefined}
        />
        <Suspense fallback={<p role="status">Loading your delegations…</p>}>
          <Delegations />
        </Suspense>
      </div>
    </CustomerShell>
  );
}
