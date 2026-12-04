'use client';
// Home in customer account v18 (canvas artboard 1; owner, 29 Nov 2026: "Home without the Today card and lanes"; the
// 3 Dec 2026 canvas: reading order Needs you, In progress, Next meeting, Recent updates, the same at every width). From 64
// rem of content width two columns: Needs you and In progress on the left, Next meeting and Recent updates on the right.
// Needs you is one card per task, the first action filled; In progress is the person's other work, newest first, with
// type chips, a slim stage bar and a status. It draws only what Your Move already read; nothing is invented and no word
// claims a state the record does not hold.
import Link from 'next/link';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { StageBar, type mrLabels } from '../../../components/mr';
import { CorridraIcon } from '../../../components/corridra-icon';
import { RouteLine, placeMark, type RoutePlace } from '../../../components/ux/flag';
import { placeName } from '../request-words';
import { formatDate } from '../../../lib/ux/format';
import { v18JourneyWords, v18ListWords } from '../../../lib/ux/account-v18-words';
import { contentLang, kindWords } from '../../../lib/work-items/view';
import type { Journey, NextMeetingV18, ProgressRow, UpdateRowV18 } from './journeys';
import { StatusPill } from './status-pill';
import './move-v18.css';

/** How many In progress rows Home shows before See All (canvas, 3 Dec 2026). */
export const progressShown = 3;

/** How many Needs you cards Home shows before See All (canvas, 4 Dec 2026: "top three, the rest inside See all"). */
export const needShown = 3;

/** Whether the person opened See All beside the Needs you heading; the cards read it, the heading row sets it. */
const NeedsOpen = createContext(false);

export type AttentionItem = {
  id: string;
  title: string;
  titleLang?: string;
  journey: Journey | null;
  /** The second line: what the task belongs to, as the earlier card said it. */
  context?: string | null;
  href: string;
  action: string;
  /** An unread reply: Mark As Read sits under the card, as before. */
  mark?: { label: string; onMark: () => void };
};

/** One end of a stored route: its written name and its flag or mark, from the same rule the request page uses. */
export function routePlace(value: string): RoutePlace {
  const name = placeName(value);
  return { name, mark: placeMark(value) ?? placeMark(name) };
}

/** A stored route as words with flags: "Bangladesh to China". Never an arrow glyph. */
export function StoredRoute({ route }: { route: { from: string; to: string } }) {
  return <RouteLine from={routePlace(route.from)} to={[routePlace(route.to)]} word="to" />;
}

export function JourneyTag({ journey }: { journey: Journey }) {
  return (
    <span className="move18-tag" data-journey={journey} lang="en">
      {v18JourneyWords[journey]}
    </span>
  );
}

