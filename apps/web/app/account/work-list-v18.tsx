// The Requests tab of My Work in customer account v18 (canvas artboard 2). It reads the same work list as before and
// adds nothing to it: the journey filter in the journey words with counts, the business Acting for applied to the list
// already read, saved requests as one "Continue your request" block above the list, and each request as one row (its
// title, a second line, the slim six-step bar, its status and its date). Every state keeps its own words. With
// CORRIDRA_UX_ACCOUNT_V18 at "false" the page never reaches this file.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { StageBar } from '../../components/mr/stage-bar';
import { BusinessNote, ShowAllBusinesses } from '../../components/ux/acting-for-menu';
import { formatDate } from '../../lib/ux/format';
import { v18Count, v18WorkFilterLabels, v18WorkFilterOrder } from '../../lib/ux/account-v18-words';
import type { WorkItem, WorkList as WorkListData } from '../../lib/work-items/types';
import {
  contentLang,
  filterWorkItems,
  incomplete,
  kindWords,
  workDateWords,
  workState,
  workStatusWords,
  type WorkFilter,
} from '../../lib/work-items/view';
import { StatusPill } from './move/status-pill';
import { journeyOfFamily } from './move/journeys';
import { RowLine } from './my-work-row-v18';
import { WorkFilterBar } from './work-filter';
import { WorkRowsV18 } from './work-rows-v18';
import './my-work-v18.css';

const here = (filter: WorkFilter) =>
  filter === 'all' ? '/account?view=work' : `/account?view=work&work=${filter}`;

// The three starts reuse the deep links the public plan page already reads.
const starts = [
  { label: 'Sell: find buyers', href: '/plan?job=buyers' },
  { label: 'Source: find suppliers', href: '/plan?job=sourcing' },
  { label: 'Organise a delegation', href: '/plan?job=delegations' },
] as const;

function Starts() {
  return (
    <p className="work-starts">
      {starts.map((start) => (
        <Link key={start.href} prefetch={false} className="text-link" href={start.href}>
          {start.label}
        </Link>
      ))}
    </p>
  );
}

/** The second line of a request row: its journey, what kind of record it is when not a request, its reference and its business. */
function Line({ item, business }: { item: WorkItem; business?: string }) {
  const parts = [item.kind === 'request' ? null : kindWords[item.kind], item.reference ?? null]
    .filter((text): text is string => !!text)
    .map((text) => ({ text, lang: 'en' }));
  return <RowLine journey={journeyOfFamily(item.family)} parts={parts} business={business} />;
}

function Row({ item, business }: { item: WorkItem; business?: string }) {
  const heading = item.title ?? kindWords[item.kind];
  const date = item.at ? formatDate(item.at) : '';
  return (
    <li className="work18-row">
      <div className="work18-words">
        <Link prefetch={false} href={item.href} className="work18-title">
          <span lang={contentLang(heading)} dir="auto">
            {heading}
          </span>
        </Link>
        <Line item={item} business={business} />
      </div>
      <div className="work18-bar">
        {item.kind === 'request' && item.status ? (
          <StageBar status={item.status} name={heading} trackedWords />
        ) : null}
      </div>
      <StatusPill words={workStatusWords(item)} />
      <p className="work18-date" lang="en">
        {date ? (
          <>
            <span className="sr-only">{workDateWords(item)} </span>
            {date}
          </>
        ) : null}
      </p>
    </li>
  );
}

