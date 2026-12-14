'use client';
// The three Today views (Option D, S01): My Work, Team Operations and Business Overview. They read one route,
// /api/team-today, which composes the reads the workspace already has. Nothing here decides access or counts
// anything itself: a source that could not be read is shown as "Not available" with its reason, never as 0.
import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react';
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
import { formatMoney, currency } from '@corridra/domain/opportunities';
import { formatDate } from '../../lib/ux/format';
import { w, type Lane2Key } from '../../lib/i18n/ws/ws-lane2';
import { DeskFold } from './today-desk-parts';
import { missionHref, stageLabel } from './[section]/[missionId]/mission-labels';
import { TodayViewLinks } from './today-view-links';
import {
  corridraKinds,
  moneyLines,
  pickTodayMoney,
  tradeKinds,
  type MoneyLine,
  type TodayMoney,
} from './today-money';
import './money-figures.css';
import './today-views.css';

/** The Today answer as /api/team-today gives it. The money is not part of it (see BusinessMoney). */
export type TodayAnswer = TeamTodayAnswer;

const fill = (key: Lane2Key, parts: Record<string, string | number>) =>
  w(key).replace(/\{(\w+)\}/g, (_, name: string) => String(parts[name] ?? ''));

const VIEW_PARAM = 'view';
const views: TodayView[] = ['my', 'team', 'business'];
/** The pills read Everyone, Mine and Business Overview (ADR-099): Everyone is Team Operations, Mine is My Work. */
const pillOrder: TodayView[] = ['team', 'my', 'business'];
const pillWords: Record<TodayView, string> = {
  team: w('ws2.today.scope.all'),
  my: w('ws2.today.scope.mine'),
  business: w('ws2.today.view.business'),
};

/** The view named in the address, or null. */
export function viewFromAddress(): TodayView | null {
  const value = new URLSearchParams(window.location.search).get(VIEW_PARAM);
  return views.find((v) => v === value) ?? null;
}
/**
 * Puts the view in the address and adds a history entry, so Back returns to the view before. The view is always named
 * (`?view=`), so a reload and a copied address keep it; every other word in the address and the # part stay.
 */
export function showViewInAddress(view: TodayView) {
  const params = new URLSearchParams(window.location.search);
  params.set(VIEW_PARAM, view);
  window.history.pushState(
    window.history.state,
    '',
    `${window.location.pathname}?${params.toString()}${window.location.hash}`,
  );
}

/** The three pills. A plain click switches without a page load; a polite line says which view is showing. */
export function TodayViewSwitch({
  view,
  onChange,
}: {
  view: TodayView;
  onChange: (view: TodayView) => void;
}) {
  const [said, setSaid] = useState('');
  return (
    <>
      <TodayViewLinks
        label={w('ws2.today.views')}
        current={view}
        views={pillOrder.map((v) => ({ view: v, label: pillWords[v] }))}
        onSelect={(next) => {
          showViewInAddress(next);
          onChange(next);
          setSaid(`Showing ${w(`ws2.today.view.${next}` as Lane2Key)}.`);
        }}
      />
      <p className="sr-only" role="status" aria-live="polite" lang="en">
        {said}
      </p>
    </>
  );
}

const reasonWords = (reason: UnavailableReason) => w(`ws2.today.reason.${reason}` as Lane2Key);

function CountTile({
  name,
  count,
  href,
  label,
}: {
  name: Lane2Key;
  count: Count;
  href?: string;
  /** Words that replace the catalogue name (an inline English literal; no catalogue key changes). */
  label?: string;
}) {
  const body = (
    <>
      <strong>{count.n === null ? w('ws2.today.unavailable') : count.n}</strong>
      <span>
        {label ?? w(name)}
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
  answer: TodayAnswer;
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
 * Team Operations: the missions read that have no eligible owner or still have the intake owner, as a read-only list
 * of links. Each row opens the mission room, where Change Owner and Next Action is. Nothing is changed from here (no
 * bulk assignment: the team assignment function stays dormant). Never a count of its own: the whole-team figure is
 * the "Intake owner, never assigned" tile, read by the server.
 */
function AssignmentExceptions({
  tenant,
  answer,
  groups,
}: {
  tenant: string;
  answer: TodayAnswer;
  groups: TodayGroups;
}) {
  const source = answer.sources.assignment;
  const exceptions = new Map<string, TodayItem>();
  // An intake-owner placeholder counts as unassigned (OV3-10): flags are independent, a mission may carry either.
  for (const item of [...groups.needsAction, ...groups.waiting, ...groups.upcoming])
    if (item.kind === 'mission' && (item.flags.unassigned || item.flags.placeholder === true))
      exceptions.set(item.recordId, item);
  const listed = [...exceptions.values()];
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
              <a href={missionHref(item.recordId, tenant)}>{item.title}</a>:{' '}
              {item.ownerDisplay ?? w('ws2.today.flag.unassigned')}
              {item.flags.placeholder ? ` (${w('ws2.today.flag.placeholder')})` : ''}
            </li>
          ))}
        </ul>
      ) : (
        source?.state === 'ok' && <p>{w('ws2.assign.exceptionsNone')}</p>
      )}
    </DeskFold>
  );
}

