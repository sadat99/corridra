import '../../../components/ux/row-list.css';
import '../calm-lists.css';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { customerParticipantsEnabled } from '@corridra/auth/customer-participants';
import { customerProgrammesEnabled } from '@corridra/auth/customer-programmes';
import { AccountSection, AccountWord } from '../../../components/ux/account-word';
import type { MessageKey } from '../../../lib/i18n/messages';
import { CustomerShell } from '../../../components/customer-shell';
import { uxSwitchOn } from '../../../lib/ux-switches';

// The catalogue keys these words use, written whole so the catalogue usage check finds each one.
const WORDS = {
  soon: 'home.v44.acct.soon',
} as const;
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const metadata = {
  title: 'Delegations | Corridra',
  robots: { index: false, follow: false },
};

type Choice = {
  title: MessageKey;
  words: MessageKey;
  href?: string;
  action: MessageKey | null;
  /** Plain words for an action the catalogue has no key for. */
  actionText?: string;
};

/**
 * Delegations (customer account v18): one page for the three things a person does with a delegation. Organise and
 * Participate open the pages that already exist; Ask Corridra to Run One opens Request assistance, which explains
 * the steps and says plainly that sending the request is not available yet (ADR-096), never a link that does nothing.
 */
export default function Page() {
  // Customer account v18 (live by default); set to "false", this page does not exist, as before.
  if (!uxSwitchOn('CORRIDRA_UX_ACCOUNT_V18')) notFound();
  const choices: Choice[] = [
    {
      title: 'home.v44.acct.del.organise',
      words: 'home.v44.acct.del.organise.note',
      href: customerProgrammesEnabled() ? '/account/delegations/organise' : undefined,
      action: 'home.v44.acct.del.organise.open',
    },
    {
      title: 'home.v44.acct.del.participate',
      words: 'home.v44.acct.del.participate.note',
      href: customerParticipantsEnabled() ? '/account/delegations' : undefined,
      action: 'home.v44.acct.del.participate.open',
    },
    {
      title: 'home.v44.acct.del.run',
      words: 'home.v44.acct.del.run.note',
      href: '/account/delegations/assist',
      action: null,
      actionText: 'Read how it works',
    },
  ];
  return (
    <CustomerShell tab="delegations" eyebrow="DELEGATIONS" title="Delegations">
      <AccountSection k="home.v44.nav.delegations" className="ux-rows guide-area">
        <ul>
          {choices.map((choice) => (
            <li key={choice.title} className="ux-row">
              {choice.href ? (
                <Link prefetch={false} className="ux-row-link" href={choice.href}>
                  <span className="ux-row-title">
                    <AccountWord k={choice.title} />
                  </span>
                  <span className="ux-row-cell">
                    <AccountWord k={choice.words} />
                  </span>
                  <span className="ux-row-cell">
                    {choice.action ? (
                      <AccountWord k={choice.action} />
                    ) : (
                      (choice.actionText ?? null)
                    )}
                  </span>
                </Link>
              ) : (
                <div className="ux-row-link" aria-disabled="true">
                  <span className="ux-row-title">
                    <AccountWord k={choice.title} />
                  </span>
                  <span className="ux-row-cell">
                    <AccountWord k={choice.words} />
                  </span>
                  <span className="ux-badge">
                    <AccountWord k={WORDS['soon']} />
                  </span>
                </div>
              )}
            </li>
          ))}
        </ul>
      </AccountSection>
    </CustomerShell>
  );
}
