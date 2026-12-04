// The request Room in customer account v18 (canvas artboards "Request room", owner, 3 Dec 2026: "whatever you've shown me,
// it has to be exactly that"): the way back, the four views as links, the one next-step band and the Details answers.
// Plain parts the Room draws only while CORRIDRA_UX_ACCOUNT_V18 is not "false"; the Room itself decides what each one is
// given. They read nothing and invent nothing: every value is passed in from the request's own record.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { displayMoney } from '@corridra/domain/locale';
import { CorridraIcon } from '../../../../components/corridra-icon';
import { Place } from '../../../../components/ux/flag';
import { v18RoomWords } from '../../../../lib/ux/account-v18-words';
import { roomTabHref, roomTabIds, type RoomTabId } from '../../../../lib/ux/room-tabs';
import { requestFacts } from '../../request-words';
import { StoredRoute } from '../../move/move-v18';
import './room-v18.css';

/** The line above the title: one way back to My Work. */
export function RoomCrumb() {
  return (
    <p className="room18-context" lang="en" dir="ltr">
      <Link prefetch={false} className="room18-back" href="/account?view=work">
        <CorridraIcon name="arrow" />
        My Work
      </Link>
    </p>
  );
}

/**
 * The four views of one request as links (`?tab=`), in a navigation landmark: the current one says so with
 * `aria-current="page"`. They are links, so the address, Back and a new tab all work; there is no tab widget to learn.
 */
export function RoomTabLinks({ requestId, current }: { requestId: string; current: RoomTabId }) {
  return (
    <nav className="room18-tabs" aria-label={v18RoomWords.navLabel} lang="en">
      {roomTabIds.map((id) => (
        <Link
          key={id}
          prefetch={false}
          className="room18-tab"
          href={roomTabHref(requestId, id)}
          aria-current={id === current ? 'page' : undefined}
        >
          {v18RoomWords.tabs[id]}
        </Link>
      ))}
    </nav>
  );
}

export type RoomBandTone = 'dark' | 'light' | 'grey';

/**
 * The one next step of a request: an eyebrow, a headline, one sentence and at most one action. The band is a section
 * named by its headline. Its tone only changes colour (dark: nothing for the person to do, light: a report to review,
 * grey: withdrawn); the words always say the same thing.
 */
export function RoomBand({
  tone,
  eyebrow,
  title,
  body,
  id,
  children,
}: {
  tone: RoomBandTone;
  eyebrow: string;
  title: string;
  body: string;
  /** A stable id for the headline, so the section is named by it. */
  id: string;
  children?: ReactNode;
}) {
  return (
    <section className="room18-band" data-tone={tone} aria-labelledby={id} lang="en">
      <div className="room18-band-words">
        <small>{eyebrow}</small>
        <h2 id={id}>{title}</h2>
        <p>{body}</p>
      </div>
      {children ? <div className="room18-band-action">{children}</div> : null}
    </section>
  );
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
 * "Your answers, as sent" (canvas): every answer the original request really holds, in the customer's own words, and the
 * business it was sent for. Changing answers is not offered and the page does not pretend it is.
 */
export function RoomAnswers({
  original,
  route,
  business,
  budget,
}: {
  original: Original | null;
  route: { from: string; to: string } | null;
  /** The business the request belongs to, from the person's own list, when it gave one. */
  business?: string;
  /** The original budget as sent, in its own currency. */
  budget: { minor: string; currency: string; basis?: string } | null;
}) {
  const words = v18RoomWords.details;
  const goal = typeof original?.objective === 'string' ? original.objective.trim() : '';
  const facts = original ? requestFacts(original).flatMap((group) => group.rows) : [];
  const rows = facts.filter((row) => row.key !== 'objective' && !(route && routeKeys.has(row.key)));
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
    <section className="room18-card" aria-labelledby="room18-answers">
      <h3 id="room18-answers" lang="en">
        {words.answers}
      </h3>
      <dl className="room18-pairs" lang="en" dir="ltr">
        <div>
          <dt>Goal</dt>
          <dd dir="auto">{goal || words.notProvided}</dd>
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
        {business ? (
          <div>
            <dt>{words.business}</dt>
            <dd dir="auto">{business}</dd>
          </div>
        ) : null}
      </dl>
      <p className="room-note" lang="en">
        {words.kept}
      </p>
    </section>
  );
}