export function withQuery(link: string, params: Record<string, string>) {
  // A hash address (the old one) cannot carry a filter; the section address can.
  if (link.startsWith('#')) return link;
  const [path, hash = ''] = link.split('#');
  return `${path}${path!.includes('?') ? '&' : '?'}${new URLSearchParams(params)}${hash ? `#${hash}` : ''}`;
}

function figureText(minor: string, code: string) {
  const known = currency.safeParse(code);
  return known.success ? formatMoney(minor, known.data) : `${code} ${minor} minor units`;
}

function MoneyGroup({
  group,
  title,
  lead,
  lines,
  empty,
  children,
}: {
  group: string;
  title: string;
  lead: string;
  lines: MoneyLine[];
  empty: string;
  children?: ReactNode;
}) {
  return (
    <div className="ux-today-money-group" data-group={group}>
      <h5>{title}</h5>
      <p>{lead}</p>
      <div className="ux-money-figures" role="group" aria-label={title}>
        {lines.length === 0 ? (
          <p>{empty}</p>
        ) : (
          lines.map((line) => {
            const note = `${group}-${line.currency}-missing`;
            return (
              <Fragment key={line.currency}>
                <dl
                  aria-label={`${line.currency} amounts`}
                  aria-describedby={line.missing.length ? note : undefined}
                >
                  {line.figures.map((figure) => (
                    <div key={figure.kind}>
                      <dt>{figure.label}</dt>
                      <dd>{figureText(figure.minor, line.currency)}</dd>
                    </div>
                  ))}
                </dl>
                {line.missing.length > 0 && (
                  <p id={note}>Not recorded: {line.missing.join(', ')}.</p>
                )}
              </Fragment>
            );
          })
        )}
      </div>
      {children}
    </div>
  );
}

/**
 * Business Overview money (V3): what the existing dashboard read gives, one line per currency. Corridra's own fees
 * are apart from the customers' trade, which is never Corridra revenue. Exact amounts; nothing is added across
 * currencies and nothing is converted; a customer receipt is a report, never confirmed cash.
 */
function MoneyBlock({ money }: { money: TodayMoney }) {
  return (
    <div className="ux-today-money" lang="en">
      <h4>Money, by currency</h4>
      <MoneyGroup
        group="corridra"
        title="Corridra fees"
        lead="What Corridra has earned, invoiced and collected as fees. Exact amounts, one currency at a time."
        lines={moneyLines(money.corridra, corridraKinds)}
        empty="No Corridra fee records yet. A missing record means unknown, not zero."
      />
      <MoneyGroup
        group="trade"
        title="Customers' trade"
        lead="Customers' own contracts, invoices and receipts. These are never Corridra revenue."
        lines={moneyLines(money.customerTrade, tradeKinds)}
        empty="No customer trade records yet. A missing record means unknown, not zero."
      >
        <p>Reported receipts are not confirmed cash. Confirmed cash is in Money.</p>
      </MoneyGroup>
      <p>No total across currencies is shown.</p>
    </div>
  );
}

/**
 * The money of the Business Overview. It is read here, in the browser, from the dashboard route the Operations page
 * already uses (GET /api/workspace/operations-dashboard), and only for an owner or admin: nobody else's browser asks.
 * The server still decides: the read answers finance only for those roles. A read that fails is said with its reason,
 * never as zero; no record at all is said as "no records", never as 0.
 */
type MoneyState =
  | { kind: 'loading' }
  | { kind: 'ok'; money: TodayMoney | null }
  | { kind: 'unavailable'; reason: UnavailableReason };

