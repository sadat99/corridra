'use client';
// Meetings on My Work in customer account v18 (canvas artboard 22): one list with an All / Upcoming / Done filter, each
// meeting a row with its name, a second line (journey, reference, request, business), its time and place and its state.
// The words are the earlier page's own: "Time not confirmed yet" for a meeting with no time, and a changed meeting shows
// no old time, place or status at all, only that its date changed. Read only: nothing here books, changes or answers a
// meeting. The counts are the rows each filter shows; nothing is hidden behind a button.
import { useState } from 'react';
import { SegmentedFilter } from '../../../components/ux/segmented-filter';
import { translate } from '../../../lib/i18n/messages';
import type { MeetingCard } from '../../../lib/meetings/cards';
import { StatusPill } from '../move/status-pill';
import type { Journey } from '../move/journeys';
import { MyWorkRow, RowLine } from '../my-work-row-v18';
import '../my-work-v18.css';

export type MeetingGroupKey = 'upcoming' | 'past' | 'undated' | 'changed';
export type MeetingRowV18 = {
  card: MeetingCard;
  group: MeetingGroupKey;
  journey: Journey | null;
  reference?: string;
  /** Only where the business helps tell rows apart. */
  business?: string;
};

type Show = 'all' | 'upcoming' | 'done';
const say = (key: Parameters<typeof translate>[1]) => translate('en', key);

/** The words a meeting has when no time is confirmed (the earlier page's group heading, unchanged). */
export const timeNotConfirmed = 'Time not confirmed yet';

/** What each filter holds. Done is a meeting that is over; every other meeting, dated or not, is still ahead or unsettled. */
export const meetingInFilter = (show: Show, group: MeetingGroupKey) =>
  show === 'all' || (show === 'done') === (group === 'past');

/** The record's own tone for a status, as the capsule draws it; neutral and unknown are grey. */
const toneOf = (tone: MeetingCard['badge']['tone']) =>
  tone === 'positive' || tone === 'caution' || tone === 'info' ? tone : 'unknown';

function Time({ value }: { value: { iso: string; text: string } }) {
  return (
    <time dateTime={value.iso} dir="ltr" lang="en">
      {value.text}
    </time>
  );
}

function Row({ row }: { row: MeetingRowV18 }) {
  const { card } = row;
  const parts = [
    ...(row.reference ? [{ text: row.reference, lang: 'en' }] : []),
    { text: card.requestTitle, lang: card.requestLang },
  ];
  return (
    <MyWorkRow
      kind="meeting"
      title={card.name}
      href={card.href}
      line={<RowLine journey={row.journey} parts={parts} business={row.business} />}
      middle={
        card.details ? (
          <>
            <span className="work18-when-main">
              {card.details.starts ? <Time value={card.details.starts} /> : timeNotConfirmed}
            </span>
            {card.details.ends ? (
              <span lang="en">
                {say('room.trip.ends')} <Time value={card.details.ends} />
              </span>
            ) : null}
            <span dir="auto" lang={card.details.placeLang}>
              {card.details.place}
            </span>
          </>
        ) : (
          // A changed meeting carries no time, place or status: the earlier sentence says so.
          <span lang="en">{say('room.trip.changed')}</span>
        )
      }
      pill={<StatusPill words={card.badge.text} tone={toneOf(card.badge.tone)} />}
    />
  );
}

export function MeetingsListV18({
  rows,
  opensRequest,
}: {
  /** In the order shown: coming up, not confirmed, date changed, then done. */
  rows: readonly MeetingRowV18[];
  /** The link goes to the request's Meetings view; otherwise to the saved report, and the line below says so. */
  opensRequest: boolean;
}) {
  const [show, setShow] = useState<Show>('all');
  const count = (value: Show) => rows.filter((row) => meetingInFilter(value, row.group)).length;
  const shown = rows.filter((row) => meetingInFilter(show, row.group));
  return (
    <div className="work18">
      <div className="work18-pills">
        <SegmentedFilter
          label="Show"
          value={show}
          onChange={setShow}
          options={[
            { value: 'all', label: 'All', count: count('all') },
            { value: 'upcoming', label: 'Upcoming', count: count('upcoming') },
            { value: 'done', label: 'Done', count: count('done') },
          ]}
        />
      </div>
      {shown.length === 0 ? (
        <p className="work18-empty" lang="en">
          {show === 'done' ? 'No meetings are done yet.' : 'No upcoming meetings.'}
        </p>
      ) : (
        <div className="work18-rows">
          <ul aria-label="Meetings and visits">
            {shown.map((row) => (
              <Row key={row.card.key} row={row} />
            ))}
          </ul>
        </div>
      )}
      <p className="work18-quiet" lang="en">
        {opensRequest
          ? 'Opening a meeting takes you to its request.'
          : 'Opening a meeting takes you to its saved report.'}{' '}
        Nothing is booked or changed from this list. A proposed time is not a confirmed meeting.
      </p>
    </div>
  );
}
