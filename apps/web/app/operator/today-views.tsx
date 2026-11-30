'use client';
// The three Today views (Option D, S01): My Work, Team Operations and Business Overview. They read one route,
// /api/team-today, which composes the reads the workspace already has. Nothing here decides access or counts
// anything itself: a source that could not be read is shown as "Not available" with its reason, never as 0.
import { useCallback, useEffect, useState } from 'react';
import type {
  Count,
  SourceName,
  TeamTodayAnswer,
  TodayGroups,
  TodayItem,
  TodayView,
  UnavailableReason,
} from '@corridra/auth/team-today-items';
import { SegmentedFilter } from '../../components/ux/segmented-filter';
import { RowLink, RowList } from '../../components/ux/row-list';
import { StatusChip } from '../../components/ux/status-chip';
import { formatDate } from '../../lib/ux/format';
import { w, type Lane2Key } from '../../lib/i18n/ws/ws-lane2';
import { DeskFold } from './today-desk-parts';
import { stageLabel } from './[section]/[missionId]/mission-labels';
import { BulkAssign, fill } from './team-assignment';

const VIEW_PARAM = 'view';
const views: TodayView[] = ['my', 'team', 'business'];

/** The view named in the address, or null. */
export function viewFromAddress(): TodayView | null {
  const value = new URLSearchParams(window.location.search).get(VIEW_PARAM);
  return views.find((v) => v === value) ?? null;
}
/** Keeps the view in the address without adding a history entry. */
export function keepViewInAddress(view: TodayView, fallback: TodayView) {
  const params = new URLSearchParams(window.location.search);
  if (view === fallback) params.delete(VIEW_PARAM);
  else params.set(VIEW_PARAM, view);
  const text = params.toString();
  window.history.replaceState(
    window.history.state,
    '',
    `${window.location.pathname}${text ? `?${text}` : ''}${window.location.hash}`,
  );
}

export function TodayViewSwitch({
  view,
  onChange,
}: {
  view: TodayView;
  onChange: (view: TodayView) => void;
}) {
  return (
    <SegmentedFilter<TodayView>
      label={w('ws2.today.views')}
      value={view}
      onChange={onChange}
      options={views.map((v) => ({ value: v, label: w(`ws2.today.view.${v}` as Lane2Key) }))}
    />
  );
}

const reasonWords = (reason: UnavailableReason) => w(`ws2.today.reason.${reason}` as Lane2Key);

function CountTile({ name, count, href }: { name: Lane2Key; count: Count; href?: string }) {
  const body = (
    <>
      <strong>{count.n === null ? w('ws2.today.unavailable') : count.n}</strong>
      <span>
        {w(name)}
        {count.n === null ? ` (${reasonWords(count.reason)})` : null}
      </span>
    </>
  );
  return (
    <li data-tone={count.n === null ? 'unavailable' : undefined}>
      {/* A count with no list to open keeps the same tile layout as one that links. */}
      {href ? <a href={href}>{body}</a> : <div>{body}</div>}
    </li>
  );
}

function ItemRow({ item, sectionLink }: { item: TodayItem; sectionLink: (id: string) => string }) {
  const flags = [
    item.flags.overdue ? 'ws2.today.flag.overdue' : null,
    item.flags.held ? 'ws2.today.flag.held' : null,
    item.flags.unassigned ? 'ws2.today.flag.unassigned' : null,
    item.flags.placeholder ? 'ws2.today.flag.placeholder' : null,
    item.flags.targetBreached ? 'ws2.today.flag.targetBreached' : null,
    item.flags.withdrawalRequested ? 'ws2.today.flag.withdrawalRequested' : null,
    item.teamWide ? 'ws2.today.flag.teamWide' : null,
  ].filter((key): key is Lane2Key => key !== null);
  const href =
    item.href ??
    sectionLink(
      item.section === 'meetings'
        ? 'workspace-meetings'
        : item.section === 'commercial'
          ? 'workspace-commercial'
          : 'workspace-delivery',
    );
  return (
    <RowLink
      href={href}
      title={item.title}
      cells={[
        {
          name: 'Stage',
          value: item.kind === 'mission' ? stageLabel(item.status) : kindWords[item.kind],
          status: item.kind === 'mission',
        },
        {
          name: 'Owner',
          value:
            item.kind === 'mission' ? (item.ownerDisplay ?? w('ws2.today.flag.unassigned')) : null,
        },
        {
          name: 'Due',
          value: item.dueAt ? <time dateTime={item.dueAt}>{formatDate(item.dueAt)}</time> : null,
        },
        { name: 'Flags', value: flags.length ? flags.map((f) => w(f)).join(', ') : null },
      ]}
    />
  );
}

