'use client';
// The request Room in customer account v18 (canvas artboards 3 and 25; owner, 29 Nov 2026, relayed via G77: back-arrow
// context links, underlined tabs, the Details and changes cards). Plain parts the Room draws only while
// CORRIDRA_UX_ACCOUNT_V18 is not "false"; the Room itself decides what each one is given. They read nothing and invent
// nothing: every value is passed in from the request's own record.
import Link from 'next/link';
import { useRef, type ReactNode } from 'react';
import { displayMoney } from '@corridra/domain/locale';
import { CorridraIcon } from '../../../../components/corridra-icon';
import { Place } from '../../../../components/ux/flag';
import { localeMeta, type Locale } from '../../../../lib/i18n/locales';
import { nextTabIndex } from '../../../../lib/ux/sub-tabs';
import { requestFacts } from '../../request-words';
import { StoredRoute } from '../../move/move-v18';
import './room-v18.css';

/** The line above the title: a way back to My Work, then the business and the reference when the person's list gave them. */
export function RoomContext({ business, reference }: { business?: string; reference?: string }) {
  return (
    <p className="room18-context" lang="en" dir="ltr">
      <Link prefetch={false} className="room18-back" href="/account?view=work">
        <CorridraIcon name="arrow" />
        My Work
      </Link>
      {business ? (
        <>
          {' · '}
          <span dir="auto">{business}</span>
        </>
      ) : null}
      {reference ? (
        <>
          {' · '}
          <span data-request-reference>{reference}</span>
        </>
      ) : null}
    </p>
  );
}

export type RoomTab = { id: string; label: string; lang?: string };

/** The tab a key moves to (arrows, Home and End; the arrows mirror in a right to left page), or null for any other key. */
export function roomTabAfterKey(
  ids: readonly string[],
  current: string,
  key: string,
  rtl: boolean,
): string | null {
  const next = nextTabIndex(ids.length, Math.max(ids.indexOf(current), 0), key, rtl);
  return next === null ? null : (ids[next] ?? null);
}

/**
 * The views of one request as an underlined text tab row (the same look as My Work's tabs). Real tab semantics: one tab
 * is selected, the others are reached with the arrow keys, Home and End (mirrored in a right to left page), and the one
 * panel the Room draws is named by the selected tab.
 */
export function RoomTabs({
  tabs,
  current,
  locale,
  label,
  idBase,
  onSelect,
}: {
  tabs: readonly RoomTab[];
  current: string;
  locale: Locale;
  label: string;
  /** The ids the row and the Room's one panel share: a tab is `${idBase}-${tab}`, the panel `${idBase}-panel`. */
  idBase: string;
  onSelect: (id: string) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const rtl = localeMeta[locale].dir === 'rtl';
  return (
    <div
      ref={list}
      className="room18-tabs"
      role="tablist"
      aria-label={label}
      onKeyDown={(event) => {
        const id = roomTabAfterKey(
          tabs.map((tab) => tab.id),
          current,
          event.key,
          rtl,
        );
        if (id === null || event.altKey || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        onSelect(id);
        list.current?.querySelector<HTMLElement>(`[data-tab="${id}"]`)?.focus();
      }}
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          id={`${idBase}-${tab.id}`}
          type="button"
          role="tab"
          className="room18-tab"
          data-tab={tab.id}
          aria-selected={tab.id === current}
          aria-controls={`${idBase}-panel`}
          tabIndex={tab.id === current ? 0 : -1}
          onClick={() => onSelect(tab.id)}
        >
          {/* An English word until native review (D16), marked so it is read as English. */}
          <span lang={tab.lang}>{tab.label}</span>
        </button>
      ))}
    </div>
  );
}

/** The base of the ids a tab row and its panel share, from a React id. */
export function roomTabBase(raw: string) {
  return `room18-tab-${raw.replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

type Original = Record<string, unknown>;
// Facts the route already says (company country, market), left out of the rows when the route is drawn.
const routeKeys = new Set([
  'market',
  'marketCode',
  'companyCountry',
  'experience.companyCountry',
  'experience.marketCode',
]);

/**
 * Details and changes (canvas artboard 3): two cards. "Your answers · as sent" holds every answer the original request
 * really holds, in the customer's own words; "History" holds the one row that is true, the original as sent. Changing
 * answers and a version history are not available yet, and the page says so instead of offering a control.
 */
export function RoomDetails({
  original,
  route,
  sent,
  requestHref,
  requestLink,
  budget,
}: {
  original: Original | null;
  route: { from: string; to: string } | null;
  /** The date the request was sent, already written for the reader. */
  sent: string | null;
  requestHref: string;
  requestLink: string;
  /** The original budget as sent, in its own currency. */
  budget: { minor: string; currency: string; basis?: string } | null;
}) {
  const goal = typeof original?.objective === 'string' ? original.objective.trim() : '';
  const facts = original ? requestFacts(original).flatMap((group) => group.rows) : [];
  const rows = facts.filter((row) => row.key !== 'objective' && !(route && routeKeys.has(row.key)));
  const note = (
    <p className="room-note" lang="en">
      Changing your answers and a version history are not available yet. Your original is kept as
      sent.
    </p>
  );
  const cell = (row: (typeof rows)[number]): ReactNode =>
    Array.isArray(row.value) ? (
      <ul>
        {row.value.map((entry, index) => (
          <li key={index}>{row.place ? <Place value={entry} /> : entry}</li>
        ))}
      </ul>
    ) : row.place ? (
      <Place value={row.value} />
    ) : (
      row.value
    );
  return (
    <div className="room18-cards" aria-label="Details and changes">
      <section className="room18-card" aria-labelledby="room18-answers">
        <h3 id="room18-answers" lang="en">
          Your answers · as sent
        </h3>
        <dl className="room18-pairs" lang="en" dir="ltr">
          <div>
            <dt>Goal</dt>
            <dd dir="auto">{goal || 'Not provided'}</dd>
          </div>
          {route ? (
            <div>
              <dt>Route</dt>
              <dd>
                <StoredRoute route={route} />
              </dd>
            </div>
          ) : null}
          {rows.map((row) => (
            <div key={row.key}>
              <dt>{row.label}</dt>
              <dd dir="auto">{cell(row)}</dd>
            </div>
          ))}
          {budget ? (
            <div>
              <dt>Budget</dt>
              <dd>
                {displayMoney(budget.minor, budget.currency)}
                {budget.basis ? ` (${budget.basis})` : ''}
              </dd>
            </div>
          ) : null}
        </dl>
        <Link prefetch={false} className="text-link" href={requestHref}>
          {requestLink}
        </Link>
      </section>
      <section className="room18-card" aria-labelledby="room18-history">
        <h3 id="room18-history" lang="en">
          History
        </h3>
        {sent ? (
          <dl className="room18-pairs" lang="en" dir="ltr">
            <div>
              <dt>Sent · {sent}</dt>
              <dd>Original request, kept as sent</dd>
            </div>
          </dl>
        ) : null}
        {note}
      </section>
    </div>
  );
}

/**
 * The one panel of the Room's tabs: it holds whatever the selected view draws and is named by the selected tab. Where the
 * tabs are not drawn (`on` false) it adds nothing, so the Room is exactly as it was.
 */
export function RoomPanel({
  on,
  idBase,
  tab,
  children,
}: {
  on: boolean;
  idBase: string;
  tab: string;
  children: ReactNode;
}) {
  if (!on) return <>{children}</>;
  return (
    <div
      role="tabpanel"
      id={`${idBase}-panel`}
      className="room18-panel"
      aria-labelledby={`${idBase}-${tab}`}
    >
      {children}
    </div>
  );
}
