'use client';
// Home in customer account v18 (canvas artboard 1; owner, 29 Nov 2026: "Home without the Today card and lanes"): two
// columns under the heading, Needs your attention (one card per task, the first action filled) and In progress (the
// person's other work, newest first, with a slim stage bar, its status and its date). It draws only what Your Move
// already read; nothing is invented and no word claims a state the record does not hold.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { StageBar, type mrLabels } from '../../../components/mr';
import { RouteLine, placeMark, type RoutePlace } from '../../../components/ux/flag';
import { placeName } from '../request-words';
import { formatDate } from '../../../lib/ux/format';
import { v18JourneyWords } from '../../../lib/ux/account-v18-words';
import { contentLang, kindWords } from '../../../lib/work-items/view';
import type { Journey, ProgressRow } from './journeys';
import './move-v18.css';

/** How many In progress rows open before Show More (canvas artboard 1). */
export const progressShown = 5;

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

/** A status as a capsule with its word; the dot is decoration, the word is the meaning (colour never alone). */
export function StatusPill({
  words,
  tone: given,
}: {
  words: string;
  /** A status the record itself calls good or needing care (a meeting's); left out, the capsule is blue or grey as on Home. */
  tone?: 'positive' | 'caution' | 'info' | 'unknown';
}) {
  const tone = given ?? (!words || words === 'No status yet' ? 'unknown' : 'info');
  return (
    <span className="move18-pill" data-tone={tone} lang="en">
      <i aria-hidden="true" />
      {words || 'No status yet'}
    </span>
  );
}

export function AttentionCards({ items }: { items: readonly AttentionItem[] }) {
  return (
    <ul className="move18-need-list">
      {items.map((item, index) => (
        <li key={item.id} className="move18-need">
          <div className="move18-need-words">
            <h3 lang={item.titleLang}>{item.title}</h3>
            <p>
              {item.journey ? <JourneyTag journey={item.journey} /> : null}
              {item.context ? <span dir="auto">{item.context}</span> : null}
            </p>
          </div>
          {/* One filled action per region: the first card's; the others are outlined. */}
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
    </li>
  );
}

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
  const item = (row: ProgressRow) => (
    <ProgressItem
      key={row.key}
      row={row}
      business={businessNames[row.workspaceId]}
      showTag={showTag}
      labels={labels}
      locale={locale}
    />
  );
  return (
    <div className="move18-progress">
      <ul>{rows.slice(0, progressShown).map(item)}</ul>
      {rows.length > progressShown ? (
        <details className="move18-more">
          <summary lang="en">{`Show ${rows.length - progressShown} More`}</summary>
          <ul>{rows.slice(progressShown).map(item)}</ul>
        </details>
      ) : null}
    </div>
  );
}

/** The two columns: Needs your attention, then In progress. One column below 64rem of content width. */
export function MoveV18Columns({
  needHeading,
  need,
  progressHeading,
  progress,
  note,
}: {
  needHeading: ReactNode;
  need: ReactNode;
  progressHeading: ReactNode;
  progress: ReactNode;
  /** The quiet business line, under the columns. */
  note?: ReactNode;
}) {
  return (
    <div className="move18">
      <div className="move18-cols">
        <section aria-labelledby="move18-need">
          <h2 id="move18-need" className="move18-h2">
            {needHeading}
          </h2>
          {need}
        </section>
        <section aria-labelledby="move18-progress">
          <h2 id="move18-progress" className="move18-h2">
            {progressHeading}
          </h2>
          {progress}
        </section>
      </div>
      {note}
    </div>
  );
}
