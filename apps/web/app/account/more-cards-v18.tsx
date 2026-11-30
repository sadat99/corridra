'use client';
// More in customer account v18 (canvas artboard 11): six whole-card links in a grid, each with a title and one line. Every
// card opens a page that exists; a card whose page is switched off is not drawn, never a link that goes nowhere. Language
// and Reading cannot be one link (the language sheet and the text size are controls), so it carries those two controls.
// The lines are plain English written for this page and say only what the page behind them holds.
import Link from 'next/link';
import { useLanguage } from '../../components/language-provider';
import { TextSizeRow } from '../../components/ux/comfort-controls';
import { LanguageButton } from '../../components/ux/language-sheet';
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
        {several ? 'Choose the language and the text size.' : 'Choose the text size.'}
      </span>
      {several ? <LanguageButton className="button button-secondary more18-btn" showName /> : null}
      <TextSizeRow label="Text Size" variant="page" />
    </li>
  );
}

/** A Business link kept under More on phones (the phone bar has no room for it); the sidebar lists it from 1024 px. */
export type MoreBusinessLink = { key: string; label: string; href: string };

export function MoreCards({
  cards,
  businessLinks = [],
}: {
  cards: readonly MoreCardData[];
  /** Phones only, while the phone bar replaces the drawer: My Businesses and Plan and Invoices. */
  businessLinks?: readonly MoreBusinessLink[];
}) {
  return (
    <div className="more18">
      <nav aria-label="More">
        <ul className="more18-cards">
          {cards.map((card) =>
            'href' in card ? (
              <li key={card.id}>
                <Link prefetch={false} className="more18-card" href={card.href} lang="en">
                  <strong className="more18-title">{card.title}</strong>
                  <span className="more18-line">{card.line}</span>
                </Link>
              </li>
            ) : (
              <LanguageReadingCard key={card.id} title={card.title} />
            ),
          )}
        </ul>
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
