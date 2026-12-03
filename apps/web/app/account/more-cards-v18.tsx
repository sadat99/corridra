'use client';
// More in customer account v18 (canvas artboard 11): six whole-card links in a grid, each with a title and one line. Every
// card opens a page that exists; a card whose page is switched off is not drawn, never a link that goes nowhere. Language
// and Reading cannot be one link (the language sheet and the text size are controls), so it carries those two controls.
// The lines are plain English written for this page and say only what the page behind them holds.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useLanguage } from '../../components/language-provider';
import { ContrastRow, LessMovementRow, TextSizeRow } from '../../components/ux/comfort-controls';
import { LanguageButton } from '../../components/ux/language-sheet';
import { useCustomerHelpGroups } from '../../components/ux/utility-menus';
import type { MoreCardData } from '../../lib/ux/more-cards';
import './more-v18.css';

function LanguageReadingCard({ title }: { title: string }) {
  const { offered } = useLanguage();
  const several = offered.length > 1;
  return (
    <li className="more18-card more18-controls">
      <strong className="more18-title" lang="en">
        {title}
      </strong>
      <span className="more18-line" lang="en">
        {several
          ? 'Choose the language, the text size, the colours and the movement.'
          : 'Choose the text size, the colours and the movement.'}
      </span>
      {several ? <LanguageButton className="button button-secondary more18-btn" showName /> : null}
      <TextSizeRow label="Text Size" variant="page" />
      <ContrastRow label="Stronger Colours" variant="page" />
      <LessMovementRow label="Less Movement" variant="page" />
    </li>
  );
}

/**
 * The person's unread notifications, from the same count the header bell used to show (`/api/customer-inbox?count=1`).
 * Null until it is read, and when the inbox is off or cannot be read: no number is ever invented.
 */
function useUnreadCount(): number | null {
  const [unread, setUnread] = useState<number | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/customer-inbox?count=1', { cache: 'no-store', signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { unread?: unknown } | null) => {
        if (!controller.signal.aborted && typeof body?.unread === 'number') setUnread(body.unread);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);
  return unread;
}

function UnreadBadge() {
  const unread = useUnreadCount();
  if (!unread) return null;
  return (
    <span className="more18-badge" lang="en">
      {unread > 9 ? '9+' : unread}
      <span className="sr-only"> unread</span>
    </span>
  );
}

/**
 * What the Help menu in the header offered, now on the page: See How It Works, Chat on WhatsApp, How We Label Facts and
 * Report a Problem, then the website and privacy notice. The rows come from the one help model (useCustomerHelpGroups), so
 * a row that is not available is plain text with Coming soon, never a link that goes nowhere.
 */
function HelpLinks({ whatsappHref }: { whatsappHref?: string }) {
  const groups = useCustomerHelpGroups(whatsappHref).filter((group) =>
    group.items.every(
      (entry) => entry.kind === 'link' || entry.kind === 'soon' || entry.kind === 'external',
    ),
  );
  return (
    <>
      {groups.map((group) => (
        <ul
          key={group.label}
          className="more18-cards more18-help"
          aria-label={group.label}
          lang="en"
        >
          {group.items.map((entry) => (
            <li key={entry.label}>
              {entry.kind === 'link' ? (
                <Link prefetch={false} className="more18-card" href={entry.href}>
                  <strong className="more18-title">{entry.label}</strong>
                </Link>
              ) : entry.kind === 'external' ? (
                <a
                  className="more18-card"
                  href={entry.href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <strong className="more18-title">{entry.label}</strong>
                  <span className="sr-only"> (opens WhatsApp outside Corridra, in a new tab)</span>
                </a>
              ) : (
                <span className="more18-card more18-soon">
                  <strong className="more18-title">{entry.label}</strong>
                  <span className="more18-line">Coming soon</span>
                </span>
              )}
            </li>
          ))}
        </ul>
      ))}
    </>
  );
}

/** A Business link kept under More on phones (the phone bar has no room for it); the sidebar lists it from 1024 px. */
export type MoreBusinessLink = { key: string; label: string; href: string };

export function MoreCards({
  cards,
  businessLinks = [],
  whatsappHref,
}: {
  cards: readonly MoreCardData[];
  /** Phones only, while the phone bar replaces the drawer: My Businesses and Plan and Invoices. */
  businessLinks?: readonly MoreBusinessLink[];
  /** The support WhatsApp link, when the owner has set a number; the help rows use it. */
  whatsappHref?: string;
}) {
  return (
    <div className="more18">
      <nav aria-label="More">
        <ul className="more18-cards">
          {cards.map((card) =>
            'href' in card ? (
              <li key={card.id}>
                <Link prefetch={false} className="more18-card" href={card.href} lang="en">
                  <strong className="more18-title">
                    {card.title}
                    {card.id === 'notifications' ? <UnreadBadge /> : null}
                  </strong>
                  <span className="more18-line">{card.line}</span>
                </Link>
              </li>
            ) : (
              <LanguageReadingCard key={card.id} title={card.title} />
            ),
          )}
        </ul>
        <HelpLinks whatsappHref={whatsappHref} />
        {businessLinks.length ? (
          <ul className="more18-cards more18-business" aria-label="Business">
            {businessLinks.map((link) => (
              <li key={link.key}>
                <Link prefetch={false} className="more18-card" href={link.href} lang="en">
                  <strong className="more18-title">{link.label}</strong>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </nav>
    </div>
  );
}
