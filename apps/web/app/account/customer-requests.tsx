'use client';
import { useState, type ReactNode } from 'react';
import { RefreshButton } from './refresh-button';
import { StatusChip } from '../../components/ux/status-chip';
import { customerStatusLabel } from '../../lib/ux/customer-road';
import { Dialog } from '../../components/ux/dialog';
import { SegmentedFilter } from '../../components/ux/segmented-filter';
import { emptySavedWords, scopeSavedRequests } from './saved-requests-scope';
import {
  reasonLength,
  savedTime as time,
  savedTitle,
  canWithdraw,
  useSavedRequests,
  type RequestRow,
} from './use-saved-requests';

// The earlier "Saved requests" section, drawn where customer account v18 is off. Its reads, commands and rules are the
// hook's (use-saved-requests.ts); the one My Work list of v18 draws the same records in place (my-work-requests.tsx).
const readFilter = () =>
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('status') === 'withdrawn'
    ? 'withdrawn'
    : 'active';

/**
 * Customer account v18: the business Acting for, when one is chosen. Its saved requests are shown, with the page's
 * note ("Showing <business>. Show All Businesses") under the intro. The note arrives as an element so this file
 * imports nothing from the header (the component runs in a bare fixture page as well).
 */
type ShownBusiness = { id: string; note: ReactNode } | null;

