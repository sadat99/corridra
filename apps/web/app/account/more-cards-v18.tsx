'use client';
// More in customer account v18 (canvas, 3 Dec 2026): Business, Account and Help as cards of 60 px rows (icon, label, quiet
// value, chevron), then a Sign Out card in the danger colour. Every row opens a page that exists; a row whose page is off is
// not drawn, never a link that goes nowhere. Language and the three reading choices are controls, so they sit in their
// rows as controls. Everything the removed bell, Help menu and language menu offered is here: Notifications with its
// unread count and Language in Account, the help rows (How It Works, WhatsApp, How We Label Facts, Report a Problem, the
// privacy notice) in Help. English words: the page is shown in English until each language has a native review.
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { CorridraIcon } from '../../components/corridra-icon';
import { useLanguage } from '../../components/language-provider';
import { useSignOut } from '../../components/use-sign-out';
import { ContrastRow, LessMovementRow, TextSizeRow } from '../../components/ux/comfort-controls';
import { LanguageButton } from '../../components/ux/language-sheet';
import { useCustomerHelpGroups } from '../../components/ux/utility-menus';
import { localeMeta } from '../../lib/i18n/locales';
import { v18MoreWords as words } from '../../lib/ux/account-v18-words';
import type { MoreGroup, MoreRow } from '../../lib/ux/more-cards';
import './more-v18.css';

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
      <span className="sr-only">{words.unreadSuffix}</span>
    </span>
  );
}

/** The inside of a row: icon, label, then whatever sits at its right. */
function RowFace({
  icon,
  label,
  value,
  badge,
  chevron = true,
}: {
  icon: string;
  label: string;
  value?: string;
  badge?: ReactNode;
  chevron?: boolean;
}) {
  return (
    <>
      <CorridraIcon name={icon} className="more18-icon" />
      <span className="more18-label">{label}</span>
      {value ? <span className="more18-value">{value}</span> : null}
      {badge}
      {chevron ? <CorridraIcon name="chevron" className="more18-chev" /> : null}
    </>
  );
}

function LanguageRow({ row }: { row: Extract<MoreRow, { kind: 'language' }> }) {
  const { locale, offered } = useLanguage();
  return (
    <li className="more18-row more18-static" lang="en">
      <CorridraIcon name={row.icon} className="more18-icon" />
      <span className="more18-label">{row.label}</span>
      {offered.length > 1 ? (
        <LanguageButton className="more18-lang" showName />
      ) : (
        <span className="more18-value" lang={localeMeta[locale].html}>
          {localeMeta[locale].name}
        </span>
      )}
    </li>
  );
}

/** Text Size, Stronger Colours and Less Movement: choices kept in this browser, drawn by their own controls. */
function ReadingRow() {
  return (
    <li className="more18-reading">
      <TextSizeRow label="Text Size" variant="page" />
      <ContrastRow label="Stronger Colours" variant="page" />
      <LessMovementRow label="Less Movement" variant="page" />
    </li>
  );
}

function LinkRow({ row }: { row: Extract<MoreRow, { kind: 'link' }> }) {
  return (
    <li>
      <Link prefetch={false} className="more18-row" href={row.href} lang="en">
        <RowFace
          icon={row.icon}
          label={row.label}
          value={row.value}
          badge={row.unread ? <UnreadBadge /> : undefined}
        />
      </Link>
    </li>
  );
}

/**
 * What the Help menu in the header offered, now rows of the Help group. The rows come from the one help model
 * (useCustomerHelpGroups), so a row that is not available is plain text with Coming soon, never a link that goes nowhere.
 * The sheet's reading controls are in Account, so only links, external links and Coming soon rows are taken here.
 */
const helpLabels: Record<string, string> = {
  'Chat on WhatsApp': words.whatsapp,
  'Privacy Notice': words.privacy,
};
const helpIcons: Record<string, string> = {
  'See How It Works': 'help',
  'Chat on WhatsApp': 'help',
  'How We Label Facts': 'shield',
  'Report a Problem': 'alert',
  'Corridra Website': 'open',
  'Privacy Notice': 'lock',
};
function HelpRows({ whatsappHref }: { whatsappHref?: string }) {
  const entries = useCustomerHelpGroups(whatsappHref)
    .flatMap((group) => group.items)
    .filter((entry) => entry.kind === 'link' || entry.kind === 'soon' || entry.kind === 'external');
  return (
    <>
      {entries.map((entry) => {
        const label = helpLabels[entry.label] ?? entry.label;
        const icon = helpIcons[entry.label] ?? 'help';
        return (
          <li key={entry.label}>
            {entry.kind === 'link' ? (
              <Link prefetch={false} className="more18-row" href={entry.href} lang="en">
                <RowFace icon={icon} label={label} />
              </Link>
            ) : entry.kind === 'external' ? (
              <a
                className="more18-row"
                href={entry.href}
                target="_blank"
                rel="noopener noreferrer"
                lang="en"
              >
                <RowFace icon={icon} label={label} />
                <span className="sr-only"> (opens outside Corridra, in a new tab)</span>
              </a>
            ) : (
              <span className="more18-row more18-soon" lang="en">
                <RowFace icon={icon} label={label} value={words.comingSoon} chevron={false} />
              </span>
            )}
          </li>
        );
      })}
    </>
  );
}

/** Sign Out: its own card, in the danger colour. The same sign-out as the header menu and the settings below. */
function SignOutCard() {
  const { busy, message, signOut } = useSignOut();
  return (
    <section className="more18-group more18-signout" aria-label={words.signOut}>
      <ul className="more18-rows">
        <li>
          <button type="button" className="more18-row" disabled={busy} onClick={signOut} lang="en">
            <CorridraIcon name="exit" className="more18-icon" />
            <span className="more18-label">{busy ? 'Signing Out…' : words.signOut}</span>
          </button>
        </li>
      </ul>
      {message ? (
        <p role="alert" className="more18-error" lang="en">
          {message}
        </p>
      ) : null}
    </section>
  );
}

export function MoreCards({
  groups,
  whatsappHref,
}: {
  groups: readonly MoreGroup[];
  /** The support WhatsApp link, when the owner has set a number; the help rows use it. */
  whatsappHref?: string;
}) {
  return (
    <div className="more18">
      <nav aria-label="More">
        {groups.map((group) => (
          <section key={group.id} className="more18-group" aria-labelledby={`more18-${group.id}`}>
            <h2 id={`more18-${group.id}`} className="more18-h2" lang="en">
              {group.title}
            </h2>
            <ul className="more18-rows">
              {group.rows.map((row) =>
                row.kind === 'link' ? (
                  <LinkRow key={row.id} row={row} />
                ) : row.kind === 'language' ? (
                  <LanguageRow key={row.id} row={row} />
                ) : (
                  <ReadingRow key={row.id} />
                ),
              )}
              {group.id === 'help' ? <HelpRows whatsappHref={whatsappHref} /> : null}
            </ul>
          </section>
        ))}
      </nav>
      <SignOutCard />
    </div>
  );
}
