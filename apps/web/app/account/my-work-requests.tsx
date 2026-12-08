'use client';
// The one My Work list on customer account v18: a request row opens in place with what the earlier Saved requests section
// showed (when it was sent, its reference, the team's replies, Open Request Details and Withdraw Request), so there is no
// second list under the first. The reads and commands are the hook's (use-saved-requests.ts), unchanged. A saved record
// that no work row stands for (a withdrawn request, or one whose original progress is gone) is drawn as a row of its own.
import {
  createContext,
  useContext,
  useId,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { StageBar } from '../../components/mr/stage-bar';
import { CorridraIcon } from '../../components/corridra-icon';
import { Dialog } from '../../components/ux/dialog';
import { contentLang } from '../../lib/work-items/view';
import { StatusPill } from './move/status-pill';
import { scopeSavedRequests } from './saved-requests-scope';
import {
  canWithdraw,
  reasonLength,
  savedTime as time,
  savedStatusWords,
  savedTitle,
  useSavedRequests,
  type RequestRow,
} from './use-saved-requests';
import './my-work-v18.css';

/** The words this list adds to the saved-request words that already exist. */
export const myWorkRequestWords = {
  recordsOnly:
    'A saved request is not an accepted engagement, confirmed meeting or deal. Only requests saved privately to this account appear here. Team membership does not share private requests.',
  loading: 'Loading your saved requests…',
  failed: 'Your saved requests could not be loaded.',
  tryAgain: 'Try Again',
  savedRecord: 'Saved record',
  withdrawn: 'Withdrawn',
  gone: 'The original request progress is no longer available. Its retention period may have ended.',
  openDetails: 'Open Request Details',
  openRoom: 'Open the Request',
  copy: 'Copy Reference',
  replies: (count: number) => `${count} ${count === 1 ? 'reply' : 'replies'}`,
} as const;

type Saved = ReturnType<typeof useSavedRequests>;
type Shared = {
  saved: Saved;
  detailsEnabled: boolean;
  /** The ids of the requests the work rows already stand for. */
  listed: ReadonlySet<string>;
  businessId: string | null;
  /** No work list is read (workspaces are off): every saved request is a row of its own. */
  standalone: boolean;
  ask: (request: RequestRow) => void;
};
const Shared = createContext<Shared | null>(null);

export function MyWorkRequests(props: {
  subject: string;
  issuer: string;
  statuses: readonly string[];
  detailsEnabled?: boolean;
  /** The request ids of the work rows, to tell a saved record with no row from one that has. */
  listed: readonly string[];
  businessId?: string | null;
  standalone?: boolean;
  children: ReactNode;
}) {
  return <Island key={props.issuer + ':' + props.subject} {...props} />;
}

function Island({
  subject,
  issuer,
  statuses,
  detailsEnabled = false,
  listed,
  businessId = null,
  standalone = false,
  children,
}: {
  subject: string;
  issuer: string;
  statuses: readonly string[];
  detailsEnabled?: boolean;
  listed: readonly string[];
  businessId?: string | null;
  standalone?: boolean;
  children: ReactNode;
}) {
  const saved = useSavedRequests({ subject, issuer, statuses });
  const { status, nextAfter, busy, working, note, setNote, decide, load } = saved;
  const [asking, setAsking] = useState<RequestRow | null>(null);
  const [reason, setReason] = useState('');
  const ask = (request: RequestRow) => {
    setReason('');
    setNote(null);
    setAsking(request);
  };
  return (
    <Shared.Provider
      value={{ saved, detailsEnabled, listed: new Set(listed), businessId, standalone, ask }}
    >
      {children}
      {status === 'ready' && nextAfter && (
        <button
          type="button"
          className="work18-more"
          lang="en"
          disabled={busy}
          onClick={() => void load(nextAfter)}
        >
          Load More Saved Requests
        </button>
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
              {savedTitle(asking)} stops showing as active work in your account and we stop emailing
              you about it. Nothing is deleted. You can restore it from Withdrawn at any time.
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
    </Shared.Provider>
  );
}

/** The sentence about what a saved request is, once, and what the read says: loading, denied, unavailable, failed (Try Again), Undo. */
export function SavedRequestsNote() {
  const shared = useContext(Shared);
  if (!shared) return null;
  const { status, requests, busy, working, undo, decide, retry, note } = shared.saved;
  // A restored request with no work row leaves the record rows; its answer is said here, so it is never lost.
  const noted = note ? requests.find((one) => one.id === note.id) : undefined;
  const lost = !!note && (!noted || !drawnAsRecord(shared, noted)) && !shared.listed.has(note.id);
  return (
    <>
      <p className="work18-quiet" lang="en">
        {myWorkRequestWords.recordsOnly}
      </p>
      {status === 'loading' && (
        <p role="status" className="work18-quiet" lang="en">
          {myWorkRequestWords.loading}
        </p>
      )}
      {status === 'denied' && (
        <div role="alert" className="work-note" lang="en">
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
        <p role="status" className="work-note" lang="en">
          Saved request access is unavailable. Your existing receipts and shared mission links are
          separate.
        </p>
      )}
      {status === 'failed' && (
        <div role="alert" className="work-note" lang="en">
          <p>{myWorkRequestWords.failed}</p>
          <button type="button" className="text-link" disabled={busy} onClick={retry}>
            {myWorkRequestWords.tryAgain}
          </button>
        </div>
      )}
      {undo && (
        <p role="status" className="work18-quiet ux-undo" lang="en">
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
      {lost && note ? (
        <p role={note.alert ? 'alert' : 'status'} className="work18-quiet" lang="en">
          {note.text}
        </p>
      ) : null}
    </>
  );
}

/** Whether a saved request is drawn as a record row: no work row stands for it, or the page has no work list. */
const drawnAsRecord = (shared: Shared, request: RequestRow) =>
  shared.standalone ||
  (!shared.listed.has(request.id) && (request.withdrawn === true || !request.available));

/** The saved records no work row stands for, as their own list; nothing at all when there are none. */
export function SavedRecordList({ everything = false }: { everything?: boolean }) {
  const rows = useRecordRows(true);
  const shared = useContext(Shared);
  if (rows.length === 0 && !(everything && shared?.saved.status === 'ready')) return null;
  return rows.length === 0 ? (
    <p className="work18-quiet" lang="en">
      You have no saved requests yet.
    </p>
  ) : (
    <ul className="work18-rows" aria-label="Your saved requests">
      {rows}
    </ul>
  );
}

/** Saved requests with no work list (workspaces off): the same rows, read on their own, in the one-list style. */
export function SavedRequestsOnly(props: {
  subject: string;
  issuer: string;
  statuses: readonly string[];
  detailsEnabled: boolean;
  businessId?: string | null;
}) {
  return (
    <section className="work18" aria-label="Your saved requests">
      <MyWorkRequests {...props} listed={[]} standalone>
        <SavedRequestsNote />
        <SavedRecordList everything />
      </MyWorkRequests>
    </section>
  );
}

/** The saved records no work row stands for, as rows (under All and Other only). Empty outside the island. */
export function useRecordRows(include: boolean): ReactElement[] {
  const shared = useContext(Shared);
  if (!shared || !include || shared.saved.status !== 'ready') return [];
  const { ofBusiness } = scopeSavedRequests(
    shared.saved.requests,
    shared.businessId,
    Object.keys(shared.saved.wd.reasons),
  );
  return ofBusiness
    .filter((request) => drawnAsRecord(shared, request))
    .map((request) => (
      <SavedRecordRow
        key={'record-' + request.id}
        request={request}
        data-search={savedTitle(request) + ' ' + myWorkRequestWords.savedRecord}
      />
    ));
}

function ReasonLine({ request, saved }: { request: RequestRow; saved: Saved }) {
  const given = saved.wd.reasons[request.id];
  return (
    <p>
      You withdrew this request
      {given ? (
        <>
          {' on '}
          <time dateTime={given.at}>{time(given.at)}</time>. Only you can see your reason:{' '}
          {given.reason}
        </>
      ) : (
        '.'
      )}
    </p>
  );
}

function Actions({ request, panel }: { request: RequestRow; panel: boolean }) {
  const shared = useContext(Shared)!;
  const { saved, ask, detailsEnabled } = shared;
  return (
    <div className="work18-det-actions">
      {panel && detailsEnabled && (
        <a className="button move18-btn" href={'/account/requests/' + request.id}>
          {myWorkRequestWords.openDetails}
        </a>
      )}
      {request.withdrawn === true ? (
        <button
          type="button"
          className="button button-secondary"
          disabled={saved.working}
          onClick={() => void saved.decide(request, false)}
        >
          Restore Request
        </button>
      ) : (
        canWithdraw(saved.wd, request) && (
          <button
            type="button"
            className="button button-secondary work18-danger"
            disabled={saved.working}
            onClick={() => ask(request)}
          >
            Withdraw Request
          </button>
        )
      )}
      {saved.note?.id === request.id && (
        <p role={saved.note.alert ? 'alert' : 'status'}>{saved.note.text}</p>
      )}
    </div>
  );
}

function CopyReference({ reference }: { reference: string }) {
  const [said, setSaid] = useState('');
  return (
    <>
      <button
        type="button"
        className="button button-secondary work18-copy"
        onClick={() => {
          void navigator.clipboard
            ?.writeText(reference)
            .then(() => setSaid(reference + ' copied'))
            .catch(() => setSaid('Could not copy. Select the reference and copy it.'));
        }}
      >
        {myWorkRequestWords.copy}
      </button>
      <span role="status" className="work18-quiet">
        {said}
      </span>
    </>
  );
}

function Replies({ request }: { request: RequestRow }) {
  if (!request.available || !request.progress) return <p>{myWorkRequestWords.gone}</p>;
  return (
    <>
      <h4>Replies from the Corridra team</h4>
      {request.progress.replies.length === 0 ? (
        <p className="work18-quiet">No replies yet.</p>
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
  );
}

/** A request row: its title opens the panel in place; nothing on the row is a link. */
export function RequestRowV18({
  id,
  heading,
  line,
  status,
  statusWords,
  dateWords,
  date,
  sentAt,
  reference,
  href,
  'data-search': search,
}: {
  id: string;
  heading: string;
  line: ReactNode;
  status?: string;
  statusWords: string;
  dateWords: string;
  date: string;
  sentAt?: string;
  reference?: string;
  /** The request's own room: a real link in the row, found without opening it. */
  href: string;
  'data-search'?: string;
}) {
  const shared = useContext(Shared);
  const [open, setOpen] = useState(false);
  const panel = useId();
  const request = shared?.saved.requests.find((one) => one.id === id);
  const withdrawn = request?.withdrawn === true;
  const replies = request?.progress?.replies.length ?? 0;
  const sent = request?.createdAt ?? sentAt;
  return (
    <li className="work18-row work18-req" data-search={search}>
      <div className="work18-words">
        <button
          type="button"
          className="work18-title"
          aria-expanded={open}
          aria-controls={panel}
          onClick={() => setOpen((value) => !value)}
        >
          <span lang={contentLang(heading)} dir="auto">
            {heading}
          </span>
        </button>
        {line}
      </div>
      <div className="work18-bar">
        {!withdrawn && status ? <StageBar status={status} name={heading} trackedWords /> : null}
        {replies > 0 ? (
          <span className="work18-reply" lang="en">
            {myWorkRequestWords.replies(replies)}
          </span>
        ) : null}
      </div>
      <StatusPill words={withdrawn ? myWorkRequestWords.withdrawn : statusWords} />
      <p className="work18-date" lang="en">
        {date ? (
          <>
            <span className="sr-only">{dateWords} </span>
            {date}
          </>
        ) : null}
      </p>
      <CorridraIcon name="chevron" className="work18-chev" />
      <div id={panel} className="work18-det" lang="en" hidden={!open}>
        <div className="work18-det-actions">
          <a className="button button-secondary" href={href}>
            {myWorkRequestWords.openRoom}
          </a>
        </div>
        {status && !withdrawn ? (
          <StageBar status={request?.progress?.status ?? status} named />
        ) : null}
        {sent ? (
          <p>
            Sent <time dateTime={sent}>{time(sent)}</time>
          </p>
        ) : null}
        <p>
          Reference <strong dir="auto">{reference ?? id}</strong>
        </p>
        <CopyReference reference={reference ?? id} />
        {request && withdrawn && shared ? (
          <ReasonLine request={request} saved={shared.saved} />
        ) : null}
        {request && !withdrawn ? <Replies request={request} /> : null}
        {request ? (
          <Actions request={request} panel />
        ) : shared?.detailsEnabled ? (
          <div className="work18-det-actions">
            <a className="button move18-btn" href={'/account/requests/' + id}>
              {myWorkRequestWords.openDetails}
            </a>
          </div>
        ) : null}
      </div>
    </li>
  );
}

/** A saved record with no work row: a withdrawn request (Restore) or one whose original progress is gone. */
export function SavedRecordRow({
  request,
  'data-search': search,
}: {
  request: RequestRow;
  'data-search'?: string;
}) {
  const shared = useContext(Shared)!;
  const [open, setOpen] = useState(false);
  const panel = useId();
  const withdrawn = request.withdrawn === true;
  const live = !withdrawn && request.available && !!request.progress;
  const replies = live ? request.progress!.replies.length : 0;
  const heading = request.title ?? 'Request sent ' + time(request.createdAt);
  return (
    <li className="work18-row work18-req" data-search={search}>
      <div className="work18-words">
        <button
          type="button"
          className="work18-title"
          aria-expanded={open}
          aria-controls={panel}
          onClick={() => setOpen((value) => !value)}
        >
          <span lang={contentLang(heading)} dir="auto">
            {heading}
          </span>
        </button>
        <p className="work18-line" lang="en">
          {withdrawn
            ? myWorkRequestWords.withdrawn
            : live
              ? savedStatusWords(request)
              : myWorkRequestWords.gone}
        </p>
      </div>
      <div className="work18-bar">
        {live ? <StageBar status={request.progress!.status} name={heading} trackedWords /> : null}
        {replies > 0 ? (
          <span className="work18-reply" lang="en">
            {myWorkRequestWords.replies(replies)}
          </span>
        ) : null}
      </div>
      <StatusPill
        words={
          withdrawn
            ? myWorkRequestWords.withdrawn
            : live
              ? savedStatusWords(request)
              : myWorkRequestWords.savedRecord
        }
        tone={live ? undefined : 'unknown'}
      />
      <p className="work18-date" lang="en">
        {time(request.createdAt)}
      </p>
      <CorridraIcon name="chevron" className="work18-chev" />
      {open && (
        <div id={panel} className="work18-det" lang="en">
          <p>
            Sent <time dateTime={request.createdAt}>{time(request.createdAt)}</time>
          </p>
          <p>
            Reference <strong dir="auto">{request.id}</strong>
          </p>
          <CopyReference reference={request.id} />
          {withdrawn ? <ReasonLine request={request} saved={shared.saved} /> : null}
          {live ? <Replies request={request} /> : null}
          {!withdrawn && !live ? <p>{myWorkRequestWords.gone}</p> : null}
          <Actions request={request} panel={live} />
        </div>
      )}
    </li>
  );
}