const kindWords: Record<TodayItem['kind'], string> = {
  mission: '',
  meeting: 'Meeting',
  followup: 'Follow-up',
  queue: 'Waiting for review',
};
const columns = [{ name: 'Stage' }, { name: 'Owner' }, { name: 'Due' }, { name: 'Flags' }];

const groupKeys: [keyof TodayGroups, Lane2Key][] = [
  ['needsAction', 'ws2.today.group.needsAction'],
  ['waiting', 'ws2.today.group.waiting'],
  ['upcoming', 'ws2.today.group.upcoming'],
  ['review', 'ws2.today.group.review'],
];
const reviewCounts = ['repliesToReview', 'serviceRequestsToQuote', 'acceptedQuotesNotStarted'];
/** The sources each group is built from: a group is only as complete as every source that feeds it. */
const feeds: Record<keyof TodayGroups, SourceName[]> = {
  needsAction: ['missions', 'meetings'],
  waiting: ['missions'],
  upcoming: ['missions', 'meetings'],
  review: ['counts'],
};

function Groups({
  answer,
  groups,
  sectionLink,
  reviewFirst,
}: {
  answer: TeamTodayAnswer;
  groups: TodayGroups;
  sectionLink: (id: string, hash?: string) => string;
  reviewFirst: boolean;
}) {
  const ordered = reviewFirst
    ? [
        ...groupKeys.filter(([key]) => key === 'review'),
        ...groupKeys.filter(([key]) => key !== 'review'),
      ]
    : groupKeys;
  return (
    <>
      {ordered.map(([key, heading]) => {
        const sourceDown = feeds[key]
          .map((name) => answer.sources[name])
          .filter(
            (source): source is { state: 'unavailable'; reason: UnavailableReason } =>
              source.state === 'unavailable',
          );
        // The review lists are three counts read together: one of them unreadable makes the list partial.
        const countsDown =
          key === 'review'
            ? reviewCounts
                .map((name) => answer.counts[name])
                .filter((c): c is { n: null; reason: UnavailableReason } => !!c && c.n === null)
            : [];
        const down = [...sourceDown, ...countsDown];
        // A list read in part is a lower bound: never "nothing here", never a complete list.
        const capped =
          (key === 'needsAction' && (answer.capped.meetings || answer.capped.followups)) ||
          (key === 'upcoming' && answer.capped.meetings);
        const id = `today-group-${key}`;
        const items = groups[key];
        return (
          <section key={key} className="ux-today41-region" aria-labelledby={id}>
            <header className="ux-today41-head">
              <h3 id={id}>{w(heading)}</h3>
            </header>
            {items.length > 0 && (
              <RowList label={w(heading)} title="Item" columns={columns}>
                {items.map((item) => (
                  <ItemRow
                    key={`${item.kind}-${item.recordId}`}
                    item={item}
                    sectionLink={sectionLink}
                  />
                ))}
              </RowList>
            )}
            {down.length > 0 ? (
              <p>
                {w(items.length ? 'ws2.today.group.partlyUnread' : 'ws2.today.group.unread')}{' '}
                {[...new Set(down.map((source) => reasonWords(source.reason)))].join(' ')}
              </p>
            ) : capped ? (
              <p>{w('ws2.today.group.capped')}</p>
            ) : items.length === 0 ? (
              <p>{w('ws2.today.group.empty')}</p>
            ) : null}
          </section>
        );
      })}
    </>
  );
}

/**
 * Team Operations: the missions read that have no eligible owner or still have the intake owner, and, for an owner or
 * admin (the role the server returned), Assign Missions with one result per mission. Never a count of its own: the
 * whole-team figure is the "Intake owner, never assigned" tile, read by the server.
 */