export function AttentionCards({ items }: { items: readonly AttentionItem[] }) {
  const open = useContext(NeedsOpen);
  const shown = open ? items : items.slice(0, needShown);
  return (
    <ul className="move18-need-list" id="move18-need-list">
      {shown.map((item, index) => (
        <li key={item.id} className="move18-need">
          <div className="move18-need-words">
            <h3 lang={item.titleLang}>{item.title}</h3>
            <p>
              {item.journey ? <JourneyTag journey={item.journey} /> : null}
              {item.context ? <span dir="auto">{item.context}</span> : null}
            </p>
          </div>
          {/* One filled action per region: the first card's; the others are outlined. Mark As Read is a quiet
              second action beside it, so a card stays one row. */}
          <div className="move18-need-actions">
            <Link
              prefetch={false}
              className={index === 0 ? 'button move18-btn' : 'button button-secondary move18-btn'}
              href={item.href}
            >
              {item.action}
            </Link>
            {item.mark ? (
              <button
                type="button"
                className="button button-secondary move18-btn move18-mark"
                onClick={item.mark.onMark}
              >
                {item.mark.label}
              </button>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

function ProgressItem({
  row,
  business,
  showTag,
  labels,
  locale,
}: {
  row: ProgressRow;
  /** The row's business name, only where it helps tell rows apart. */
  business?: string;
  showTag: boolean;
  labels: typeof mrLabels.road;
  locale: string;
}) {
  const title = row.title ?? kindWords[row.kind];
  const date = formatDate(row.at, { locale });
  return (
    <li className="move18-row">
      <div className="move18-row-words">
        <Link prefetch={false} href={row.href} className="move18-row-title">
          <span lang={row.title ? contentLang(row.title) : 'en'} dir="auto">
            {title}
          </span>
        </Link>
        <p>
          {row.journey && showTag ? <JourneyTag journey={row.journey} /> : null}
          {[row.reference, business].filter(Boolean).join(' · ')}
          {row.route ? (
            <>
              {row.reference || business ? ' · ' : null}
              <StoredRoute route={row.route} />
            </>
          ) : null}
        </p>
      </div>
      <div className="move18-row-bar">
        {row.status ? (
          <StageBar status={row.status} labels={labels} name={title} trackedWords />
        ) : null}
      </div>
      <StatusPill words={row.statusWords} />
      <p className="move18-row-date" lang="en">
        {date ? (
          <>
            <span className="sr-only">{row.dateWords} </span>
            {date}
          </>
        ) : null}
      </p>
      <CorridraIcon name="chevron" className="move18-row-chev" />
    </li>
  );
}

const chips: readonly { value: Journey | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'source', label: v18JourneyWords.source },
  { value: 'sell', label: v18JourneyWords.sell },
  { value: 'organise', label: v18JourneyWords.organise },
];

/**
 * In progress: type chips (All, Buying, Selling, Delegations) that filter this list only, then the newest rows up to the
 * cap; See All, beside the heading (move-view.tsx), opens the whole list in My Work. A chip is a choice on this page, not a link: it changes nothing else and is kept nowhere.
 */
export function ProgressList({
  rows,
  businessNames,
  showTag,
  labels,
  locale,
}: {
  rows: readonly ProgressRow[];
  /** Business names by workspace id; pass an empty object when the business is not worth saying. */
  businessNames: Record<string, string>;
  showTag: boolean;
  labels: typeof mrLabels.road;
  locale: string;
}) {
  const [chip, setChip] = useState<Journey | 'all'>('all');
  const shown = chip === 'all' ? rows : rows.filter((row) => row.journey === chip);
  return (
    <div className="move18-progress">
      <div className="move18-chips" role="group" aria-label="Type" lang="en">
        {chips.map((one) => (
          <button
            key={one.value}
            type="button"
            className="move18-chip"
            aria-pressed={chip === one.value}
            onClick={() => setChip(one.value)}
          >
            {one.label}
          </button>
        ))}
      </div>
      {shown.length > 0 ? (
        <ul>
          {shown.slice(0, progressShown).map((row) => (
            <ProgressItem
              key={row.key}
              row={row}
              business={businessNames[row.workspaceId]}
              showTag={showTag}
              labels={labels}
              locale={locale}
            />
          ))}
        </ul>
      ) : (
        <p className="move18-quiet" role="status" lang="en">
          {v18ListWords.filterEmpty}
        </p>
      )}
    </div>
  );
}

/** The state of In progress when the person has no request at all: say so, and offer the one way on. */
export function NoRequestsYet({ startHref }: { startHref: string }) {
  return (
    <div className="move18-empty" lang="en">
      <strong>{v18ListWords.noRequestsTitle}</strong>
      <p>{v18ListWords.noRequestsLine}</p>
      <Link prefetch={false} className="button move18-btn" href={startHref}>
        New Request
      </Link>
    </div>
  );
}

/** Next meeting: shown only when a meeting is confirmed. Opens in the request or the saved report, as the Meetings page does. */
export function NextMeeting({ meeting }: { meeting: NextMeetingV18 }) {
  return (
    <section aria-labelledby="move18-meeting" className="move18-section">
      <h2 id="move18-meeting" className="move18-h2" lang="en">
        Next meeting
      </h2>
      <Link prefetch={false} href={meeting.href} className="move18-card">
        <strong dir="auto">{meeting.name}</strong>
        <span lang="en">
          {meeting.when} · {meeting.place} · {meeting.status}
        </span>
      </Link>
    </section>
  );
}

/** Recent updates: one row per event, each opening its request. With none, one honest line. */
export function RecentUpdates({ updates }: { updates: readonly UpdateRowV18[] }) {
  return (
    <section aria-labelledby="move18-updates" className="move18-section">
      <h2 id="move18-updates" className="move18-h2" lang="en">
        Recent updates
      </h2>
      {updates.length > 0 ? (
        <ul className="move18-updates">
          {updates.map((update) => (
            <li key={update.key}>
              <Link prefetch={false} href={update.href} className="move18-update">
                <span className="move18-update-words">
                  <strong lang="en">{update.title}</strong>
                  <span dir="auto">{update.line}</span>
                </span>
                <CorridraIcon name="chevron" className="move18-row-chev" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="move18-quiet" lang="en">
          Replies and reports from the Corridra team appear here.
        </p>
      )}
    </section>
  );
}

/** The reading order, the same at every width: Needs you, In progress, Next meeting, Recent updates. Two columns from 64 rem. */
export function MoveV18Columns({
  needHeading,
  needCount = 0,
  need,
  progressHeading,
  progress,
  seeAll,
  aside,
  note,
}: {
  needHeading: ReactNode;
  /** How many Needs you cards there are; above the top three the heading row offers See All. */
  needCount?: number;
  need: ReactNode;
  progressHeading: ReactNode;
  progress: ReactNode;
  /** The link beside the In progress heading. */
  seeAll?: ReactNode;
  /** The right column: Next meeting and Recent updates. */
  aside?: ReactNode;
  /** The quiet business line, under the columns. */
  note?: ReactNode;
}) {
  const [allNeeds, setAllNeeds] = useState(false);
  return (
    <div className="move18">
      <div className="move18-cols">
        <div className="move18-col">
          <section aria-labelledby="move18-need" className="move18-section">
            <div className="move18-head">
              <h2 id="move18-need" className="move18-h2">
                {needHeading}
              </h2>
              {needCount > needShown ? (
                <button
                  type="button"
                  className="text-link move18-see-all"
                  aria-expanded={allNeeds}
                  aria-controls="move18-need-list"
                  onClick={() => setAllNeeds(!allNeeds)}
                  lang="en"
                >
                  {allNeeds ? `Show Top ${needShown}` : `See All ${needCount}`}
                </button>
              ) : null}
            </div>
            <NeedsOpen.Provider value={allNeeds}>{need}</NeedsOpen.Provider>
          </section>
          <section aria-labelledby="move18-progress" className="move18-section">
            <div className="move18-head">
              <h2 id="move18-progress" className="move18-h2">
                {progressHeading}
              </h2>
              {seeAll}
            </div>
            {progress}
          </section>
        </div>
        {aside ? <div className="move18-col">{aside}</div> : null}
      </div>
      {note}
    </div>
  );
}
