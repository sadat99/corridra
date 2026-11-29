// The three cards of the Delegations hub (customer account v18, canvas artboard 6): organise one, take part in one, or ask
// Corridra to run one. Organise and Participate open the pages that exist; a page that is switched off keeps the words
// "Coming soon" instead of a link. Request assistance opens the page that explains the steps and says plainly that
// sending the request is not available yet (ADR-096), never a link that does nothing. The words are English until native
// review (D16), so each is marked lang="en"; the catalogue keeps its earlier values (the English freeze).
import Link from 'next/link';
import { AccountWord } from '../../../components/ux/account-word';
import './delegation-hub.css';

type Card = {
  title: string;
  words: string;
  action: string;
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
      title: 'Organise a delegation',
      words:
        'Invite companies, confirm places, set fees, plan the days and report. Owners and admins of a business.',
      action: 'Organise',
      href: organiseHref,
      primary: true,
    },
    {
      title: 'Participate in a delegation',
      words:
        'Apply, confirm your place, declare payment and see results. Open to anyone with the invitation or public page.',
      action: 'Join or Continue',
      href: participateHref,
    },
    {
      title: 'Ask Corridra to run one',
      words: 'A managed delegation request with a Corridra team, like any other request.',
      action: 'Request Assistance',
      href: '/account/delegations/assist',
    },
  ];
  return (
    <ul className="deleg18-cards">
      {cards.map((card) => (
        <li key={card.title} className="deleg18-card">
          <h2 lang="en">{card.title}</h2>
          <p lang="en">{card.words}</p>
          {card.href ? (
            <Link
              prefetch={false}
              className={
                card.primary ? 'button deleg18-btn' : 'button button-secondary deleg18-btn'
              }
              href={card.href}
              lang="en"
            >
              {card.action}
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
