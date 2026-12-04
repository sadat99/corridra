'use client';
import { realCustomerInput } from '@corridra/domain/customer-input-mode';
import { useCallback, useState, type ReactNode } from 'react';
import { EmptyState } from '../../../components/ux/empty-state';
import { Place } from '../../../components/ux/flag';
import {
  acceptableCompanyPage,
  companyReadOutcome,
  fetchCompanyPage,
  joinCompanyPages,
  type Company,
  type Context,
} from '../../../lib/ux/company-page';
import { v18CompanyWords } from '../../../lib/ux/account-v18-words';
import { placeName } from '../request-words';
import { useCompanyScope, useScopeEvents } from './company-scope';
import { CompanyListV18, LabelKey } from './company-list-v18';
import './company-table.css';
import './company-list-v18.css';
type Props = {
  subject: string;
  issuer: string;
  serviceRequestsEnabled?: boolean;
  /** The one action of the empty state (the page passes a link to the company profiles when they are on). */
  emptyAction?: ReactNode;
  /** CORRIDRA_UX_ACCOUNT_V18 (live by default): the Fit and Evidence columns. False is the earlier table and words. */
  v18?: boolean;
};
/** One approved report context of a company, as a disclosure (the same on every design). */
function ContextDetails({ context }: { context: Context }) {
  return (
    <details>
      <summary>{context.missionTitle}</summary>
      <p>
        Approved name: {context.company} (
        <Place value={context.country} name={placeName(context.country)} />)
      </p>
      <p>{context.objective}</p>
      <p>
        Fit: {(context.fit ?? 'not supplied').toLowerCase()} · {context.rationale}
      </p>
      <p>Uncertainty: {context.uncertainty}</p>
      <p>Evidence gaps: {context.gaps}</p>
      <p>{context.verification}</p>
      <a className="text-link" href={'/account/missions/' + context.resourceId}>
        Open approved commercial report
      </a>
    </details>
  );
}

/** The approved reports cell: how many, then one disclosure per context. */
export function ReportsCell({ company }: { company: Company }) {
  return (
    <>
      <p>
        {company.contexts.length} approved{' '}
        {company.contexts.length === 1 ? 'report context' : 'report contexts'}
      </p>
      {company.contexts.map((context) => (
        <ContextDetails key={context.resourceId + ':' + context.targetId} context={context} />
      ))}
    </>
  );
}

/** The one request for help about a company, as the list and the company page both draw it. */
export function CompanyHelpLink({ company }: { company: Company }) {
  return (
    <a
      className="text-link"
      href={'/account/service-requests/new?kind=company&ref=' + encodeURIComponent(company.id)}
    >
      Request help with this company
    </a>
  );
}

function HelpCell({ company }: { company: Company }) {
  return (
    <td className="ux-co-actions">
      <CompanyHelpLink company={company} />
    </td>
  );
}

