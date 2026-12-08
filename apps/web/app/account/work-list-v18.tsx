// The Requests tab of My Work in customer account v18 (canvas artboard 2; the canvas of 3 Dec 2026). It reads the same work
// list as before and adds nothing to it: a status control (All, Needs You, Active, Closed), the type chips in the journey
// words with counts, a search over the rows, the business Acting for applied to the list already read, and every request,
// saved one included, as one row (its title, a second line, the slim six-step bar, its status and its date). A saved request
// is a Draft row with Continue. Every state keeps its own words. With CORRIDRA_UX_ACCOUNT_V18 at "false" the page never
// reaches this file.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { CorridraIcon } from '../../components/corridra-icon';
import { BusinessNote, ShowAllBusinesses } from '../../components/ux/acting-for-menu';
import { formatDate } from '../../lib/ux/format';
import { newRequestFor } from '../../lib/ux/customer-navigation';
import { activeWorkspaces } from '../../lib/workspace-choice';
import {
  v18Count,
  v18ListWords,
  v18StatusFilterLabels,
  v18WorkFilterLabels,
  v18WorkFilterOrder,
} from '../../lib/ux/account-v18-words';
import type { WorkItem, WorkList as WorkListData } from '../../lib/work-items/types';
import {
  contentLang,
  filterByWorkStatus,
  filterWorkItems,
  incomplete,
  kindWords,
  workDateWords,
  workState,
  workStatusFilters,
  workStatusWords,
  type WorkFilter,
  type WorkStatusFilter,
} from '../../lib/work-items/view';
import { StatusPill } from './move/status-pill';
import { StoredRoute } from './move/move-v18';
import { journeyOfFamily } from './move/journeys';
import { RowLine } from './my-work-row-v18';
import { WorkFilterBar, WorkStatusBar } from './work-filter';
import {
  MyWorkRequests,
  RequestRowV18,
  SavedRecordList,
  SavedRequestsNote,
} from './my-work-requests';
import { WorkRowsV18 } from './work-rows-v18';
import './my-work-v18.css';

/** The address of this list for a type and a status: `work=` is the type, `status=` the status. */
const here = (filter: WorkFilter, status: WorkStatusFilter = 'all') => {
  const query = [
    ...(filter === 'all' ? [] : [`work=${filter}`]),
    ...(status === 'all' ? [] : [`status=${status}`]),
  ].join('&');
  return query ? `/account?view=work&${query}` : '/account?view=work';
};

/** The second line of a request row: its reference, its journey and its route, and what kind of record it is when not a request. */
function Line({ item, business }: { item: WorkItem; business?: string }) {
  const parts = [
    item.kind === 'request' || item.kind === 'draft' ? null : kindWords[item.kind],
    item.reference ?? null,
  ]
    .filter((text): text is string => !!text)
    .map((text) => ({ text, lang: 'en' }));
  return (
    <RowLine
      journey={journeyOfFamily(item.family)}
      parts={parts}
      business={business}
      route={item.route ? <StoredRoute route={item.route} /> : undefined}
    />
  );
}

/** What a row can be found by in the search: its title, its reference and its business. */
const searchText = (item: WorkItem, business?: string) =>
  [item.title, item.reference, business].filter(Boolean).join(' ');

function Row({ item, business }: { item: WorkItem; business?: string }) {
  const heading = item.title ?? kindWords[item.kind];
  const date = item.at ? formatDate(item.at) : '';
  const draft = item.kind === 'draft';
  if (item.kind === 'request')
    return (
      <RequestRowV18
        id={item.id}
        heading={heading}
        line={<Line item={item} business={business} />}
        status={item.status ?? undefined}
        statusWords={workStatusWords(item)}
        dateWords={workDateWords(item)}
        date={date}
        sentAt={item.at ?? undefined}
        reference={item.reference}
        href={item.href}
        data-search={searchText(item, business)}
      />
    );
  return (
    <li className="work18-row" data-search={searchText(item, business)}>
      <div className="work18-words">
        <Link prefetch={false} href={item.href} className="work18-title">
          <span lang={contentLang(heading)} dir="auto">
            {heading}
          </span>
          {draft ? <span className="sr-only">: Continue your request</span> : null}
        </Link>
        <Line item={item} business={business} />
      </div>
      <div className="work18-bar" />
      <StatusPill words={draft ? v18ListWords.draft : workStatusWords(item)} />
      <p className="work18-date" lang="en">
        {draft ? (
          <span className="work18-continue-word" aria-hidden="true">
            Continue
          </span>
        ) : date ? (
          <>
            <span className="sr-only">{workDateWords(item)} </span>
            {date}
          </>
        ) : null}
      </p>
      <CorridraIcon name="chevron" className="work18-chev" />
    </li>
  );
}

