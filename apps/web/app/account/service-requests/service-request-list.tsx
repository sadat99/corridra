'use client';
import '../page-budget.css';
import './service-request.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  basisText,
  callServiceApi,
  contextText,
  helpDateTimeText,
  problemText,
  statusLabel,
  validCatalogue,
  validList,
  type CatalogueResult,
  type ListResult,
} from './service-request-client';
import { workspacePath } from '../../../lib/workspace-choice';

type Props = { subject: string; issuer: string; workspaceId: string };

export function ServiceRequestList(props: Props) {
  return (
    <ScopedList key={props.issuer + ':' + props.subject + ':' + props.workspaceId} {...props} />
  );
}
function ScopedList({ subject, issuer, workspaceId }: Props) {
  const [list, setList] = useState<ListResult | null>(null),
    [catalogue, setCatalogue] = useState<CatalogueResult | null>(null),
    [state, setState] = useState<'loading' | 'ready' | 'error' | 'denied' | 'off'>('loading'),
    [message, setMessage] = useState(''),
    [more, setMore] = useState(false);
  const task = useRef<AbortController | null>(null);
  const load = useCallback(
    async (after?: string) => {
      task.current?.abort();
      const controller = new AbortController();
      task.current = controller;
      const scope = { subject, issuer };
      const result = await callServiceApi<ListResult>(
        scope,
        { scope: 'list', workspaceId, pageSize: '20', ...(after ? { after } : {}) },
        null,
        validList,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (!result.ok) {
        setList(null);
        setState(
          result.status === 401 || result.status === 403
            ? 'denied'
            : result.status === 503
              ? 'off'
              : 'error',
        );
        setMessage(problemText(result.status, 'load your help requests'));
        return;
      }
      if (result.data.workspaceId !== workspaceId) {
        setState('error');
        setMessage('The answer did not match this workspace. Reload the page.');
        return;
      }
      setList((prior) =>
        after && prior
          ? { ...result.data, requests: [...prior.requests, ...result.data.requests] }
          : result.data,
      );
      setState('ready');
      setMessage('');
      const services = await callServiceApi<CatalogueResult>(
        scope,
        { scope: 'catalogue' },
        null,
        validCatalogue,
        controller.signal,
      );
      if (!controller.signal.aborted && services.ok) setCatalogue(services.data);
    },
    [subject, issuer, workspaceId],
  );
  useEffect(() => {
    void Promise.resolve().then(() => load());
    return () => task.current?.abort();
  }, [load]);
  return (
    <section aria-label="Help requests" className="account-compact">
      <p>
        Ask for paid local help from a place you already work in, such as a programme, a private
        request or an approved company. We send you a quote first. Accepting a quote records your
        order intent only: nothing is charged and billing is not switched on.
      </p>
      {state === 'loading' && <p role="status">Loading your help requests…</p>}
      {state !== 'loading' && state !== 'ready' && (
        <div className="ux-state" data-state={state === 'denied' ? 'denied' : 'unavailable'}>
          <p className="ux-state-label">
            {state === 'denied' ? 'Access required' : 'Temporarily unavailable'}
          </p>
          <div role="alert">{message}</div>
          <div className="ux-state-actions">
            {state === 'error' && (
              <button type="button" className="button button-secondary" onClick={() => void load()}>
                Try Again
              </button>
            )}
            <a className="text-link" href="/account">
              Return to your account
            </a>
          </div>
        </div>
      )}
      {state === 'ready' && list && (
        <div className="account-split account-compact">
          <div>
            <h2>Your help requests</h2>
            {list.requests.length === 0 ? (
              <div className="ux-state" data-state="empty">
                <p className="ux-state-label">No requests yet</p>
                <div role="status">
                  {list.canRequest
                    ? 'Nothing has been requested in this workspace yet. Choose where you need help below.'
                    : 'Nothing has been requested in this workspace yet. Only an owner or admin can ask for help.'}
                </div>
              </div>
            ) : (
              <ul className="sr-rows">
                {list.requests.map((r) => {
                  const label = statusLabel[r.status];
                  return (
                    <li key={r.id}>
                      <h3>
                        <a href={'/account/service-requests/' + workspaceId + '/' + r.id}>
                          {r.serviceTitle}
                        </a>
                      </h3>
                      <p>
                        <span className="ux-status" data-tone={label.tone}>
                          {label.text}
                        </span>
                      </p>
                      <p>
                        {contextText[r.contextKind]}: {r.contextLabel}
                      </p>
                      <p>
                        {r.region} · updated{' '}
                        <time dateTime={r.updatedAt}>{helpDateTimeText(r.updatedAt)}</time>
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
            {list.nextAfter && (
              <button
                type="button"
                className="button button-secondary"
                disabled={more}
                onClick={() => {
                  setMore(true);
                  void load(list.nextAfter ?? undefined).finally(() => setMore(false));
                }}
              >
                Show Older Requests
              </button>
            )}
          </div>
          <div>
            {catalogue && catalogue.services.length > 0 && (
              <details className="account-fold">
                <summary>What we can help with</summary>
                <ul>
                  {catalogue.services.map((s) => (
                    <li key={s.key}>
                      <strong>{s.title}</strong> · {basisText[s.quoteBasis]}
                      <br />
                      {s.summary}
                      <br />
                      Where: {s.regions.join(', ')}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {list.canRequest && (
              <section aria-labelledby="start-help-title" className="sr-part">
                <h3 id="start-help-title">Ask for help</h3>
                <p>
                  Help is requested from the place it is about. Open one and choose Request help.
                </p>
                <ul className="ux-link-list">
                  <li>
                    <a href={workspacePath('programmes', workspaceId)}>
                      A programme in this workspace
                    </a>
                  </li>
                  <li>
                    {/* The rule reads this page address as the new company page's (/account/companies/[companyId]). */}
                    {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                    <a href="/account/companies">An approved company</a>
                  </li>
                  <li>
                    <a href="/account?view=work#customer-requests">A private request</a>
                  </li>
                </ul>
              </section>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
