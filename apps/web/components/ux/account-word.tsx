'use client';
// Words of the account v18 pages (My Businesses, Delegations) from the catalogue. Each language shows the English until
// its native review is done, and a word shown in English inside another language is marked lang="en".
import type { ReactNode } from 'react';
import { useMarkedWord } from './marked-word';
import { useT } from '../language-provider';
import type { MessageKey } from '../../lib/i18n/messages';

export function AccountWord({ k }: { k: MessageKey }) {
  const word = useMarkedWord();
  return <>{word(k)}</>;
}

/** A list region whose accessible name is a catalogue word. */
export function AccountSection({
  k,
  className,
  children,
}: {
  k: MessageKey;
  className?: string;
  children: ReactNode;
}) {
  const t = useT();
  return (
    <section className={className} aria-label={t(k)}>
      {children}
    </section>
  );
}