function AssignmentExceptions({
  tenant,
  answer,
  groups,
  onAssigned,
}: {
  tenant: string;
  answer: TeamTodayAnswer;
  groups: TodayGroups;
  onAssigned: () => void;
}) {
  const source = answer.sources.assignment;
  const exceptions = new Map<string, TodayItem & { version: number }>();
  for (const item of [...groups.needsAction, ...groups.waiting, ...groups.upcoming])
    if (
      item.kind === 'mission' &&
      item.version !== null &&
      (item.flags.unassigned || item.flags.placeholder === true)
    )
      exceptions.set(item.recordId, { ...item, version: item.version });
  const listed = [...exceptions.values()];
  const lead = answer.role === 'owner' || answer.role === 'admin';
  // With the module unavailable only "no eligible owner" can be told; the summary says so and never "Not available"
  // above a list it is showing.
  const summary =
    source?.state === 'unavailable'
      ? listed.length
        ? fill('ws2.assign.exceptionsPartial', { n: listed.length })
        : w('ws2.today.unavailable')
      : listed.length
        ? fill('ws2.assign.exceptionsCount', { n: listed.length })
        : w('ws2.assign.exceptionsNoneShort');
  return (
    <DeskFold title={w('ws2.assign.exceptions')} summary={summary}>
      <p>{w('ws2.assign.exceptionsLead')}</p>
      {source?.state === 'unavailable' && (
        <p>
          {source.reason === 'not_installed'
            ? w('ws2.assign.exceptionsNotInstalled')
            : `${w('ws2.today.unavailable')}. ${reasonWords(source.reason)}`}
        </p>
      )}
      {listed.length > 0 ? (
        <ul className="ux-assign-exceptions" data-testid="assignment-exceptions">
          {listed.map((item) => (
            <li key={item.recordId}>
              {item.title}: {item.ownerDisplay ?? w('ws2.today.flag.unassigned')}
              {item.flags.placeholder ? ` (${w('ws2.today.flag.placeholder')})` : ''}
            </li>
          ))}
        </ul>
      ) : (
        source?.state === 'ok' && <p>{w('ws2.assign.exceptionsNone')}</p>
      )}
      {lead && listed.length > 0 && (
        <BulkAssign
          tenant={tenant}
          preselect
          owners={answer.owners ?? []}
          candidates={listed.map((item) => ({
            id: item.recordId,
            version: item.version,
            title: item.title,
            owner: item.ownerDisplay,
          }))}
          onAssigned={onAssigned}
        />
      )}
    </DeskFold>
  );
}

function withQuery(link: string, params: Record<string, string>) {
  // A hash address (the old one) cannot carry a filter; the section address can.
  if (link.startsWith('#')) return link;
  const [path, hash = ''] = link.split('#');
  return `${path}${path!.includes('?') ? '&' : '?'}${new URLSearchParams(params)}${hash ? `#${hash}` : ''}`;
}