function BusinessMoney({ tenant, revision }: { tenant: string; revision: number }) {
  const [state, setState] = useState<MoneyState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const down = (reason: UnavailableReason) => setState({ kind: 'unavailable', reason });
    fetch(`/api/workspace/operations-dashboard?tenant=${encodeURIComponent(tenant)}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (r) => {
        const body = (await r.json().catch(() => null)) as Record<string, unknown> | null;
        if (!r.ok) return down(r.status === 403 ? 'role' : 'failed');
        // The read itself says whether this role may see finance; anything but yes is "your role cannot".
        if (body?.financeAvailable !== true) return down('role');
        setState({ kind: 'ok', money: pickTodayMoney(body) });
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === 'AbortError')) down('failed');
      });
    return () => controller.abort();
  }, [tenant, revision, attempt]);
  if (state.kind === 'loading')
    return (
      <p role="status" aria-live="polite" className="ux-today-note">
        {w('ws2.today.loading')}
      </p>
    );
  if (state.kind === 'unavailable')
    return (
      <p>
        <StatusChip status={{ label: w('ws2.today.unavailable'), tone: 'neutral' }} />{' '}
        {reasonWords(state.reason)}{' '}
        {state.reason === 'failed' && (
          <button
            type="button"
            className="text-link ux-desk-toggle"
            onClick={() => {
              setState({ kind: 'loading' });
              setAttempt((n) => n + 1);
            }}
          >
            {w('ws2.today.retry')}
          </button>
        )}
      </p>
    );
  if (state.money) return <MoneyBlock money={state.money} />;
  return (
    <div className="ux-today-money" lang="en">
      <h4>Money, by currency</h4>
      <p>No money records yet. A missing record means unknown, not zero.</p>
    </div>
  );
}

export function TodayViewBody({
  tenant,
  view,
  revision,
  sectionLink,
  role,
  onFailed,
}: {
  tenant: string;
  view: TodayView;
  revision: number;
  sectionLink: (id: string, hash?: string) => string;
  role?: string;
  /** Told when the read fails or recovers, so a closed fold around this body can open to show the Try Again. */
  onFailed?: (failed: boolean) => void;
}) {
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const [answer, setAnswer] = useState<TodayAnswer | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [more, setMore] = useState<TodayGroups | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => onFailed?.(failed), [failed, onFailed]);
  const read = useCallback(
    async (after: string | null, signal?: AbortSignal) => {
      const query = new URLSearchParams({ tenant, view, scope });
      if (after) query.set('after', after);
      const r = await fetch(`/api/team-today?${query}`, { signal, cache: 'no-store' });
      if (!r.ok) throw new Error('read');
      return (await r.json()) as TodayAnswer;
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
  const tile = (key: string, href?: string, label?: string) =>
    counts[key] ? (
      <CountTile
        key={key}
        name={`ws2.today.count.${key}` as Lane2Key}
        count={counts[key]!}
        href={href}
        label={label}
      />
    ) : null;
  const missionsLink = sectionLink('workspace-missions');
  return (
    <div
      className="ux-today-view"
      data-view={view}
      role="region"
      aria-label={view === 'business' ? undefined : w(`ws2.today.view.${view}` as Lane2Key)}
      aria-labelledby={view === 'business' ? 'today-business-title' : undefined}
    >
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
          {tile(
            'unassignedMissions',
            withQuery(missionsLink, { scope: 'unassigned' }),
            'Unassigned',
          )}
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
        <p className="ux-today-note" lang="en">
          Unassigned work is counted apart from overdue work. Unassigned counts missions with no
          current owner. Missions on the intake owner are counted in Intake owner, never assigned.
        </p>
      )}
      {view === 'team' && <AssignmentExceptions tenant={tenant} answer={answer} groups={groups} />}
      {view === 'business' ? (
        <div className="ux-today41-region">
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
              <p lang="en">These counts come from the operations dashboard as recorded.</p>
            </>
          ) : null}
          {/* Money: only the amounts the dashboard read gives, only for an owner or admin (nothing is asked for others). */}
          {answer.role === 'owner' || answer.role === 'admin' ? (
            answer.sources.operations.state === 'ok' ? (
              <BusinessMoney tenant={tenant} revision={revision} />
            ) : null
          ) : (
            <p className="ux-today-note" lang="en">
              Money figures are shown to owners and admins.
            </p>
          )}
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
        </div>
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
