'use client';
// One approved company, read-only (customer account v18, the company page). Nothing about the company is in the page
// the server sends: like the Companies list, it is read here, held only while the page is shown, cleared when the
// page is hidden and gone at the earlier of the read's expiry and 60 seconds (company-scope.ts). The read has no
// company-by-id route, so the pages of the list's read are walked, a bounded number, until this company is found.
import { realCustomerInput } from '@corridra/domain/customer-input-mode';
import { useCallback, useState } from 'react';
import { Place } from '../../../components/ux/flag';
import {
  acceptableCompanyPage,
  companyReadOutcome,
  companyWalkPageCap,
  fetchCompanyPage,
  type Company,
} from '../../../lib/ux/company-page';
import { companyRoles, companyRoleText, companyTrustLabel } from '../../../lib/ux/company-roles';
import { BackContext } from '../delegations/context-line';
import { companiesTitle } from '../frame-copy';
import { StatusPill } from '../move/status-pill';
import { placeName } from '../request-words';
import { CompanyHelpLink, ReportsCell } from './company-portfolio';
import { useCompanyScope, useScopeEvents } from './company-scope';
import './company-detail.css';

type Props = {
  /** The company id from the address (64 hex characters; the page has already refused anything else). */
  id: string;
  subject: string;
  issuer: string;
  serviceRequestsEnabled?: boolean;
};
type Status = 'loading' | 'ready' | 'failed' | 'denied' | 'unavailable' | 'expired';

export function CompanyDetail(props: Props) {
  return <ScopedDetail key={props.issuer + ':' + props.subject + ':' + props.id} {...props} />;
}

/** The facts of the one company, all from its approved report contexts (the same words as the Companies list). */
function CompanyFacts({
  company,
  serviceRequestsEnabled,
}: {
  company: Company;
  serviceRequestsEnabled: boolean;
}) {
  const first = company.contexts[0]!;
  const trust = companyTrustLabel(first.verification);
  const cameFrom = [...new Set(company.contexts.map((c) => c.missionTitle))];
  return (
    <>
      {realCustomerInput() ? null : <p className="co18-note">Sample data only.</p>}
      <div className="co18-card">
        <dl className="co18-facts">
          <div className="co18-fact">
            <dt>Role</dt>
            <dd lang="en">{companyRoleText(companyRoles(company.contexts))}</dd>
          </div>
          <div className="co18-fact">
            <dt>Country</dt>
            <dd>
              <Place value={first.country} name={placeName(first.country)} />
            </dd>
          </div>
          <div className="co18-fact">
            <dt>Came from</dt>
            <dd>
              <ul className="co18-sources">
                {cameFrom.map((title) => (
                  <li key={title} dir="auto">
                    {title}
                  </li>
                ))}
              </ul>
            </dd>
          </div>
          <div className="co18-fact">
            <dt>How far checked</dt>
            <dd>
              <StatusPill words={trust ?? 'Not stated'} tone={trust ? 'info' : 'unknown'} />
            </dd>
          </div>
          <div className="co18-fact">
            <dt>Approved Reports</dt>
            <dd>
              <ReportsCell company={company} />
            </dd>
          </div>
        </dl>
        {serviceRequestsEnabled ? (
          <p className="co18-help">
            <CompanyHelpLink company={company} />
          </p>
        ) : null}
      </div>
    </>
  );
}

function ScopedDetail({ id, subject, issuer, serviceRequestsEnabled = false }: Props) {
  const [company, setCompany] = useState<Company | null>(null),
    [status, setStatus] = useState<Status>('loading'),
    [busy, setBusy] = useState(false);
  const scope = useCompanyScope();
  const clear = useCallback(() => {
    setCompany(null);
    scope.forget();
  }, [scope]);
  const load = useCallback(async () => {
    const task = scope.begin();
    try {
      let after: string | undefined;
      for (let walked = 0; walked < companyWalkPageCap; walked++) {
        const response = await fetchCompanyPage(subject, issuer, after, task.signal);
        if (!scope.live(task)) return;
        const outcome = companyReadOutcome(response);
        if (outcome === 'denied' || outcome === 'unavailable') {
          clear();
          setStatus(outcome);
          return;
        }
        if (outcome === 'failed') throw Error('Companies unavailable');
        const data: unknown = await response.json();
        if (!scope.live(task)) return;
        if (!acceptableCompanyPage(data, after, scope.cursors)) throw Error('Invalid company page');
        scope.arm(data.expiresAt, walked > 0, () => {
          clear();
          setStatus('expired');
          setBusy(false);
        });
        if (data.nextAfter) scope.cursors.add(data.nextAfter);
        // A context that has expired is not shown; a company left with none is not found.
        const contexts = data.companies
          .find((c) => c.id === id)
          ?.contexts.filter((c) => Date.parse(c.expiresAt) > Date.now());
        if (contexts?.length) {
          setCompany({ id, contexts });
          setStatus('ready');
          return;
        }
        if (data.nextAfter === null) break;
        after = data.nextAfter;
      }
      // Not found, or not found within the walk: the same words as any failed read, so the page says nothing about
      // which companies exist.
      throw Error('Company absent from the read');
    } catch {
      if (scope.live(task)) {
        clear();
        setStatus('failed');
      }
    } finally {
      if (scope.live(task)) setBusy(false);
    }
  }, [id, subject, issuer, clear, scope]);
  const reset = useCallback(() => {
    setBusy(false);
    setStatus('loading');
  }, []);
  const visible = useScopeEvents(scope, { load, clear, reset });
  const name = visible && status === 'ready' && company ? company.contexts[0]!.company : null;
  const tryAgain = (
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
  );
  return (
    <div className="co18">
      <BackContext
        href="/account/companies"
        label="Companies"
        here={name ? <span dir="auto">{name}</span> : undefined}
      />
      <h1 className="co18-title" dir="auto" lang={name ? undefined : 'en'}>
        {name ?? companiesTitle}
      </h1>
      {!visible ? (
        <p role="status">Company details are hidden. Access will be checked when you return.</p>
      ) : (
        <>
          {status === 'loading' && <p role="status">Checking approved companies…</p>}
          {status === 'denied' && (
            <>
              <p role="alert">
                Company access could not be confirmed. Return to your account and check your access.
              </p>
              <a className="text-link" href="/account">
                Return to your account
              </a>
            </>
          )}
          {status === 'unavailable' && <p role="status">Approved companies are unavailable.</p>}
          {status === 'failed' && (
            <>
              <p role="alert">Companies could not be loaded.</p>
              {tryAgain}
            </>
          )}
          {status === 'expired' && (
            <>
              <p role="status">
                Refresh to check company access again. Earlier details have been cleared.
              </p>
              {tryAgain}
            </>
          )}
          {status === 'ready' && company && (
            <>
              <CompanyFacts company={company} serviceRequestsEnabled={serviceRequestsEnabled} />
              <p className="co18-note">
                Only approved report information is shown. Company research and commercial authoring
                are not available here yet.
              </p>
            </>
          )}
        </>
      )}
    </div>
  );
}
