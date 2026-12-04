'use client';

import Link from 'next/link';
import type { DeliveryReport } from '@corridra/delivery/report';
import { FactLabel, factLabels } from '../../../../components/fact-label';
import { v18RoomWords } from '../../../../lib/ux/account-v18-words';
import { formatDate, formatDateTime } from '../../../../lib/ux/format';
import { roomTabHref } from '../../../../lib/ux/room-tabs';
import { isChangedMeeting, type TripMeeting } from '../../../../lib/trip';
import { factNameFor } from '../../../../lib/quote-cards';
import type { Locale } from '../../../../lib/i18n/locales';
import { TripListV18 } from './trip-list-v18';

type Mission = DeliveryReport['missions'][number];
type Company = NonNullable<Mission['experience']>['shortlist'][number];

const evidenceNames = ['Evidence available', 'Verified'];
/** How many of the companies in the report have evidence or a check behind them, from the report's own labels. */
export const withEvidence = (companies: readonly Company[]) =>
  companies.filter((company) => evidenceNames.includes(factNameFor(company.verification) ?? ''))
    .length;

/** The meetings a company proposed that still wait for an answer and have a time to show. */
export const proposedMeetings = (itinerary: readonly TripMeeting[]) =>
  itinerary.filter(
    (item) => item.status === 'PROPOSED' && !isChangedMeeting(item) && item.startsAt,
  );

/**
 * "What happens next" (canvas): the three steps. The first is marked as where the request is only for a request just
 * received; a request further along is not claimed to be at the first step.
 */
export function RoomSteps({ received }: { received: boolean }) {
  const copy = v18RoomWords.steps;
  const rows = [copy.review, copy.report, copy.decide];
  return (
    <section className="room18-card" aria-labelledby="room18-steps" lang="en">
      <h3 id="room18-steps">{copy.heading}</h3>
      <ol className="room18-steps">
        {rows.map((row, index) => (
          <li key={row.title} aria-current={received && index === 0 ? 'step' : undefined}>
            <span className="room18-step-n" aria-hidden="true">
              {index + 1}
            </span>
            <span>
              <b>{row.title}</b>
              {index === 0 && !received ? null : <span>{row.hint}</span>}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** A meeting a company proposed (canvas): who, when and where, read only. The answer is the team's today. */
export function RoomProposal({ meeting, requestId }: { meeting: TripMeeting; requestId: string }) {
  const copy = v18RoomWords.meeting;
  return (
    <section className="room18-card" aria-labelledby="room18-proposal" lang="en">
      <h3 id="room18-proposal">{copy.proposed}</h3>
      <div className="room18-help-words">
        <b dir="auto">{copy.wantsToMeet(meeting.label)}</b>
        <p className="room-note">
          {meeting.startsAt
            ? formatDateTime(meeting.startsAt, { timeZone: meeting.timezone ?? 'UTC' })
            : ''}
          {meeting.location ? ` · ${meeting.location}` : ''}
        </p>
      </div>
      <Link
        prefetch={false}
        className="button button-secondary"
        href={roomTabHref(requestId, 'results')}
      >
        {copy.seeAll}
      </Link>
    </section>
  );
}

/** "In the report": real counts only, from the delivered report. */
export function RoomInReport({
  companies,
  noun,
  delivered,
}: {
  companies: readonly Company[];
  noun: 'Buyers' | 'Suppliers';
  /** When the team reviewed the report, as the report states it. */
  delivered: string | null;
}) {
  const copy = v18RoomWords.inReport;
  return (
    <section className="room18-card" aria-labelledby="room18-inreport" lang="en">
      <h3 id="room18-inreport">{copy.heading}</h3>
      <dl className="room18-pairs">
        <div>
          <dt>{noun} found</dt>
          <dd>{companies.length}</dd>
        </div>
        <div>
          <dt>{copy.withEvidence}</dt>
          <dd>
            {withEvidence(companies)} of {companies.length}
          </dd>
        </div>
        {delivered ? (
          <div>
            <dt>{copy.delivered}</dt>
            <dd>{formatDate(delivered)}</dd>
          </div>
        ) : null}
      </dl>
    </section>
  );
}

/** Results while there is no report to show: one sentence says why, in the canvas's words. */
export function RoomResultsEmpty() {
  const copy = v18RoomWords.results;
  return (
    <section className="room18-card room18-empty" aria-labelledby="room18-empty" lang="en">
      <h3 id="room18-empty">{copy.emptyTitle}</h3>
      <p className="room-note">{copy.emptyBody}</p>
    </section>
  );
}

/** The companies of the report with how each is known, and what each label means behind a disclosure. */
export function RoomResultsList({
  companies,
  noun,
  itinerary,
  locale,
  meetingNoun,
}: {
  companies: readonly Company[];
  noun: 'Buyers' | 'Suppliers';
  itinerary: readonly TripMeeting[];
  locale: Locale;
  meetingNoun: 'Visit' | 'Meeting';
}) {
  const copy = v18RoomWords.results;
  return (
    <div className="room18-stack" lang="en">
      <section className="room18-card" aria-labelledby="room18-companies">
        <h3 id="room18-companies">{noun}</h3>
        <details className="room18-legend">
          <summary>{copy.legend}</summary>
          <ul>
            {factLabels.slice(0, 3).map((fact) => (
              <li key={fact.label}>
                <FactLabel label={fact.label} /> <span>{fact.line}</span>
              </li>
            ))}
          </ul>
        </details>
        {companies.length === 0 ? (
          <p className="room-note">{copy.none}</p>
        ) : (
          <ul className="room18-rows">
            {companies.map((company) => {
              const name = factNameFor(company.verification);
              return (
                <li key={company.id}>
                  <span>
                    <b dir="auto">{company.company}</b>
                    <span dir="auto">{company.fit || company.country}</span>
                  </span>
                  {name ? <FactLabel label={name} /> : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {itinerary.length > 0 ? (
        <TripListV18 itinerary={itinerary} locale={locale} noun={meetingNoun} helpHref={null} />
      ) : null}
    </div>
  );
}