/** Saved, unsent requests as one block above the list. Each keeps the address it always opened. */
function Continue({
  drafts,
  names,
  chosen,
}: {
  drafts: WorkItem[];
  names: Map<string, string>;
  /** A business is chosen, so its name is not repeated on every card. */
  chosen: boolean;
}) {
  return (
    <section
      id="continue-request"
      tabIndex={-1}
      className="work18-continue"
      aria-labelledby="continue-request-title"
    >
      <h2 id="continue-request-title" className="work18-h2" lang="en">
        Continue your request
      </h2>
      <ul>
        {drafts.map((item) => {
          const heading = item.title ?? kindWords[item.kind];
          const business = !chosen && names.size > 1 ? names.get(item.workspaceId) : undefined;
          return (
            <li key={item.key}>
              <div>
                <h3 lang={contentLang(heading)} dir="auto">
                  {heading}
                </h3>
                <Line item={item} business={business} />
              </div>
              <Link prefetch={false} className="button button-secondary" href={item.href}>
                Continue Your Request
                <span className="sr-only">: {heading}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** What the person sees for a read work list on v18. Every state has its own words; none is borrowed. */
export function WorkListV18({
  list: whole,
  filter,
  business = null,
  showAll,
  workspacesHref,
}: {
  list: WorkListData;
  filter: WorkFilter;
  /** The business Acting for: its own work only, and the page says so. Null: every business. */
  business?: { id: string; name: string } | null;
  /** Journey modes only: the way back to everything, in place of the Show all link (which the mode would undo). */
  showAll?: ReactNode;
  /** Where "Open your workspaces" goes: the workspaces live on My Businesses. */
  workspacesHref: string;
}) {
  const inBusiness = business
    ? { ...whole, items: whole.items.filter((item) => item.workspaceId === business.id) }
    : whole;
  // A saved request is not a row: it is a way to carry on, shown once above the list.
  const drafts = inBusiness.items.filter((item) => item.kind === 'draft');
  const list = { ...inBusiness, items: inBusiness.items.filter((item) => item.kind !== 'draft') };
  const state = workState(list, filter);
  const partial = incomplete(list);
  const names = new Map(whole.workspaces.map((workspace) => [workspace.id, workspace.name]));
  const retry = here(filter);
  const count = (option: WorkFilter) =>
    v18Count(filterWorkItems(list.items, option).length, partial);
  // The other filter is for work no journey claims; it appears only when there is some (or it is the one chosen).
  const options = v18WorkFilterOrder
    .filter(
      (option) =>
        option !== 'other' || filterWorkItems(list.items, 'other').length > 0 || filter === 'other',
    )
    .map((option) => ({
      value: option as WorkFilter,
      label: v18WorkFilterLabels[option],
      count: count(option),
    }));
  // Business names tell rows apart only when there is more than one business and none is chosen (as Home does).
  const showBusiness = !business && names.size > 1;
  const emptyBusiness = business && state === 'empty' && !partial && drafts.length === 0;
  return (
    <section id="work-list" className="work18" aria-labelledby="work-list-title">
      <h2 id="work-list-title" className="sr-only">
        Your work
      </h2>
      {drafts.length > 0 ? <Continue drafts={drafts} names={names} chosen={!!business} /> : null}
      {state === 'unreadable' && (
        <div role="status" className="work-note">
          <p>
            We could not check everything just now. Something may be waiting for you that this page
            could not read. Your work is safe.
          </p>
          <p>
            <Link prefetch={false} className="text-link" href={retry}>
              Try again
            </Link>
          </p>
        </div>
      )}
      {state === 'empty' && drafts.length === 0 && !emptyBusiness && (
        <div className="work-note">
          <p>You have no work here yet.</p>
          <Starts />
        </div>
      )}
      {emptyBusiness && business && (
        <p className="work18-empty" lang="en">
          <strong>
            Nothing here for <span dir="auto">{business.name}</span>.
          </strong>{' '}
          <ShowAllBusinesses />
        </p>
      )}
      {(state === 'list' || state === 'filtered-empty') && (
        <>
          <div className="work18-pills" lang="en">
            <WorkFilterBar filter={filter} options={options} />
          </div>
          <noscript>
            <form method="get" action="/account" className="work-filter">
              <input type="hidden" name="view" value="work" />
              <fieldset>
                <legend>Show</legend>
                {options.map((option) => (
                  <label key={option.value} className="work-choice">
                    <input
                      type="radio"
                      name="work"
                      value={option.value}
                      defaultChecked={option.value === filter}
                    />
                    <span>
                      {option.label} <span className="work-count">{option.count}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
              <button type="submit" className="work-apply">
                Show
              </button>
            </form>
          </noscript>
          {state === 'filtered-empty' ? (
            <p className="work-note">
              No {v18WorkFilterLabels[filter]} work.{' '}
              {showAll ?? (
                <Link prefetch={false} className="text-link" href={here('all')}>
                  Show all
                </Link>
              )}
            </p>
          ) : (
            <WorkRowsV18>
              {filterWorkItems(list.items, filter).map((item) => (
                <Row
                  key={item.key}
                  item={item}
                  business={showBusiness ? names.get(item.workspaceId) : undefined}
                />
              ))}
            </WorkRowsV18>
          )}
        </>
      )}
      {partial && state !== 'unreadable' && (
        <p role="note" className="work-note">
          This list may not show everything.{' '}
          {list.unreadable.length > 0 ? (
            <Link prefetch={false} className="text-link" href={retry}>
              Try again
            </Link>
          ) : list.skippedWorkspaces > 0 ? (
            <Link prefetch={false} className="text-link" href={workspacesHref}>
              Open your workspaces
            </Link>
          ) : null}
        </p>
      )}
      {state === 'list' || state === 'filtered-empty' || drafts.length > 0 ? <Starts /> : null}
      {business && !emptyBusiness ? <BusinessNote name={business.name} /> : null}
    </section>
  );
}
