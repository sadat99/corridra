'use client';
// The Delegations page body (ADR-095 section 1, S06): up to three views in one tab row. Corridra-managed reads the
// programmes of the staff workspace as soon as it is drawn (every staff role may read them, no fresh check). Independent
// organisers reads nothing and counts nothing until the person chooses Load and has passed the fresh authenticator check.
// Applications is a link to the Inbox list; nothing of it is copied here. A view the role may not open is not drawn, and
// the server decides again on every read. Nothing here changes a programme.
import { useCallback, useEffect, useRef, useState } from 'react';
import { filterIndependent, type DelegationView } from '@corridra/domain/staff-delegations';
import type { DeskProgramme } from '@corridra/auth/staff-programme-desk';
import { AccessState } from '../../../components/access-state';
import { SubTabs, type SubTab } from '../../../components/ux/sub-tabs';
import { fill } from '../../../lib/i18n/fill';
import { wsLane3En as words } from '../../../lib/i18n/ws/ws-lane3';
import { formatDate } from '../../../lib/ux/format';
import {
  applicationTotal,
  dayOf,
  mergeById,
  pageStateWords,
  programmeHref,
  readFailure,
  readIndependent,
  readManaged,
  type ManagedOverview,
} from './delegations-read';
import './delegations.css';

export function DelegationsLists({
  tenant,
  views,
  managedOffered,
  independentOffered,
  applicationsHref,
}: {
  tenant: string;
  /** The views this role may open (delegationViews). */
  views: readonly DelegationView[];
  /** Client and programme delivery is on, so the Corridra-managed read can answer. */
  managedOffered: boolean;
  /** The desk module is installed, so the independent read can answer. */
  independentOffered: boolean;
  /** The Inbox Programme applications tab, or null where that list is not offered. */
  applicationsHref: string | null;
}) {
  const all: Record<DelegationView, SubTab> = {
    corridra: {
      id: 'corridra',
      label: words['l3.del.view.corridra'],
      panel: <ManagedList tenant={tenant} offered={managedOffered} />,
    },
    independent: {
      id: 'independent',
      label: words['l3.del.view.independent'],
      panel: <IndependentList tenant={tenant} offered={independentOffered} />,
    },
    applications: {
      id: 'applications',
      label: words['l3.del.view.applications'],
      panel: <ApplicationsLink href={applicationsHref} />,
    },
  };
  if (views.length === 0)
    return (
      <AccessState kind="denied">
        <p>{words['l3.del.denied']}</p>
      </AccessState>
    );
  return (
    <div className="del-page">
      <SubTabs
        className="del-views"
        label={words['l3.del.views']}
        tabs={views.map((view) => all[view])}
      />
    </div>
  );
}

