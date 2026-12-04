// RETAINED, NOT DRAWN (3 Dec 2026): the Delegations page is now two tab links and one card per delegation. This file only
// keeps the nine `home.v44.acct.del.*` catalogue keys in use until the language freeze procedure retires them.
// The three cards of the Delegations hub (customer account v18, canvas artboard 6): organise one, take part in one, or ask
// Corridra to run one. Organise and Participate open the pages that exist; a page that is switched off keeps the words
// "Coming soon" instead of a link. Request assistance opens the page that explains the steps and says plainly that
// sending the request is not available yet (ADR-096), never a link that does nothing. The words are catalogue keys with
// English values until native review (D16).
import Link from 'next/link';
import { AccountWord } from '../../../components/ux/account-word';
import type { MessageKey } from '../../../lib/i18n/messages';
import './delegation-hub.css';

type Card = {
  title: MessageKey;
  words: MessageKey;
  action: MessageKey;
  /** Absent when the page behind the card is switched off. */
  href?: string;
  primary?: boolean;
};

export function DelegationCards({
  organiseHref,
  participateHref,
}: {
  organiseHref?: string;
  participateHref?: string;
}) {
  const cards: Card[] = [
    {
      title: 'home.v44.acct.del.organise',
      words: 'home.v44.acct.del.organise.note',
      action: 'home.v44.acct.del.organise.open',
      href: organiseHref,
      primary: true,
    },
    {
      title: 'home.v44.acct.del.participate',
      words: 'home.v44.acct.del.participate.note',
      action: 'home.v44.acct.del.participate.open',
      href: participateHref,
    },
    {
      title: 'home.v44.acct.del.run',
      words: 'home.v44.acct.del.run.note',
      action: 'home.v44.acct.del.run.open',
      href: '/account/delegations/assist',
    },
  ];
  return (
    <ul className="deleg18-cards">
      {cards.map((card) => (
        <li key={card.title} className="deleg18-card">
          <h2>
            <AccountWord k={card.title} />
          </h2>
          <p>
            <AccountWord k={card.words} />
          </p>
          {card.href ? (
            <Link
              prefetch={false}
              className={
                card.primary ? 'button deleg18-btn' : 'button button-secondary deleg18-btn'
              }
              href={card.href}
            >
              <AccountWord k={card.action} />
            </Link>
          ) : (
            <p className="deleg18-soon">
              <AccountWord k="home.v44.acct.soon" />
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