export function CustomerRequests(props: {
  subject: string;
  issuer: string;
  statuses: readonly string[];
  canSubmit?: boolean;
  detailsEnabled?: boolean;
  business?: ShownBusiness;
}) {
  return <PrivateRequests key={props.issuer + ':' + props.subject} {...props} />;
}
function PrivateRequests({
  subject,
  issuer,
  statuses,
  canSubmit = false,
  detailsEnabled = false,
  business = null,
}: {
  subject: string;
  issuer: string;
  statuses: readonly string[];
  canSubmit?: boolean;
  detailsEnabled?: boolean;
  business?: ShownBusiness;
}) {
  const { status, requests, nextAfter, busy, wd, working, note, setNote, undo, decide, load } =
    useSavedRequests({ subject, issuer, statuses });
  const [filter, setFilter] = useState<'active' | 'withdrawn'>(readFilter);
  const [asking, setAsking] = useState<RequestRow | null>(null);
  const [reason, setReason] = useState('');
  const title = savedTitle;
  function chooseFilter(next: 'active' | 'withdrawn') {
    setFilter(next);
    const url = new URL(window.location.href);
    if (next === 'withdrawn') url.searchParams.set('status', 'withdrawn');
    else url.searchParams.delete('status');
    window.history.replaceState(null, '', url);
  }
  // With a business chosen (v18), only its saved requests are listed; the note under the intro says so.
  const { ofBusiness, loadedWithdrawn, withdrawnCount } = scopeSavedRequests(
    requests,
    business?.id ?? null,
    Object.keys(wd.reasons),
  );
  const showFilter = status === 'ready' && (wd.open || withdrawnCount > 0);
  const visible = showFilter
    ? ofBusiness.filter((one) => (one.withdrawn === true) === (filter === 'withdrawn'))
    : ofBusiness;
  return (
    <section
      aria-labelledby="private-requests-heading"
      className="detail-card ux-account-missions"
      aria-busy={status === 'loading' || busy}
    >
      <div className="ux-section-head">
        <h2 id="private-requests-heading">Saved requests</h2>
        {status !== 'loading' && status !== 'denied' && (
          <RefreshButton label="saved requests" busy={busy} onClick={() => void load()} />
        )}
      </div>
      <p>
        Only requests saved privately to this account appear here. Team membership does not share
        private requests.
      </p>
      {business?.note}
      {status === 'loading' && <p role="status">Loading your saved requests…</p>}
      {status === 'denied' && (
        <div role="alert">
          <p>
            Your private request access could not be confirmed. Sign in again or ask the Corridra
            team about your access.
          </p>
          <a className="text-link" href="/signin">
            Sign in again
          </a>
        </div>
      )}
      {status === 'unavailable' && (
        <p role="status">
          Saved request access is unavailable. Your existing receipts and shared mission links are
          separate.
        </p>
      )}
      {status === 'failed' && (
        <p role="alert">Your saved requests could not be loaded. Try again.</p>
      )}
      {showFilter && (
        <SegmentedFilter
          label="Show"
          value={filter}
          onChange={chooseFilter}
          options={[
            { value: 'active', label: 'Active', count: ofBusiness.length - loadedWithdrawn.length },
            { value: 'withdrawn', label: 'Withdrawn', count: withdrawnCount },
          ]}
        />
      )}
      {undo && (
        <p role="status" className="ux-undo">
          {undo.title} was withdrawn.{' '}
          <button
            type="button"
            className="text-link"
            disabled={working}
            onClick={() => {
              const request = requests.find((one) => one.id === undo.id);
              if (request) void decide(request, false);
            }}
          >
            Undo
          </button>
        </p>
      )}
      {status === 'ready' &&
        showFilter &&
        filter === 'withdrawn' &&
        nextAfter &&
        loadedWithdrawn.length < withdrawnCount && (
          <p className="ux-empty">
            Some withdrawn requests are on later pages. Choose Load More Saved Requests to see them.
          </p>
        )}
      {status === 'ready' && visible.length === 0 && (
        <p className="ux-empty">
          {emptySavedWords({
            showFilter,
            filter,
            business: !!business,
            anyLoaded: requests.length > 0,
            more: !!nextAfter,
          })}
        </p>
      )}
      {status === 'ready' &&
        visible.map((request) => (
          <article
            key={request.id}
            className="detail-card"
            aria-label={(request.title ?? 'Request') + ', sent ' + time(request.createdAt)}
          >
            <h3>{request.title ?? 'Request sent ' + time(request.createdAt)}</h3>
            {detailsEnabled && (
              <a className="text-link" href={'/account/requests/' + request.id}>
                Open request details
              </a>
            )}
            <p>
              Sent <time dateTime={request.createdAt}>{time(request.createdAt)}</time>
            </p>
            {request.withdrawn === true && (
              <p>
                You withdrew this request
                {wd.reasons[request.id] && (
                  <>
                    {' on '}
                    <time dateTime={wd.reasons[request.id]!.at}>
                      {time(wd.reasons[request.id]!.at)}
                    </time>
                    . Only you can see your reason: {wd.reasons[request.id]!.reason}
                  </>
                )}
                {!wd.reasons[request.id] && '.'}
              </p>
            )}
            {request.withdrawn === true ? (
              <p>
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={working}
                  onClick={() => void decide(request, false)}
                >
                  Restore Request
                </button>
              </p>
            ) : (
              canWithdraw(wd, request) && (
                <p>
                  <button
                    type="button"
                    className="button button-secondary"
                    disabled={working}
                    onClick={() => {
                      setReason('');
                      setNote(null);
                      setAsking(request);
                    }}
                  >
                    Withdraw Request
                  </button>
                </p>
              )
            )}
            {note?.id === request.id && <p role={note.alert ? 'alert' : 'status'}>{note.text}</p>}
            {request.available && request.progress ? (
              <>
                <p>
                  Status: <StatusChip status={customerStatusLabel(request.progress.status, true)} />
                </p>
                <p>A saved request is not an accepted engagement, confirmed meeting or deal.</p>
                <h4>Replies from the Corridra team</h4>
                {request.progress.replies.length === 0 ? (
                  <p className="ux-empty">No replies yet.</p>
                ) : (
                  request.progress.replies.map((reply, index) => (
                    <div key={index}>
                      <p>{reply.body}</p>
                      <p>
                        <time dateTime={reply.createdAt}>{time(reply.createdAt)}</time>
                      </p>
                    </div>
                  ))
                )}
              </>
            ) : (
              <p>
                The original request progress is no longer available. Its retention period may have
                ended.
              </p>
            )}
            <details className="ux-journey-disclosure">
              <summary>Request reference</summary>
              <p>{request.id}</p>
            </details>
          </article>
        ))}
      {status === 'ready' && nextAfter && (
        <button
          type="button"
          className="text-link"
          disabled={busy}
          onClick={() => void load(nextAfter)}
        >
          Load More Saved Requests
        </button>
      )}
      {canSubmit ? (
        <p>
          <a className="text-link" href="/account#customer-workspaces">
            New request
          </a>
        </p>
      ) : (
        <p>
          New account request submission is not available here yet. Requests sent through the public
          form still need their private receipt.
        </p>
      )}
      <Dialog
        open={!!asking}
        onClose={() => setAsking(null)}
        title="Withdraw Request?"
        locked={working && !!asking}
      >
        {asking && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (reasonLength(reason) < 10 || reasonLength(reason) > 500) return;
              void decide(asking, true, reason).then((done) => {
                if (done) setAsking(null);
              });
            }}
          >
            <p>
              {title(asking)} stops showing as active work in your account and we stop emailing you
              about it. Nothing is deleted. You can restore it from Withdrawn at any time.
            </p>
            <label className="field">
              Why are you withdrawing it?
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={3}
                required
                aria-describedby="withdraw-reason-help"
              />
            </label>
            <p id="withdraw-reason-help" className="notifications-help">
              10 to 500 characters. Only you can see this reason.
            </p>
            {note?.id === asking.id && note.alert && <p role="alert">{note.text}</p>}
            <div className="ux-dialog-actions">
              <button
                type="button"
                className="button button-secondary"
                data-autofocus=""
                disabled={working}
                onClick={() => setAsking(null)}
              >
                Keep Request
              </button>
              <button
                type="submit"
                className="button button-secondary"
                data-intent="destructive"
                disabled={working || reasonLength(reason) < 10 || reasonLength(reason) > 500}
              >
                {working ? 'Please Wait…' : 'Withdraw Request'}
              </button>
            </div>
          </form>
        )}
      </Dialog>
    </section>
  );
}