function ManagedList({ tenant, offered }: { tenant: string; offered: boolean }) {
  const [rows, setRows] = useState<ManagedOverview['programmes']>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const run = useRef(0);
  const load = useCallback(
    async (offset: number) => {
      const token = ++run.current;
      setBusy(true);
      setFailure(null);
      try {
        const page = await readManaged(tenant, offset);
        if (token !== run.current) return;
        setRows((current) =>
          offset === 0 ? page.programmes : mergeById(current, page.programmes, 'id'),
        );
        setTotal(page.programmeTotal);
      } catch (error) {
        if (token !== run.current) return;
        setFailure(readFailure(error, words['l3.del.managed.failed']).text);
      } finally {
        if (token === run.current) setBusy(false);
      }
    },
    [tenant],
  );
  useEffect(() => {
    if (!offered) return;
    // Read once the view is drawn: the read changes nothing and needs no check beyond the session.
    void Promise.resolve().then(() => load(0));
  }, [offered, load]);
  if (!offered)
    return (
      <AccessState kind="unavailable">
        <p>{words['l3.del.managed.off']}</p>
      </AccessState>
    );
  return (
    <section className="del-list" aria-labelledby="del-managed-title">
      <h2 id="del-managed-title" className="sr-only">
        {words['l3.del.view.corridra']}
      </h2>
      <p className="del-intro">{words['l3.del.managed.intro']}</p>
      {failure ? (
        <div className="del-failure">
          <p role="alert">{failure}</p>
          <button
            type="button"
            className="button button-secondary"
            disabled={busy}
            onClick={() => void load(rows.length)}
          >
            {words['l3.del.tryAgain']}
          </button>
        </div>
      ) : null}
      {total === null && !failure ? <p role="status">{words['l3.del.loading']}</p> : null}
      {total === 0 ? <p className="ux-empty">{words['l3.del.managed.empty']}</p> : null}
      {total !== null && rows.length > 0 ? (
        <>
          <p className="del-summary" role="status">
            {fill(words['l3.del.managed.showing'], { shown: rows.length, total })}
          </p>
          <ul className="del-rows">
            {rows.map((row, index) => (
              <li key={row.id} className="del-row">
                <a
                  className="del-row-title"
                  href={programmeHref('corridra', tenant, row.id, Math.floor(index / 100) * 100)}
                >
                  {row.name}
                </a>
                <p className="del-row-line">{row.reportingPurpose}</p>
                <p className="del-row-facts">
                  <span>
                    {words['l3.del.created']}{' '}
                    <time dateTime={row.createdAt}>{formatDate(row.createdAt)}</time>
                  </span>
                </p>
              </li>
            ))}
          </ul>
          {rows.length < total ? (
            <div className="del-actions">
              <button
                type="button"
                className="button button-secondary"
                disabled={busy}
                onClick={() => void load(rows.length)}
              >
                {busy ? words['l3.del.loading'] : words['l3.del.loadMore']}
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

const pageStates = ['OPEN', 'CLOSED', 'ENDED', 'PAUSED', 'WITHDRAWN'] as const;

/** Today as a calendar day in the reader's own zone, for the organiser's-dates filter. */
const today = () => new Intl.DateTimeFormat('en-CA').format(new Date());

function IndependentList({ tenant, offered }: { tenant: string; offered: boolean }) {
  const [rows, setRows] = useState<DeskProgramme[]>([]);
  const [page, setPage] = useState<{ total: number; nextAfter: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [state, setState] = useState('');
  const [archived, setArchived] = useState('');
  const [dates, setDates] = useState('');
  const run = useRef(0);
  async function load(after: string | null) {
    if (busy) return;
    const token = ++run.current;
    setBusy(true);
    setFailure(null);
    try {
      const fresh = await readIndependent(tenant, after);
      if (token !== run.current) return;
      setRows((current) =>
        after === null ? fresh.programmes : mergeById(current, fresh.programmes, 'programmeId'),
      );
      setPage({ total: fresh.total, nextAfter: fresh.nextAfter });
    } catch (error) {
      if (token !== run.current) return;
      setFailure(readFailure(error, words['l3.del.independent.failed']).text);
    } finally {
      if (token === run.current) setBusy(false);
    }
  }
  if (!offered)
    return (
      <AccessState kind="unavailable">
        <p>{words['l3.del.independent.unavailable']}</p>
      </AccessState>
    );
  // The archived filter is offered only when the lifecycle module answered for the programmes loaded.
  const archivedKnown = rows.some((row) => row.archived !== undefined);
  const shown = filterIndependent(
    rows,
    {
      pageState: state || undefined,
      archived: archived === '' || !archivedKnown ? undefined : archived === 'yes',
      dates: dates === '' ? undefined : (dates as 'upcoming' | 'running' | 'finished'),
    },
    today(),
  );
  return (
    <section className="del-list" aria-labelledby="del-independent-title">
      <h2 id="del-independent-title" className="sr-only">
        {words['l3.del.view.independent']}
      </h2>
      <p className="del-intro">{words['l3.del.independent.intro']}</p>
      {page === null ? (
        <div className="del-actions">
          <button type="button" className="button" disabled={busy} onClick={() => void load(null)}>
            {busy ? words['l3.del.loading'] : words['l3.del.independent.load']}
          </button>
        </div>
      ) : null}
      {failure ? <p role="alert">{failure}</p> : null}
      {page === null && !failure ? <p role="status">{words['l3.del.independent.choose']}</p> : null}
      {page && page.total === 0 ? (
        <p className="ux-empty">{words['l3.del.independent.empty']}</p>
      ) : null}
      {page && rows.length > 0 ? (
        <>
          <fieldset className="del-filters">
            <legend className="sr-only">{words['l3.del.independent.filters']}</legend>
            <label>
              <span>{words['l3.del.filter.state']}</span>
              <select value={state} onChange={(event) => setState(event.target.value)}>
                <option value="">{words['l3.del.filter.all']}</option>
                {pageStates.map((value) => (
                  <option key={value} value={value}>
                    {pageStateWords(value)}
                  </option>
                ))}
              </select>
            </label>
            {archivedKnown ? (
              <label>
                <span>{words['l3.del.filter.archived']}</span>
                <select value={archived} onChange={(event) => setArchived(event.target.value)}>
                  <option value="">{words['l3.del.filter.all']}</option>
                  <option value="yes">{words['l3.del.filter.archivedYes']}</option>
                  <option value="no">{words['l3.del.filter.archivedNo']}</option>
                </select>
              </label>
            ) : null}
            <label>
              <span>{words['l3.del.filter.dates']}</span>
              <select value={dates} onChange={(event) => setDates(event.target.value)}>
                <option value="">{words['l3.del.filter.all']}</option>
                <option value="upcoming">{words['l3.del.filter.upcoming']}</option>
                <option value="running">{words['l3.del.filter.running']}</option>
                <option value="finished">{words['l3.del.filter.finished']}</option>
              </select>
            </label>
          </fieldset>
          <p className="del-summary" role="status">
            {fill(words['l3.del.independent.showing'], {
              shown: shown.length,
              loaded: rows.length,
              total: page.total,
            })}
            {page.nextAfter ? ` ${words['l3.del.filter.loadedOnly']}` : ''}
          </p>
          <p className="del-note">{words['l3.del.applicationsNote']}</p>
          <ul className="del-rows">
            {shown.map((row) => (
              <li key={row.programmeId} className="del-row">
                <a
                  className="del-row-title"
                  href={programmeHref('independent', tenant, row.programmeId)}
                  dir="auto"
                >
                  {row.title}
                </a>
                <p className="del-row-line">
                  {words['l3.del.organiser']}: <span dir="auto">{row.organiser}</span>
                </p>
                <p className="del-row-facts">
                  <span className="ux-badge">{pageStateWords(row.pageState)}</span>
                  <span>
                    {words['l3.del.datesStated']}:{' '}
                    {row.startsOn && row.endsOn
                      ? fill(words['l3.del.dateRange'], {
                          start: formatDate(dayOf(row.startsOn), { timeZone: 'UTC' }),
                          end: formatDate(dayOf(row.endsOn), { timeZone: 'UTC' }),
                        })
                      : words['l3.del.noDates']}
                  </span>
                  <span>
                    {words['l3.del.applications']}: {applicationTotal(row)}
                  </span>
                  <span>
                    {words['l3.del.registrations']}: {row.counts.registrations}
                  </span>
                </p>
              </li>
            ))}
          </ul>
          {page.nextAfter ? (
            <div className="del-actions">
              <button
                type="button"
                className="button button-secondary"
                disabled={busy}
                onClick={() => void load(page.nextAfter)}
              >
                {busy ? words['l3.del.loading'] : words['l3.del.loadMore']}
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

function ApplicationsLink({ href }: { href: string | null }) {
  if (!href)
    return (
      <AccessState kind="unavailable">
        <p>{words['l3.del.applications.off']}</p>
      </AccessState>
    );
  return (
    <section className="del-list" aria-labelledby="del-applications-title">
      <h2 id="del-applications-title" className="sr-only">
        {words['l3.del.view.applications']}
      </h2>
      <p className="del-intro">{words['l3.del.applications.intro']}</p>
      <p>
        <a className="text-link" href={href}>
          {words['l3.del.applications.open']}
        </a>
      </p>
    </section>
  );
}