export function CompanyPortfolio(props: Props) {
  return <ScopedPortfolio key={props.issuer + ':' + props.subject} {...props} />;
}
function ScopedPortfolio({
  subject,
  issuer,
  serviceRequestsEnabled = false,
  emptyAction,
  v18 = true,
}: Props) {
  const [rows, setRows] = useState<Company[]>([]),
    [next, setNext] = useState<string | null>(null),
    [scopes, setScopes] = useState(0),
    [unavailable, setUnavailable] = useState(0),
    [query, setQuery] = useState('');
  const [status, setStatus] = useState<
      'loading' | 'ready' | 'failed' | 'denied' | 'unavailable' | 'expired'
    >('loading'),
    [busy, setBusy] = useState(false);
  const scope = useCompanyScope();
  const clear = useCallback(() => {
    setRows([]);
    setNext(null);
    setScopes(0);
    setUnavailable(0);
    setQuery('');
    scope.forget();
  }, [scope]);
  const load = useCallback(
    async (after?: string) => {
      const task = scope.begin();
      try {
        const response = await fetchCompanyPage(subject, issuer, after, task.signal);
        if (!scope.live(task)) return;
        const outcome = companyReadOutcome(response);
        if (outcome === 'denied') {
          clear();
          setStatus('denied');
          return;
        }
        if (outcome === 'unavailable') {
          clear();
          setStatus('unavailable');
          return;
        }
        if (outcome === 'failed') throw Error('Companies unavailable');
        const data: unknown = await response.json();
        if (!scope.live(task)) return;
        if (!acceptableCompanyPage(data, after, scope.cursors)) throw Error('Invalid company page');
        scope.arm(data.expiresAt, Boolean(after), () => {
          clear();
          setStatus('expired');
          setBusy(false);
        });
        if (data.nextAfter) scope.cursors.add(data.nextAfter);
        setRows((old) => (after ? joinCompanyPages(old, data.companies) : data.companies));
        setNext(data.nextAfter);
        setScopes((n) => (after ? n + data.scopesRead : data.scopesRead));
        setUnavailable((n) => (after ? n + data.unavailableScopes : data.unavailableScopes));
        setStatus('ready');
      } catch {
        if (scope.live(task)) {
          clear();
          setStatus('failed');
        }
      } finally {
        if (scope.live(task)) setBusy(false);
      }
    },
    [subject, issuer, clear, scope],
  );
  const reset = useCallback(() => {
    setBusy(false);
    setStatus('loading');
  }, []);
  const visible = useScopeEvents(scope, { load, clear, reset });
  if (!visible)
    return <p role="status">Company details are hidden. Access will be checked when you return.</p>;
  const search = query.trim().toLocaleLowerCase();
  const found = rows.filter((c) =>
    c.contexts.some((x) =>
      [x.company, x.country, x.missionTitle, x.objective]
        .join(' ')
        .toLocaleLowerCase()
        .includes(search),
    ),
  );
  const shown = found;
  // Nothing approved to list: the page shows an empty state and nothing to go back to or refresh.
  const empty = status === 'ready' && rows.length === 0;
  return (
    <section
      className="delivery-view ux-saved-commercial-report"
      aria-label="Your approved company portfolio"
    >
      {v18 ? (
        // The page's lead says where companies come from; only the sample notice stays.
        realCustomerInput() ? null : (
          <p lang="en">Sample data only.</p>
        )
      ) : (
        <p>
          {realCustomerInput()
            ? 'Your submitted information. These companies come from your saved, approved mission reports. Each mission keeps its own qualification and commercial purpose. Open its report for current approved commercial detail.'
            : 'Sample data only. These companies come from your saved, approved mission reports. Each mission keeps its own qualification and commercial purpose. Open its report for current approved commercial detail.'}{' '}
        </p>
      )}
      {status === 'loading' && <p role="status">Checking approved companies…</p>}
      {status === 'denied' && (
        <p role="alert">
          Company access could not be confirmed. Return to your account and check your access.
        </p>
      )}
      {status === 'unavailable' && <p role="status">Approved companies are unavailable.</p>}
      {status === 'failed' && (
        <>
          <p role="alert" lang={v18 ? 'en' : undefined}>
            {v18 ? v18CompanyWords.loadError : 'Companies could not be loaded.'}
          </p>
          <button
            type="button"
            className="button button-secondary"
            disabled={busy}
            onClick={() => {
              clear();
              setBusy(true);
              setStatus('loading');
              void load();
            }}
          >
            Try Again
          </button>
        </>
      )}
      {status === 'expired' && (
        <p role="status">
          Refresh to check company access again. Earlier details have been cleared.
        </p>
      )}
      {status === 'ready' && (
        <>
          {!empty && !v18 && (
            <p className="ux-summary">
              {rows.length} approved {rows.length === 1 ? 'company' : 'companies'} from {scopes}{' '}
              saved mission {scopes === 1 ? 'report' : 'reports'} checked.
              {next ? ' More mission reports have not been loaded.' : ''}
            </p>
          )}
          {unavailable > 0 && (
            <p>
              {unavailable} saved {unavailable === 1 ? 'report is' : 'reports are'} unavailable. No
              company details from those reports are shown.
            </p>
          )}
          {rows.length > (v18 ? 8 : 0) && (
            <label className="field">
              Search loaded companies
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
          )}
          {empty &&
            (v18 ? (
              <div className="co18-empty" lang="en">
                <strong>{v18CompanyWords.emptyTitle}</strong>
                <p>{v18CompanyWords.emptyLine}</p>
              </div>
            ) : (
              <EmptyState icon="company" action={emptyAction}>
                No companies are approved in these saved mission reports yet.
              </EmptyState>
            ))}
          {rows.length > 0 && shown.length === 0 && (
            <p className="ux-empty">No loaded companies match this search.</p>
          )}
          {shown.length > 0 && v18 && (
            <>
              <CompanyListV18 companies={shown.slice(0, 50)} />
              <LabelKey />
            </>
          )}
          {shown.length > 0 && !v18 && (
            <table className="ux-co-table">
              <caption className="sr-only">Approved companies</caption>
              <thead>
                <tr>
                  <th scope="col">Company</th>
                  <th scope="col">Country</th>
                  <th scope="col">Approved Reports</th>
                  {serviceRequestsEnabled && (
                    <th scope="col">
                      <span className="sr-only">Actions</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {shown.slice(0, 50).map((company) => (
                  <tr key={company.id}>
                    <th scope="row">{company.contexts[0].company}</th>
                    <td>
                      <Place
                        value={company.contexts[0].country}
                        name={placeName(company.contexts[0].country)}
                      />
                    </td>
                    <td>
                      <ReportsCell company={company} />
                    </td>
                    {serviceRequestsEnabled && <HelpCell company={company} />}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {shown.length > 50 && (
            <p>Showing the first 50 matches. Narrow the search to find another loaded company.</p>
          )}
          {next && (
            <button
              type="button"
              className="text-link"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                void load(next);
              }}
            >
              Load Companies From More Missions
            </button>
          )}
        </>
      )}
      {status !== 'loading' && status !== 'failed' && !empty && (
        <button
          type="button"
          className="text-link"
          disabled={busy}
          onClick={() => {
            clear();
            setBusy(true);
            setStatus('loading');
            void load();
          }}
        >
          Refresh Approved Companies
        </button>
      )}
      {!v18 && (
        <p>
          Only approved report information is shown. Company research and commercial authoring are
          not available here yet.
        </p>
      )}
    </section>
  );
}
