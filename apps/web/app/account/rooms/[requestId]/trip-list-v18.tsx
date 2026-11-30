'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { meetingStatus } from '@corridra/domain/access';
import { StatusBadge } from '../../../../components/access-state';
import { fill } from '../../../../lib/i18n/fill';
import { localeMeta, type Locale } from '../../../../lib/i18n/locales';
import { translate, type MessageKey } from '../../../../lib/i18n/messages';
import {
  hanLang,
  isChangedMeeting,
  orderTrip,
  statusWords,
  tripFirstShown,
  type TripMeeting,
} from '../../../../lib/trip';
import { formatDateTime } from '../../../../lib/ux/format';
import './room-v18.css';

/**
 * The Meetings view in customer account v18 (canvas artboard 25): one card, "Meetings for this request", with each
 * meeting as label and value pairs (Visit, Status, Where). It shows what the Corridra team reviewed and nothing else,
 * read only, like the list it replaces; nothing is booked here. "Who comes" is not drawn: the meeting record names no
 * attendees. The help link appears only where the page already offers it. It sits inside the report's English region.
 */
export function TripListV18({
  itinerary,
  locale,
  noun,
  helpHref,
}: {
  itinerary: readonly TripMeeting[];
  locale: Locale;
  /** What a meeting of this request is called in the first row: "Visit" for a buying request, "Meeting" otherwise. */
  noun: 'Visit' | 'Meeting';
  /** The existing help link, when service requests are on; left out, no button is drawn. */
  helpHref: string | null;
}) {
  const say = (key: MessageKey) => translate(locale, key);
  const headingId = useId();
  const [expanded, setExpanded] = useState(false);
  const ordered = orderTrip(itinerary);
  const shown = expanded ? ordered : ordered.slice(0, tripFirstShown);
  const time = (iso: string, item: TripMeeting) => (
    <time dateTime={iso} dir="ltr" lang={localeMeta[locale].html}>
      {formatDateTime(iso, { timeZone: item.timezone ?? 'UTC', locale })}
    </time>
  );

  return (
    <>
      <section className="room18-card room18-meetings" aria-labelledby={headingId}>
        <h3 id={headingId}>Meetings for this request</h3>
        {ordered.length === 0 ? (
          <p className="ux-empty">
            No meetings yet. The Corridra team adds them here when they are set up.
          </p>
        ) : (
          <>
            <p className="room-note">{say('room.trip.line')}</p>
            <p className="room-note">
              {ordered.length === 1
                ? say('room.trip.count.one')
                : fill(say('room.trip.count.other'), { count: ordered.length })}
            </p>
            <ol className="room18-meet-list" aria-labelledby={headingId}>
              {shown.map((item, index) => {
                const changed = isChangedMeeting(item);
                const place = item.location ?? say('room.trip.noPlace');
                const known = meetingStatus.safeParse(item.status);
                return (
                  <li key={index}>
                    <dl className="room18-pairs">
                      <div>
                        <dt>{noun}</dt>
                        <dd>
                          <span dir="auto" lang={hanLang(item.label)}>
                            {item.label}
                          </span>
                          {!changed && item.startsAt ? (
                            <>
                              {' · '}
                              {time(item.startsAt, item)}
                            </>
                          ) : null}
                        </dd>
                      </div>
                      <div>
                        <dt>Status</dt>
                        <dd>
                          {changed ? (
                            <StatusBadge tone="caution">
                              {say('room.trip.changedBadge')}
                            </StatusBadge>
                          ) : known.success ? (
                            <StatusBadge tone={statusWords[known.data].tone}>
                              {say(statusWords[known.data].key)}
                            </StatusBadge>
                          ) : (
                            <StatusBadge>{item.status}</StatusBadge>
                          )}
                        </dd>
                      </div>
                      {!changed && item.startsAt && item.endsAt ? (
                        <div>
                          <dt>{say('room.trip.ends')}</dt>
                          <dd>{time(item.endsAt, item)}</dd>
                        </div>
                      ) : null}
                      {!changed ? (
                        <div>
                          <dt>Where</dt>
                          <dd dir="auto" lang={hanLang(place)}>
                            {place}
                          </dd>
                        </div>
                      ) : null}
                    </dl>
                    {changed ? <p>{say('room.trip.changed')}</p> : null}
                    {!changed && !item.startsAt ? <p>{say('room.trip.noTime')}</p> : null}
                  </li>
                );
              })}
            </ol>
            {ordered.length > tripFirstShown && (
              <button
                type="button"
                className="text-link"
                aria-expanded={expanded}
                onClick={() => setExpanded((value) => !value)}
              >
                {expanded
                  ? say('room.trip.fewer')
                  : fill(say('room.trip.all'), { count: ordered.length })}
              </button>
            )}
            {helpHref ? (
              <Link prefetch={false} className="button button-secondary" href={helpHref}>
                Ask the Team About This Visit
              </Link>
            ) : null}
          </>
        )}
      </section>
      {ordered.length > 0 ? (
        <p className="room-note">This is the same meeting as in My Work, Meetings.</p>
      ) : null}
    </>
  );
}