export function TodayViewBody({
  tenant,
  view,
  revision,
  sectionLink,
  role,
}: {
  tenant: string;
  view: TodayView;
  revision: number;
  sectionLink: (id: string, hash?: string) => string;
  role?: string;
}) {
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const [answer, setAnswer] = useState<TeamTodayAnswer | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [more, setMore] = useState<TodayGroups | null>(null);
  const [busy, setBusy] = useState(false);
  const read = useCallback(
    async (after: string | null, signal?: AbortSignal) => {
      const query = new URLSearchParams({ tenant, view, scope });
      if (after) query.set('after', after);
      const r = await fetch(`/api/team-today?${query}`, { signal, cache: 'no-store' });
      if (!r.ok) throw new Error('read');
      return (await r.json()) as TeamTodayAnswer;
    },
    [tenant, view, scope],
  );
  useEffect(() => {
    const controller = new AbortController();
    read(null, controller.signal)
      .then((next) => {
        setAnswer(next);
        setMore(null);
        setFailed(false);
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === 'AbortError')) setFailed(true);
      });
    return () => controller.abort();
  }, [read, revision, attempt]);
  if (failed)
    return (
      <div role="status" className="ux-today-state">
        <p>{w('ws2.today.failed')}</p>
        <button
          type="button"
          className="text-link ux-desk-toggle"
          onClick={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        >
          {w('ws2.today.retry')}
        </button>
      </div>
    );
  if (!answer)
    return (
      <p role="status" aria-live="polite" className="ux-today-state">
        {w('ws2.today.loading')}
      </p>
    );
  const groups: TodayGroups = more
    ? {
        needsAction: [...answer.groups.needsAction, ...more.needsAction],
        waiting: [...answer.groups.waiting, ...more.waiting],
        upcoming: [...answer.groups.upcoming, ...more.upcoming],
        review: answer.groups.review,
      }
    : answer.groups;
  const counts = answer.counts;
  const tile = (key: string, href?: string) =>
    counts[key] ? (
      <CountTile
        key={key}
        name={`ws2.today.count.${key}` as Lane2Key}
        count={counts[key]!}
        href={href}
      />
    ) : null;
  const missionsLink = sectionLink('workspace-missions');
  return (
    <div className="ux-today-view" data-view={view}>
      {view === 'my' && (
        <SegmentedFilter<'mine' | 'all'>
          label={w('ws2.today.scope')}
          value={scope}
          onChange={(next) => {
            setAnswer(null);
            setScope(next);
          }}
          options={[
            { value: 'mine', label: w('ws2.today.scope.mine') },
            { value: 'all', label: w('ws2.today.scope.all') },
          ]}
        />
      )}
      {view === 'team' && (
        <ul className="ux-today-tiles" aria-label="Team counts">
          {tile('openMissions', missionsLink)}
          {tile('overdueMissions', withQuery(missionsLink, { show: 'overdue' }))}
          {tile('heldMissions', withQuery(missionsLink, { stage: 'ON_HOLD' }))}
          {tile('unassignedMissions', withQuery(missionsLink, { scope: 'unassigned' }))}
          {tile('repliesToReview', sectionLink('workspace-delivery'))}
          {tile('serviceRequestsToQuote', sectionLink('workspace-commercial', '#billing-services'))}
          {tile('acceptedQuotesNotStarted', sectionLink('workspace-commercial'))}
          {tile('meetingsNextSevenDays', sectionLink('workspace-meetings'))}
          {tile('placeholderMissions')}
          {tile('targetBreaches')}
          {tile('erasureOpen')}
          {tile('problemReportsOpen')}
        </ul>
      )}
      {view === 'team' && (
        <AssignmentExceptions
          tenant={tenant}
          answer={answer}
          groups={groups}
          onAssigned={() => setAttempt((n) => n + 1)}
        />
      )}
      {view === 'business' ? (
        <section className="ux-today41-region" aria-labelledby="today-business-title">
          <header className="ux-today41-head">
            <h3 id="today-business-title">{w('ws2.today.view.business')}</h3>
          </header>
          {answer.sources.operations.state === 'unavailable' ? (
            <p>
              <StatusChip status={{ label: w('ws2.today.unavailable'), tone: 'neutral' }} />{' '}
              {reasonWords(answer.sources.operations.reason)}
            </p>
          ) : answer.business ? (
            <>
              <ul className="ux-today-tiles" aria-label={w('ws2.today.view.business')}>
                {Object.entries(answer.business).map(([key, value]) => (
                  <li key={key} data-tone={value === null ? 'unavailable' : undefined}>
                    <strong>{value === null ? w('ws2.today.unavailable') : value}</strong>
                    <span>{w(`ws2.today.business.${key}` as Lane2Key)}</span>
                  </li>
                ))}
              </ul>
              <p>{w('ws2.today.business.note')}</p>
            </>
          ) : null}
          {answer.sources.counts.state === 'ok' && (
            <ul className="ux-today-tiles" aria-label="Decisions">
              {tile('repliesToReview', sectionLink('workspace-delivery'))}
              {tile(
                'serviceRequestsToQuote',
                sectionLink('workspace-commercial', '#billing-services'),
              )}
              {tile('acceptedQuotesNotStarted', sectionLink('workspace-commercial'))}
            </ul>
          )}
        </section>
      ) : (
        <>
          {view === 'team' ? (
            <DeskFold title={w('ws2.today.teamLists')} summary={w('ws2.today.teamListsSummary')}>
              <Groups
                answer={answer}
                groups={groups}
                sectionLink={sectionLink}
                reviewFirst={false}
              />
            </DeskFold>
          ) : (
            <Groups
              answer={answer}
              groups={groups}
              sectionLink={sectionLink}
              reviewFirst={role === 'reviewer'}
            />
          )}
          {answer.nextCursor && (
            <button
              type="button"
              className="text-link ux-desk-toggle"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                read(answer.nextCursor)
                  .then((next) => {
                    // Meetings and queues come with every page; only the missions of a later page are new.
                    const missionsOnly = (list: TodayItem[]) =>
                      list.filter((item) => item.kind === 'mission');
                    setMore((old) => ({
                      needsAction: [
                        ...(old?.needsAction ?? []),
                        ...missionsOnly(next.groups.needsAction),
                      ],
                      waiting: [...(old?.waiting ?? []), ...missionsOnly(next.groups.waiting)],
                      upcoming: [...(old?.upcoming ?? []), ...missionsOnly(next.groups.upcoming)],
                      review: [],
                    }));
                    setAnswer({ ...answer, nextCursor: next.nextCursor });
                  })
                  .catch(() => setFailed(true))
                  .finally(() => setBusy(false));
              }}
            >
              {w('ws2.today.more')}
            </button>
          )}
        </>
      )}
    </div>
  );
}
