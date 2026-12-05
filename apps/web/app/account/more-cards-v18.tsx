'use client';
// More in customer account v18 (canvas, 5 Dec 2026): Your business, You, Preferences, Privacy and data and Help as cards of
// rows (icon, label, quiet value, chevron), then Sign Out as its own card. Every row opens a page that exists; a row whose
// page is off is not drawn. You and Privacy and data also hold the blocks the page gives (the profile with its edit rows,
// this device, closing the account). Owner, 5 Dec 2026: nothing is listed twice, and Stronger Colours and Less Movement are
// gone. English words: the page is shown in English until each language has a native review.
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { CorridraIcon } from '../../components/corridra-icon';
import { useLanguage } from '../../components/language-provider';
import { useSignOut } from '../../components/use-sign-out';
import { TextSizeRow } from '../../components/ux/comfort-controls';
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

/** Text Size: a choice kept in this browser, drawn by its own control. */
function ReadingRow() {
  return (
    <li className="more18-reading">
      <TextSizeRow label="Text Size" variant="page" />
    </li>
  );
}

function LinkRow({ row }: { row: Extract<MoreRow, { kind: 'link' }> }) {
  return (
    <li className={row.railHidden ? 'more18-railhidden' : undefined}>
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
  'Report a Problem': 'alert',
  'Corridra Website': 'open',
};
/** The footer carries these two, so Help does not list them again. */
const helpLeftOut = new Set(['How We Label Facts', 'Privacy Notice']);
function HelpRows({
  whatsappHref,
  before,
}: {
  whatsappHref?: string;
  /** Rows of the model that sit before the website row (All Tools). */
  before: readonly MoreRow[];
}) {
  const entries = useCustomerHelpGroups(whatsappHref)
    .flatMap((group) => group.items)
    .filter((entry) => entry.kind === 'link' || entry.kind === 'soon' || entry.kind === 'external')
    .filter((entry) => !helpLeftOut.has(entry.label));
  const site = entries.filter((entry) => entry.label === 'Corridra Website');
  const rest = entries.filter((entry) => entry.label !== 'Corridra Website');
  return (
    <>
      {[...rest, 'tools' as const, ...site].map((entry) => {
        if (entry === 'tools')
          return before.map((row) =>
            row.kind === 'link' ? <LinkRow key={row.id} row={row} /> : null,
          );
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

function Rows({ group }: { group: MoreGroup }) {
  return (
    <>
      {group.rows.map((row) =>
        row.kind === 'link' ? (
          <LinkRow key={row.id} row={row} />
        ) : row.kind === 'language' ? (
          <LanguageRow key={row.id} row={row} />
        ) : (
          <ReadingRow key={row.id} />
        ),
      )}
    </>
  );
}

export function MoreCards({
  groups,
  whatsappHref,
  youBlock,
  privacyBlock,
}: {
  groups: readonly MoreGroup[];
  /** The support WhatsApp link, when the owner has set a number; the help rows use it. */
  whatsappHref?: string;
  /** The profile card of You: the name, the verified email, About you, Interests and How to reach you. */
  youBlock?: ReactNode;
  /** The blocks of Privacy and data: this device, closing the account, erasure and the export note. */
  privacyBlock?: ReactNode;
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
              {group.id === 'you' && youBlock ? <li className="more18-slot">{youBlock}</li> : null}
              {group.id === 'help' ? (
                <HelpRows whatsappHref={whatsappHref} before={group.rows} />
              ) : (
                <Rows group={group} />
              )}
              {group.id === 'privacy' && privacyBlock ? (
                <li className="more18-slot">{privacyBlock}</li>
              ) : null}
            </ul>
            {group.id === 'you' ? (
              <p className="more18-note" lang="en">
                {words.youNote}
              </p>
            ) : null}
          </section>
        ))}
      </nav>
      <SignOutCard />
      <p className="more18-note" lang="en">
        {words.footerNote}
      </p>
    </div>
  );
}