/** What the person sees for a read work list on v18. Every state has its own words; none is borrowed. */
export function WorkListV18({
  list: whole,
  filter,
  status = 'all',
  needs = new Set<string>(),
  business = null,
  showAll,
  workspacesHref,
  requests,
}: {
  list: WorkListData;
  filter: WorkFilter;
  /** The status chosen in the status control (`status=`). */
  status?: WorkStatusFilter;
  /** The work-list keys the person has a task on, read only for Needs You and Active (the other two never ask). */
  needs?: ReadonlySet<string>;
  /** The business Acting for: its own work only, and the page says so. Null: every business. */
  business?: { id: string; name: string } | null;
  /** Journey modes only: the way back to everything, in place of the Show all link (which the mode would undo). */
  showAll?: ReactNode;
  /** Where "Open your workspaces" goes: the workspaces live on My Businesses. */
  workspacesHref: string;
  /** What the saved-request island needs (the person, their issuer, the status words); left out, rows are plain. */
  requests?: {
    subject: string;
    issuer: string;
    statuses: readonly string[];
    detailsEnabled: boolean;
  };
}) {
  const inBusiness = business
    ? { ...whole, items: whole.items.filter((item) => item.workspaceId === business.id) }
    : whole;
  // A saved request is a row like any other: a Draft with Continue (canvas, 3 Dec 2026).
  const list = inBusiness;
  const drafts = list.items.filter((item) => item.kind === 'draft');
  const state = workState(list, filter);
  const partial = incomplete(list);
  const names = new Map(whole.workspaces.map((workspace) => [workspace.id, workspace.name]));
  const retry = here(filter, status);
  const rows = filterByWorkStatus(filterWorkItems(list.items, filter), status, needs);
  const statusOptions = workStatusFilters.map((option) => ({
    value: option,
    label: v18StatusFilterLabels[option],
  }));
  const newRequest = newRequestFor(activeWorkspaces(whole.workspaces));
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
  const rowsList = (
    <WorkRowsV18
      records={!!requests && (filter === 'all' || filter === 'other') && status === 'all'}
    >
      {rows.map((item) => (
        <Row
          key={item.key}
          item={item}
          business={showBusiness ? names.get(item.workspaceId) : undefined}
        />
      ))}
    </WorkRowsV18>
  );
  const listBody = (
    <>
      {state === 'filtered-empty' || rows.length === 0 ? (
        <p className="work-note" lang="en">
          {v18ListWords.filterEmpty} {showAll ?? null}
        </p>
      ) : (
        rowsList
      )}
    </>
  );
  const wrap = (children: ReactNode) =>
    requests ? (
      <MyWorkRequests
        subject={requests.subject}
        issuer={requests.issuer}
        statuses={requests.statuses}
        detailsEnabled={requests.detailsEnabled}
        listed={list.items.filter((item) => item.kind === 'request').map((item) => item.id)}
        businessId={business?.id ?? null}
      >
        {children}
      </MyWorkRequests>
    ) : (
      children
    );
  const emptyBusiness = business && state === 'empty' && !partial && drafts.length === 0;
  return (
    <section id="work-list" className="work18" aria-labelledby="work-list-title">
      <h2 id="work-list-title" className="sr-only">
        Your work
      </h2>
      {wrap(
        <>
          {state === 'unreadable' && (
            <div role="alert" className="work-note">
              <p>{v18ListWords.loadError}</p>
              <p>
                Something may be waiting for you that this page could not read. Your work is safe.
              </p>
              <p>
                <Link prefetch={false} className="text-link" href={retry}>
                  Try again
                </Link>
              </p>
            </div>
          )}
          {state === 'empty' && drafts.length === 0 && !emptyBusiness && (
            <div className="work18-empty-card" lang="en">
              <strong>{v18ListWords.noRequestsTitle}</strong>
              <p>{v18ListWords.noRequestsLine}</p>
              <Link prefetch={false} className="button move18-btn" href={newRequest}>
                New Request
              </Link>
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
              <div className="work18-pills work18-status" lang="en">
                <WorkStatusBar status={status} options={statusOptions} />
              </div>
              <div className="work18-pills work18-types" lang="en">
                <WorkFilterBar filter={filter} options={options} label="Type" />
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
              {requests ? <SavedRequestsNote /> : null}
              {listBody}
            </>
          )}
          {requests && state !== 'list' && state !== 'filtered-empty' ? (
            <>
              <SavedRequestsNote />
              <SavedRecordList />
            </>
          ) : null}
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
          {business && !emptyBusiness ? <BusinessNote name={business.name} /> : null}
        </>,
      )}
    </section>
  );
}
