'use client';
// Meetings on My Work in customer account v18 (canvas artboard 22): one list with an All / Upcoming / Done filter, each
// meeting a row with its name, a second line (journey, reference, request, business), its time and place and its state.
// The words are the earlier page's own: "Time not confirmed yet" for a meeting with no time, and a changed meeting shows
// no old time, place or status at all, only that its date changed. Read only: nothing here books, changes or answers a
// meeting. The counts are the rows each filter shows. A long list (six meetings or more) keeps its page length by
// showing the first row of an open list and the rest behind a button that carries their count, and by folding Done
// meetings under a closed disclosure that carries theirs: no row is hidden without its number beside the control that
// shows it. A closed disclosure costs no page length, so All draws every Done row inside it; the cap applies to a list
// that is open (Upcoming, the Upcoming and Done filters, and Done when it is the only block and so is open already).
import { useId, useState } from 'react';
import { SegmentedFilter } from '../../../components/ux/segmented-filter';
import { translate } from '../../../lib/i18n/messages';
import type { MeetingCard } from '../../../lib/meetings/cards';
import { StatusPill } from '../move/status-pill';
import type { Journey } from '../move/journeys';
import { MyWorkRow, RowLine } from '../my-work-row-v18';
import { Fold } from '../fold';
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

/**
 * From this many meetings (owner, 30 Nov 2026: "start folding at 6 meetings") the list shows its first row open and
 * the rest behind a counted button.
 */
export const meetingsFoldAt = 6;
/**
 * The rows an open long list shows before its button: one. Set by measurement against the hard page-length budget
 * (tests/operator/w8-meetings.spec.ts, long Chinese meetings, from 6 to 12 of them): with twelve, 3 is over at 390 and 2 over at 1440; 1 fits.
 */
export const meetingsOpenRows = 1;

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

/**
 * Rows in one list: the first while it is long and shut, all of them after Show All N Meetings. A list inside a closed
 * disclosure passes `capped={false}` and draws every row, with the disclosure's count beside it.
 */
function MeetingRows({
  rows,
  label,
  capped = true,
}: {
  rows: readonly MeetingRowV18[];
  label: string;
  capped?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const long = capped && rows.length > meetingsOpenRows;
  return (
    <div className="work18-rows">
      <ul id={listId} aria-label={label}>
        {(long && !expanded ? rows.slice(0, meetingsOpenRows) : rows).map((row) => (
          <Row key={row.card.key} row={row} />
        ))}
      </ul>
      {long ? (
        <button
          type="button"
          className="work18-more"
          lang="en"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpanded((open) => !open)}
        >
          {expanded ? 'Show Fewer' : `Show All ${rows.length} Meetings`}
        </button>
      ) : null}
    </div>
  );
}

const Quiet = ({ children }: { children: string }) => (
  <p className="work18-empty" lang="en">
    {children}
  </p>
);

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
  const inFilter = (value: Show) => rows.filter((row) => meetingInFilter(value, row.group));
  const shown = inFilter(show);
  const upcoming = inFilter('upcoming');
  const done = inFilter('done');
  // Six or more: Upcoming is its own open block with a count, and Done meetings sit under a closed disclosure.
  const long = rows.length >= meetingsFoldAt;
  return (
    <div className={long ? 'work18 work18-many' : 'work18'}>
      <div className="work18-pills" lang="en">
        <SegmentedFilter
          label="Show"
          value={show}
          onChange={setShow}
          options={[
            { value: 'all', label: 'All', count: rows.length },
            { value: 'upcoming', label: 'Upcoming', count: upcoming.length },
            { value: 'done', label: 'Done', count: done.length },
          ]}
        />
      </div>
      {shown.length === 0 ? (
        <Quiet>{show === 'done' ? 'No meetings are done yet.' : 'No upcoming meetings.'}</Quiet>
      ) : long ? (
        <>
          {show !== 'done' ? (
            <div className="work18-block">
              <h2 className="work18-h2" lang="en">
                Upcoming <span className="work18-count">{upcoming.length}</span>
              </h2>
              {upcoming.length === 0 ? (
                <Quiet>No upcoming meetings.</Quiet>
              ) : (
                <MeetingRows rows={upcoming} label="Meetings and visits" />
              )}
            </div>
          ) : null}
          {show === 'all' && done.length > 0 ? (
            <Fold
              className="work18-done"
              open={upcoming.length === 0}
              summary={
                <span className="work18-h2" lang="en">
                  Done <span className="work18-count">{done.length}</span>
                </span>
              }
            >
              <MeetingRows rows={done} label="Done meetings" capped={upcoming.length === 0} />
            </Fold>
          ) : null}
          {show === 'done' ? <MeetingRows rows={done} label="Meetings and visits" /> : null}
        </>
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
