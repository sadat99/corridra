'use client';
import { BulkAssign } from './team-assignment';
import { DateTimeField } from '../../components/ux/date-time-input';
import { PhoneFold } from '../../components/phone-fold';
import { OperatorWorkbench, useFormChangeGuard } from '../../components/operator-workbench';
import { useOperatorFlags } from './operator-flags';
import { w } from '../../lib/i18n/ws/ws-lane2';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AccessState, StatusBadge } from '../../components/access-state';
import { StatusChip } from '../../components/ux/status-chip';
import type { MissionBrief } from '@corridra/domain/missions';
import { CommercialMission } from './commercial-mission';
import { MissionMoves } from './mission-moves';
import { CountryOptions } from './country-options';
import { missionCatalogue } from '@corridra/domain/commercial-missions';
import { missionStatus } from '@corridra/domain/missions';
import { formatDate, formatDateTime } from '../../lib/ux/format';
import './[section]/[missionId]/mission-page.css';
import { readFailureKind, readFailureWords } from './read-failure';
import { ActionError, isStepUpRequired, stepUpEvent, withStepUp } from '../../lib/ux/step-up';
import {
  actionLabel,
  isOverdue,
  isStale,
  latestHandover,
  quietLabel,
  missionHref,
  routeLine,
  sourceLabel,
  stageChip,
  stageLabel,
  stepFields,
  stepStatement,
  type CustomerView,
} from './[section]/[missionId]/mission-labels';
import { RouteState, RouteWords } from './[section]/[missionId]/route-words';
import { Flagged, placeMark } from '../../components/ux/flag';
import { placeName } from '../account/request-words';
import type { ReactNode } from 'react';
export type Mission = {
  id: string;
  status: string;
  version: number;
  owner_id: string;
  next_action: string;
  due_at: string;
  updated_at?: string;
  reason: string;
  brief: MissionBrief;
  notice_version: string;
  acknowledged_at: string;
  source_kind: string;
  claim_status: string;
  country_code: string | null;
  target_profile: string | null;
  route_label?: string | null;
};
export type Owner = { user_id: string; role: string; name: string };
export type HistoryEntry = {
  id: string;
  mission_id: string;
  action: string;
  details: {
    ownerId: string;
    nextAction: string;
    dueAt: string;
    marketCode: string;
    targetProfile: string;
    /** ADR-094 rows: a bulk assignment names the owner before it; a commitment names its time. */
    previousOwnerId?: string;
    targetAt?: string;
  };
  reason: string;
  actor_id?: string;
  resulting_version: number;
  created_at: string;
};
export type Queue = {
  total: number;
  role: string;
  missions: Mission[];
  owners: Owner[];
  history: HistoryEntry[];
  replies: { id: string; mission_id: string; body: string; created_at?: string }[];
};
type RouteOption = { id: string; label: string };
const routeOptions = (
  catalogue: {
    routes?: { id: string; origin_market: string; destination_market: string }[];
    packs: { route_id: string; origin_market: string; destination_market: string }[];
  },
  names = false,
): RouteOption[] =>
  // CQ-09: the filter lists every route in the workspace, not only routes with a published pack.
  catalogue.routes?.length
    ? catalogue.routes.map((r) => ({
        id: r.id,
        label: names
          ? `${placeName(r.origin_market)} → ${placeName(r.destination_market)}`
          : `${r.origin_market} → ${r.destination_market}`,
      }))
    : catalogue.packs.map((p) => ({
        id: p.route_id,
        label: names
          ? `${placeName(p.origin_market)} → ${placeName(p.destination_market)}`
          : `${p.origin_market} → ${p.destination_market}`,
      }));
export const canManage = (role: string | undefined) =>
  !!role && ['owner', 'admin', 'operator'].includes(role);
export const ownerName = (
  owners: Pick<Owner, 'user_id' | 'name'>[],
  id: string | null | undefined,
) => owners.find((o) => o.user_id === id)?.name ?? (id ? 'Former team member' : 'Not assigned');

/**
 * Reads one answer of the workspace API. A refusal is thrown with the server's words; for 403, 409 and
 * 5xx the short reference the answer carries is added when the words do not already end with it, so the
 * person always has something to quote (unit D2). 400, 401 and 404 are shown exactly as sent.
 */
export async function workspaceAnswer(response: Response) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the workspace API answers several shapes
  let body: any = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (response.ok) return body;
  const words =
    typeof body?.error === 'string' && body.error
      ? body.error
      : 'The request could not be completed.';
  const reference = typeof body?.reference === 'string' ? body.reference : '';
  const quoted =
    reference &&
    !words.includes(reference) &&
    (response.status === 403 || response.status === 409 || response.status >= 500);
  throw new ActionError(
    quoted ? `${words}${/[.!?]$/.test(words) ? '' : '.'} Quote reference ${reference}.` : words,
    response.status,
    typeof body?.code === 'string' ? body.code : undefined,
  );
}

/**
 * Runs one change under the in-place authenticator check (withStepUp): a fresh-code refusal opens the
 * check, and the same change is sent once more after it. Where no check is on the page to answer (the
 * team shell switch is off), the server's own refusal is shown, as it was before this unit.
 */
export async function withCodeCheck<T>(send: () => Promise<T>): Promise<T> {
  let refused: unknown = null;
  let answered = false;
  // The check, when mounted, listens from the moment the page loads, so it has already answered by the
  // time this later listener runs.
  const seen = (event: Event) => {
    answered = event.defaultPrevented;
  };
  window.addEventListener(stepUpEvent, seen);
  try {
    return await withStepUp(async () => {
      try {
        return await send();
      } catch (error) {
        if (isStepUpRequired(error)) refused ??= error;
        throw error;
      }
    });
  } catch (error) {
    if (refused && error !== refused && !answered && isStepUpRequired(error)) throw refused;
    throw error;
  } finally {
    window.removeEventListener(stepUpEvent, seen);
  }
}

/**
 * POSTs one mission command to the existing workspace API and throws the server's message. A refusal that
 * needs a fresh authenticator check opens the code check in place and sends the same body once more after
 * it (unit D2); the form behind it stays mounted, so nothing typed is lost.
 */
export async function missionRequest(tenant: string, action: string, body: unknown) {
  return withCodeCheck(async () =>
    workspaceAnswer(
      await fetch(`/api/workspace/${action}?tenant=${encodeURIComponent(tenant)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    ),
  );
}

/** Builds the mission command from the action form. Returns null (and says why) for an invalid date. */
export function missionCommandBody(
  e: FormEvent<HTMLFormElement>,
  m: Mission,
  fail: (message: string) => void,
) {
  e.preventDefault();
  const f = new FormData(e.currentTarget);
  const due = new Date(String(f.get('dueAt')));
  if (Number.isNaN(due.getTime())) {
    fail('Enter a valid due date');
    return null;
  }
  return {
    id: m.id,
    version: m.version,
    commandId:
      e.currentTarget.dataset.commandId ??
      (e.currentTarget.dataset.commandId = crypto.randomUUID()),
    action: f.get('action'),
    reason: f.get('reason'),
    ownerId: f.get('owner'),
    nextAction: f.get('nextAction'),
    dueAt: due.toISOString(),
    marketCode: f.get('marketCode'),
    targetProfile: f.get('targetProfile'),
  };
}

export function MissionFacts({
  m,
  owners,
  history = [],
}: {
  m: Mission;
  owners: Owner[];
  history?: HistoryEntry[];
}) {
  const handover = latestHandover(history);
  const { teamDeskV41: desk } = useOperatorFlags();
  // Team desk v4.1: the same facts in three named groups, label beside value, in the words the team uses.
  if (desk)
    return (
      <div className="mission-facts">
        <section aria-labelledby="mission-facts-work">
          <h4 id="mission-facts-work">Work</h4>
          <dl>
            <dt>Owner</dt>
            <dd>{ownerName(owners, m.owner_id)}</dd>
            {handover && (
              <>
                <dt>Hand-over note</dt>
                <dd data-handover>
                  From {ownerName(owners, handover.fromOwnerId)} on{' '}
                  {formatDateTime(handover.entry.created_at)}: {handover.entry.reason}
                </dd>
              </>
            )}
            <dt>Next action</dt>
            <dd>{m.next_action || 'Not recorded'}</dd>
            <dt>Due</dt>
            <dd>
              <time dateTime={m.due_at}>{formatDate(m.due_at)}</time>
              {isOverdue(m.due_at, m.status) ? ' · Overdue' : ''}
            </dd>
            {m.updated_at && (
              <>
                <dt>Last change</dt>
                <dd>
                  <time dateTime={m.updated_at}>{formatDate(m.updated_at)}</time>
                  {isStale(m.updated_at, m.status) ? ` · ${quietLabel(m.updated_at)}` : ''}
                </dd>
              </>
            )}
            <dt>Route</dt>
            <dd>
              <RouteWords label={m.route_label} none="No route assigned yet" />
            </dd>
          </dl>
        </section>
        <section aria-labelledby="mission-facts-request">
          <h4 id="mission-facts-request">Request</h4>
          <dl>
            <dt>What they sell or need</dt>
            <dd>{m.brief.offer}</dd>
            <dt>Wanted outcomes</dt>
            <dd>{m.brief.outcomes?.length ? m.brief.outcomes.join(', ') : 'Not given'}</dd>
            <dt>Market</dt>
            <dd>
              <Flagged code={placeMark(m.brief.market)}>{m.brief.market}</Flagged>
            </dd>
            <dt>Travelling</dt>
            <dd>
              {m.brief.attendance === 'Yes'
                ? `Yes, ${m.brief.startDate} to ${m.brief.endDate} (${m.brief.timezone})`
                : m.brief.attendance}
            </dd>
            <dt>Contact</dt>
            <dd>{[m.brief.name, m.brief.email].filter(Boolean).join(' · ') || 'Not given'}</dd>
            {m.brief.website && (
              <>
                <dt>Website they gave</dt>
                <dd>
                  <a href={m.brief.website} target="_blank" rel="noopener noreferrer">
                    {m.brief.website}
                  </a>
                </dd>
              </>
            )}
            {m.brief.notes && (
              <>
                <dt>Their notes</dt>
                <dd>{m.brief.notes}</dd>
              </>
            )}
          </dl>
        </section>
        <details className="mission-facts-record">
          <summary>Record Details</summary>
          <dl>
            <dt>Source</dt>
            <dd>{sourceLabel(m.source_kind, m.claim_status)}</dd>
            <dt>Privacy notice accepted</dt>
            <dd>{formatDateTime(m.acknowledged_at)}</dd>
            <dt>Notice version</dt>
            <dd>{m.notice_version}</dd>
          </dl>
        </details>
      </div>
    );
  return (
    <>
      <dl>
        <dt>Owner</dt>
        <dd>{ownerName(owners, m.owner_id)}</dd>
        {handover && (
          <>
            <dt>Hand-over note</dt>
            <dd data-handover>
              From {ownerName(owners, handover.fromOwnerId)} on{' '}
              {formatDateTime(handover.entry.created_at)}: {handover.entry.reason}
            </dd>
          </>
        )}
        {m.updated_at && (
          <>
            <dt>Last mission update</dt>
            <dd>
              <time dateTime={m.updated_at}>{formatDate(m.updated_at)}</time>
              {isStale(m.updated_at, m.status) ? ` · ${quietLabel(m.updated_at)}` : ''}
            </dd>
          </>
        )}
        <dt>Next action</dt>
        <dd>{m.next_action || 'Not recorded'}</dd>
        <dt>Due</dt>
        <dd>
          <time dateTime={m.due_at}>{formatDate(m.due_at)}</time>
          {isOverdue(m.due_at, m.status) ? ' · Overdue' : ''}
        </dd>
        <dt>Route</dt>
        <dd>{m.route_label ?? 'No route assigned yet'}</dd>
        <dt>Offer / requirement</dt>
        <dd>{m.brief.offer}</dd>
        <dt>Desired outcomes</dt>
        <dd>{m.brief.outcomes.join(', ')}</dd>
        <dt>Visit window</dt>
        <dd>
          {m.brief.attendance === 'Yes'
            ? `${m.brief.startDate} to ${m.brief.endDate} (${m.brief.timezone})`
            : m.brief.attendance}
        </dd>
        <dt>Response details</dt>
        <dd>
          {m.brief.name} · {m.brief.email}
        </dd>
        <dt>Source</dt>
        <dd>{sourceLabel(m.source_kind, m.claim_status)}</dd>
        <dt>Privacy notice accepted</dt>
        <dd>
          {formatDateTime(m.acknowledged_at)}
          <details>
            <summary>Record details</summary>
            <p>Notice version {m.notice_version}</p>
          </details>
        </dd>
      </dl>
      {m.brief.website && (
        <p>
          Submitted URL:{' '}
          <a href={m.brief.website} target="_blank" rel="noopener noreferrer">
            {m.brief.website}
          </a>
        </p>
      )}
      {m.brief.notes && <p>Additional context: {m.brief.notes}</p>}
    </>
  );
}

export function MissionActionForm({
  m,
  owners,
  busy,
  onSubmit,
}: {
  m: Mission;
  owners: Owner[];
  busy: boolean;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <form key={m.version} className="operator-form" onSubmit={onSubmit}>
      <label className="field">
        Mission action
        <select name="action">
          <option value="assign">Update ownership and next action</option>
          {m.status === 'DRAFT' && <option value="qualify">Begin qualification</option>}
          {m.status === 'QUALIFICATION' && <option value="activate">Activate mission</option>}
          {m.status === 'ACTIVE' && <option value="targeting">Begin counterparty targeting</option>}
          {m.status === 'TARGETING' && <option value="outreach">Begin controlled outreach</option>}
          {m.status === 'OUTREACH' && <option value="meetings">Begin meeting delivery</option>}
          {m.status === 'FOLLOW_UP' && <option value="pipeline">Begin commercial pipeline</option>}
          {m.status === 'COMMERCIAL_PIPELINE' && (
            <option value="close">Close resolved mission</option>
          )}
          {m.status === 'MEETINGS' && <option value="followup">Begin owned follow-up</option>}
          {[
            'QUALIFICATION',
            'ACTIVE',
            'TARGETING',
            'OUTREACH',
            'MEETINGS',
            'FOLLOW_UP',
            'COMMERCIAL_PIPELINE',
          ].includes(m.status) && <option value="pause">Pause mission</option>}
          {m.status === 'ON_HOLD' && <option value="resume">Resume mission</option>}
          <option value="cancel">Cancel mission</option>
        </select>
      </label>
      <label className="field">
        Assigned owner
        <select name="owner" defaultValue={m.owner_id}>
          {owners.map((o) => (
            <option key={o.user_id} value={o.user_id}>
              {o.name} · {o.role}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Next action
        <input
          name="nextAction"
          required
          minLength={3}
          maxLength={300}
          defaultValue={m.next_action}
        />
      </label>
      <DateTimeField label="Due at" name="dueAt" required initial={m.due_at} />
      <label className="field">
        Structured market
        <select name="marketCode" defaultValue={m.country_code ?? 'OTHER'}>
          <CountryOptions />
          <option value="OTHER">Other / needs classification</option>
        </select>
      </label>
      <label className="field">
        Target profile
        <textarea
          name="targetProfile"
          required
          minLength={3}
          maxLength={1000}
          defaultValue={m.target_profile ?? ''}
        />
      </label>
      <label className="field">
        Reason for change
        <textarea name="reason" required minLength={3} maxLength={500} />
        <span className="guide-hint">
          If you pick a new owner, this note is kept as the hand-over note for them.
        </span>
      </label>
      <button className="primary-link" disabled={busy}>
        Save Mission Action
      </button>
    </form>
  );
}

/**
 * Team desk v4.1, unit D7: one mission action with only its fields, for the centred dialog. It sends the same
 * command as MissionActionForm (same element names, same payload, same command id rule through
 * missionCommandBody); a field this action does not ask for travels as a hidden input holding the value the
 * mission already has. Above the fields it says what changes, what the customer will read and the route state.
 */
export function MissionStepForm({
  m,
  owners,
  action,
  submitLabel,
  customer,
  busy,
  feedback,
  onSubmit,
}: {
  m: Mission;
  owners: Owner[];
  action: string;
  submitLabel: string;
  customer: (stage: string) => CustomerView;
  busy: boolean;
  /** The refusal, with its reference, shown beside the button that was pressed. */
  feedback?: ReactNode;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
}) {
  const { teamDeskV41: desk } = useOperatorFlags();
  const asked = stepFields(action, m);
  const shows = (field: (typeof asked)[number]) => asked.includes(field);
  const statement = stepStatement(action, m.status, customer);
  return (
    <form
      key={`${action}-${m.version}`}
      className="operator-form mission-step-form"
      onSubmit={onSubmit}
    >
      <div className="mission-step-facts" tabIndex={-1} data-autofocus>
        <p data-step-changes>{statement.changes}</p>
        <p data-step-customer>{statement.customer}</p>
        {desk ? (
          <RouteState
            label={m.route_label}
            note={
              action === 'qualify' && !m.route_label
                ? 'You can begin qualification without a route.'
                : undefined
            }
          />
        ) : (
          <p data-step-route>{routeLine(m.route_label, action)}</p>
        )}
      </div>
      <input type="hidden" name="action" value={action} />
      {shows('owner') ? (
        <label className="field">
          Assigned owner
          <select name="owner" defaultValue={m.owner_id}>
            {owners.map((o) => (
              <option key={o.user_id} value={o.user_id}>
                {o.name} · {o.role}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <input type="hidden" name="owner" value={m.owner_id} />
      )}
      {shows('nextAction') ? (
        <label className="field">
          Next action
          <input
            name="nextAction"
            required
            minLength={3}
            maxLength={300}
            defaultValue={m.next_action}
          />
        </label>
      ) : (
        <input type="hidden" name="nextAction" value={m.next_action} />
      )}
      {shows('dueAt') ? (
        <DateTimeField label="Due at" name="dueAt" required initial={m.due_at} />
      ) : (
        <input type="hidden" name="dueAt" value={m.due_at} />
      )}
      {shows('marketCode') ? (
        <label className="field">
          Structured market
          <select name="marketCode" defaultValue={m.country_code ?? 'OTHER'}>
            <CountryOptions />
            <option value="OTHER">Other / needs classification</option>
          </select>
        </label>
      ) : (
        <input type="hidden" name="marketCode" value={m.country_code ?? 'OTHER'} />
      )}
      {shows('targetProfile') ? (
        <label className="field">
          Target profile
          <textarea
            name="targetProfile"
            required
            minLength={3}
            maxLength={1000}
            defaultValue={m.target_profile ?? ''}
          />
        </label>
      ) : (
        <input type="hidden" name="targetProfile" value={m.target_profile ?? ''} />
      )}
      <label className="field">
        Reason for change
        <textarea name="reason" required minLength={3} maxLength={500} />
        {shows('owner') && (
          <span className="guide-hint">
            If you pick a new owner, this note is kept as the hand-over note for them.
          </span>
        )}
      </label>
      {feedback}
      <button className="primary-link" disabled={busy}>
        {submitLabel}
      </button>
    </form>
  );
}

export function MissionHistory({ history, owners }: { history: HistoryEntry[]; owners: Owner[] }) {
  if (!history.length) return <p>No changes recorded yet.</p>;
  return (
    <ul>
      {history.map((h) => (
        <li key={h.id}>
          {actionLabel(h.action)} · version {h.resulting_version} · {h.reason} ·{' '}
          {formatDateTime(h.created_at)}
          <details>
            <summary>Recorded action details</summary>
            {h.action === 'service_target' ? (
              // ADR-094: a commitment changes no other field, so only it is shown.
              <p>Commitment: {formatDateTime(String(h.details.targetAt))}</p>
            ) : h.action === 'bulk_assign' ? (
              <p>
                Owner: {ownerName(owners, String(h.details.previousOwnerId))} to{' '}
                {ownerName(owners, h.details.ownerId)}
              </p>
            ) : h.action === 'next_action' ? (
              <p>
                Next action: {h.details.nextAction} · due {formatDateTime(h.details.dueAt)}
              </p>
            ) : (
              <>
                <p>Owner: {ownerName(owners, h.details.ownerId)}</p>
                <p>
                  Next action: {h.details.nextAction} · due {formatDateTime(h.details.dueAt)}
                </p>
                <p>
                  Market: {h.details.marketCode} · target profile: {h.details.targetProfile}
                </p>
              </>
            )}
          </details>
        </li>
      ))}
    </ul>
  );
}

export function ReplyForm({
  busy,
  onSend,
  desk = false,
  quiet = false,
}: {
  busy: boolean;
  onSend: (body: string, replyId: string) => Promise<boolean>;
  /** Team desk v4.1: the plain words. Off, the form reads as it always did. */
  desk?: boolean;
  /** The button is the quiet one, where the page already has its one primary action. */
  quiet?: boolean;
}) {
  return (
    <form
      className="operator-form"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        const replyId = form.dataset.replyId ?? (form.dataset.replyId = crypto.randomUUID());
        void onSend(String(f.get('body') ?? ''), replyId).then((saved) => {
          if (saved) {
            form.reset();
            delete form.dataset.replyId;
          }
        });
      }}
    >
      <label className="field">
        {desk ? 'Your reply to the customer' : 'Reply visible on the private receipt'}
        <textarea name="body" required minLength={3} maxLength={2000} />
      </label>
      <button className={quiet ? 'secondary-link' : 'primary-link'} disabled={busy}>
        {desk ? 'Send Reply' : 'Post Receipt Reply'}
      </button>
    </form>
  );
}

/** A whole, real calendar day written YYYY-MM-DD. */
const validDay = (text: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(text) &&
  new Date(`${text}T00:00:00Z`).toISOString().slice(0, 10) === text;

export function Missions({
  tenant,
  onChanged,
  moveRecords = false,
}: {
  tenant: string;
  onChanged?: () => void;
  /** UX update (`CORRIDRA_UX_MOVE_RECORDS`, read on the server): the panel for setting a Move. Off adds nothing. */
  moveRecords?: boolean;
}) {
  const { ref: formRootRef, onChangeCapture, onResetCapture, confirmChange } = useFormChangeGuard();
  const { teamDeskV41: deskV41 } = useOperatorFlags();
  const [queue, setQueue] = useState<Queue | null>(null),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false),
    [filter, setFilter] = useState('open'),
    [offset, setOffset] = useState(0),
    [selected, setSelected] = useState({ route: '', job: '', owner: '', stage: '' }),
    // Option D: whose missions ('' all, 'mine', or 'unassigned' = the owner is not an eligible owner now) and the
    // date a mission was last updated before. The server applies both; the address keeps every filter.
    [scope, setScope] = useState<'' | 'mine' | 'unassigned'>(''),
    [since, setSince] = useState(''),
    // What was typed in the date box: only a whole, real date (YYYY-MM-DD) becomes the filter.
    [sinceText, setSinceText] = useState(''),
    [fromAddress, setFromAddress] = useState(false),
    [routes, setRoutes] = useState<RouteOption[]>([]),
    // D15: the compact queue with one page per mission. Read from the server; off keeps the cards below.
    [compact, setCompact] = useState(false);
  const sending = useRef(false);
  const query = new URLSearchParams({
    tenant,
    filter,
    offset: String(offset),
    ...selected,
    ...(scope === 'mine' ? { mine: 'yes' } : {}),
    ...(scope === 'unassigned' ? { unassigned: 'yes' } : {}),
    ...(since ? { updatedBefore: since } : {}),
  }).toString();
  async function request(action: string, body?: unknown) {
    const send = async () =>
      workspaceAnswer(
        await fetch(
          `/api/workspace/${action}?${query}`,
          body === undefined
            ? {}
            : {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
              },
        ),
      );
    // A change that needs a fresh authenticator check asks for the code in place, then is sent once more.
    return body === undefined ? send() : withCodeCheck(send);
  }
  // The filters ride in the address (show, route, job, owner, stage, scope, since), so a reload, a back and a
  // shared link keep them. Read once, before the first list is asked for.
  useEffect(() => {
    const read = () => {
      const params = new URLSearchParams(window.location.search);
      const show = params.get('show');
      if (show && ['open', 'all', 'overdue', 'stale'].includes(show)) setFilter(show);
      // A value that is not what the server accepts is dropped, so a damaged shared link still opens the list.
      const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const valid = (key: string, ok: (value: string) => boolean) => {
        const value = params.get(key) ?? '';
        return ok(value) ? value : '';
      };
      setSelected({
        route: valid('route', (v) => uuid.test(v)),
        job: valid('job', (v) => /^[a-z][a-z0-9_.-]{0,79}$/.test(v)),
        owner: valid('owner', (v) => uuid.test(v)),
        stage: valid('stage', (v) => (missionStatus.options as readonly string[]).includes(v)),
      });
      const asked = params.get('scope');
      if (asked === 'mine' || asked === 'unassigned') setScope(asked);
      const date = params.get('since');
      if (date && validDay(date)) {
        setSince(date);
        setSinceText(date);
      }
      setFromAddress(true);
    };
    read();
  }, []);
  useEffect(() => {
    if (!fromAddress) return;
    const params = new URLSearchParams(window.location.search);
    const set = (key: string, value: string, fallback = '') =>
      value && value !== fallback ? params.set(key, value) : params.delete(key);
    set('show', filter, 'open');
    set('route', selected.route);
    set('job', selected.job);
    set('owner', selected.owner);
    set('stage', selected.stage);
    set('scope', scope);
    set('since', since);
    const text = params.toString();
    const next = `${window.location.pathname}${text ? `?${text}` : ''}${window.location.hash}`;
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`)
      window.history.replaceState(window.history.state, '', next);
  }, [fromAddress, filter, selected, scope, since]);
  useEffect(() => {
    if (!fromAddress) return;
    let active = true;
    fetch(`/api/workspace/missions?${query}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw Object.assign(new Error(data.error), { status: r.status });
        if (active) setQueue(data);
      })
      .catch((e) => {
        if (active) setMessage(readFailureWords(readFailureKind(e)));
      });
    return () => {
      active = false;
    };
  }, [query, fromAddress]);
  useEffect(() => {
    let active = true;
    fetch('/api/team-work/flags')
      .then(async (r) => (r.ok ? r.json() : { missionsV2: false }))
      .then((v: { missionsV2?: boolean }) => {
        if (active) setCompact(v.missionsV2 === true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    fetch(`/api/workspace/mission-catalogue?tenant=${encodeURIComponent(tenant)}`)
      .then(async (r) => {
        if (!r.ok) return;
        const v = await r.json();
        if (active) setRoutes(routeOptions(v, deskV41));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [tenant, deskV41]);
  async function act(action: string, body: unknown) {
    // One change at a time: a second submit while the first is still out (slow network, or the code
    // check is open) is ignored, so nothing is sent twice.
    if (sending.current) return false;
    sending.current = true;
    setBusy(true);
    setMessage('');
    try {
      await request(action, body);
      setQueue(await request('missions'));
      setMessage('Mission saved.');
      onChanged?.();
      return true;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Unable to save');
      return false;
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  function command(e: FormEvent<HTMLFormElement>, m: Mission) {
    const body = missionCommandBody(e, m, setMessage);
    if (body) void act('mission', body);
  }
  const manage = queue && canManage(queue.role);
  // Anything narrower than every open mission: a filter is on, so an empty list is "no match", not "none yet".
  const filtered =
    filter !== 'open' || Object.values(selected).some(Boolean) || !!scope || !!since || offset > 0;
  return (
    <section
      className="missions-home"
      data-operator-workbench
      ref={formRootRef}
      onChangeCapture={onChangeCapture}
      onResetCapture={onResetCapture}
    >
      <div className="section-heading">
        {deskV41 ? null : <p className="label">OPS HOME</p>}
        <h2>Mission review queue</h2>
        <p>Start with the request. Give each mission an owner and a clear next step.</p>
      </div>
      <OperatorWorkbench
        label="Mission queue sections"
        sections={[{ label: 'Queue and filters', heading: 'Mission review queue' }]}
      />
      <p aria-live="polite">{message}</p>
      <PhoneFold
        summary={deskV41 ? 'Filters' : 'Filter the queue (7 filters)'}
        className="missions-filters"
      >
        <div className="hero-actions">
          {(['route', 'job', 'owner', 'stage'] as const).map((key) => (
            <label className="field" key={key}>
              Filter by {key}
              <select
                disabled={busy}
                value={selected[key]}
                onChange={(e) => {
                  if (busy || !confirmChange()) return;
                  setSelected((v) => ({ ...v, [key]: e.target.value }));
                  setOffset(0);
                }}
              >
                <option value="">All {key}s</option>
                {(key === 'route'
                  ? routes
                  : key === 'job'
                    ? missionCatalogue.map((t) => ({ id: t.key, label: t.label }))
                    : key === 'owner'
                      ? (queue?.owners.map((o) => ({ id: o.user_id, label: o.name })) ?? [])
                      : missionStatus.options.map((s) => ({ id: s, label: stageLabel(s) }))
                ).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label className="field">
            {w('ws2.missions.scope')}
            <select
              disabled={busy}
              value={scope}
              onChange={(e) => {
                if (busy || !confirmChange()) return;
                setScope(e.target.value as '' | 'mine' | 'unassigned');
                setOffset(0);
              }}
            >
              <option value="">{w('ws2.missions.scope.all')}</option>
              <option value="mine">{w('ws2.missions.scope.mine')}</option>
              <option value="unassigned">{w('ws2.missions.scope.unassigned')}</option>
            </select>
          </label>
          <label className="field">
            {w('ws2.missions.since')}
            {/* A plain text box, not a native date control: the browser's date box takes several Tab stops. */}
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="YYYY-MM-DD"
              maxLength={10}
              disabled={busy}
              value={sinceText}
              aria-invalid={sinceText !== '' && !validDay(sinceText) ? true : undefined}
              aria-describedby="missions-since-hint"
              onChange={(e) => {
                if (busy || !confirmChange()) return;
                const text = e.target.value.trim();
                setSinceText(text);
                // Empty clears the filter; a whole real date sets it; anything else waits to be finished.
                if (text === '' || validDay(text)) {
                  setSince(text);
                  setOffset(0);
                }
              }}
            />
          </label>
          <p className="guide-hint" id="missions-since-hint">
            {sinceText !== '' && !validDay(sinceText)
              ? w('ws2.missions.sinceBad')
              : w('ws2.missions.sinceHint')}
          </p>
          <label className="field">
            Show missions
            <select
              disabled={busy}
              value={filter}
              onChange={(e) => {
                if (busy || !confirmChange()) return;
                setFilter(e.target.value);
                setOffset(0);
              }}
            >
              <option value="open">Open</option>
              <option value="all">All</option>
              <option value="overdue">Overdue</option>
              <option value="stale">No update in 7+ days</option>
            </select>
          </label>
          <button
            className="text-link"
            type="button"
            disabled={busy}
            aria-busy={busy}
            onClick={() => {
              if (busy) return;
              setBusy(true);
              void Promise.all([request('missions'), request('mission-catalogue')])
                .then(([missions, catalogue]) => {
                  setQueue(missions);
                  setRoutes(routeOptions(catalogue, deskV41));
                })
                .catch((e) => setMessage(e.message))
                .finally(() => setBusy(false));
            }}
          >
            {/* Switch off keeps the words the desk has always shown. */}
            {deskV41 ? 'Refresh Missions' : <>Refresh missions</>}
          </button>
        </div>
      </PhoneFold>
      <div className="hero-actions mission-lenses" role="group" aria-label="Mission focus views">
        {[
          { label: 'Awaiting qualification', stage: 'QUALIFICATION', job: '', direction: '' },
          { label: 'China sourcing', stage: '', job: 'sourcing', direction: 'BD → CN' },
          {
            label: 'China machinery',
            stage: '',
            job: 'machinery_procurement',
            direction: 'BD → CN',
          },
          { label: 'Spain buyer access', stage: '', job: 'buyers', direction: 'BD → ES' },
          { label: 'Delegation portfolio', stage: '', job: 'delegations', direction: '' },
        ].map((view) => (
          <button
            key={view.label}
            disabled={busy || (!!view.direction && !routes.some((r) => r.label === view.direction))}
            type="button"
            onClick={() => {
              if (busy || !confirmChange()) return;
              setOffset(0);
              setFilter('open');
              setScope('');
              setSince('');
              setSinceText('');
              setSelected({
                owner: '',
                stage: view.stage,
                job: view.job,
                route: routes.find((r) => r.label === view.direction)?.id ?? '',
              });
            }}
          >
            {view.label}
          </button>
        ))}
      </div>
      {queue && (queue.role === 'owner' || queue.role === 'admin') && (
        // ADR-094: owners and admins assign the open missions shown here, with a result for each. It sits
        // outside the pager row so the count and the two pager buttons keep their own line.
        <BulkAssign
          tenant={tenant}
          preselect={false}
          owners={queue.owners}
          candidates={queue.missions
            .filter((m) => !['CANCELLED', 'CLOSED'].includes(m.status))
            .map((m) => ({
              id: m.id,
              version: m.version,
              title: m.brief.company,
              owner: queue.owners.find((o) => o.user_id === m.owner_id)?.name ?? null,
            }))}
          onAssigned={() => {
            void request('missions')
              .then(setQueue)
              .catch((e) => setMessage(e.message));
            onChanged?.();
          }}
        />
      )}
      {queue && (
        <div className="hero-actions mission-pager">
          <p>
            {queue.total} matching missions · showing {queue.missions.length ? offset + 1 : 0} to{' '}
            {offset + queue.missions.length}
          </p>
          {/* One page: no pager. Two buttons that can never be pressed are not controls. */}
          {(offset > 0 || queue.total > 100) && (
            <>
              <button
                type="button"
                className="text-link"
                disabled={busy || offset === 0}
                onClick={() => {
                  if (confirmChange()) setOffset((v) => Math.max(0, v - 100));
                }}
              >
                Previous Missions
              </button>
              <button
                type="button"
                className="text-link"
                disabled={busy || offset + 100 >= queue.total}
                onClick={() => {
                  if (confirmChange()) setOffset((v) => v + 100);
                }}
              >
                Next Missions
              </button>
            </>
          )}
        </div>
      )}
      {!queue ? (
        <p>
          {message
            ? `Missions could not be loaded. Use ${deskV41 ? 'Refresh Missions' : 'Refresh missions'} to try again.`
            : 'Loading missions…'}
        </p>
      ) : queue.missions.length === 0 ? (
        <AccessState kind="empty">
          {!deskV41 ? (
            <>
              <p>No mission requests yet.</p>
              <p>
                No matching accessible records are shown. Change the filters or refresh; this does
                not establish an outcome of zero.
              </p>
            </>
          ) : filtered ? (
            <>
              <p>
                No missions you can see match these filters. Records you cannot open are not
                counted.
              </p>
              <p>Change a filter or refresh.</p>
            </>
          ) : (
            <>
              <p>No mission requests you can see yet. Records you cannot open are not counted.</p>
              <p>A new request shows here when a customer sends one. Refresh to check again.</p>
            </>
          )}
        </AccessState>
      ) : compact ? (
        <CompactQueue queue={queue} tenant={tenant} />
      ) : (
        queue.missions.map((m) => (
          <article className="detail-card mission-card" key={m.id}>
            <header className="ux-mission-passport">
              <p className="label">
                {stageLabel(m.status)} · version {m.version}
              </p>
              <h3>{m.brief.company}</h3>
              <p>
                {m.brief.objective} · {m.brief.market}
              </p>
              <StatusBadge tone="unknown">Self-declared</StatusBadge>
              <p className="ux-scope-note">
                Private workspace record · Original request · No independent verification implied
              </p>
            </header>
            <CommercialMission tenant={tenant} missionId={m.id} onChanged={onChanged} />
            <MissionFacts m={m} owners={queue.owners} />
            {manage && !['CANCELLED', 'CLOSED'].includes(m.status) && (
              <MissionActionForm
                m={m}
                owners={queue.owners}
                busy={busy}
                onSubmit={(e) => command(e, m)}
              />
            )}
            <h4>Change history</h4>
            <MissionHistory
              history={queue.history.filter((h) => h.mission_id === m.id)}
              owners={queue.owners}
            />
            <h4>Receipt replies</h4>
            {queue.replies
              .filter((r) => r.mission_id === m.id)
              .map((r) => (
                <p key={r.id}>{r.body}</p>
              ))}
            {manage && (
              <ReplyForm
                busy={busy}
                onSend={(body, replyId) => act('mission-reply', { id: m.id, body, replyId })}
              />
            )}
            {manage && moveRecords && <MissionMoves tenant={tenant} missionId={m.id} />}
          </article>
        ))
      )}
    </section>
  );
}

/**
 * D15 queue: one row per mission. Every action lives on the mission's own page. Where the list is too narrow for
 * six columns each mission is drawn as a stacked row (mission-page.css), so the table carries its roles in the
 * markup and each cell names its column for that layout.
 */
function CompactQueue({ queue, tenant }: { queue: Queue; tenant: string }) {
  const { teamDeskV41: desk } = useOperatorFlags();
  return (
    <div className="mission-queue">
      <table role="table" aria-label="Missions">
        <caption className="sr-only">
          Missions, one row each. Open a mission to see its tabs and actions.
        </caption>
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">
              Customer
            </th>
            <th scope="col" role="columnheader">
              Route
            </th>
            <th scope="col" role="columnheader">
              Stage
            </th>
            <th scope="col" role="columnheader">
              Owner
            </th>
            <th scope="col" role="columnheader">
              Due
            </th>
            <th scope="col" role="columnheader">
              Next action
            </th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {queue.missions.map((m) => {
            const overdue = isOverdue(m.due_at, m.status);
            return (
              <tr key={m.id} role="row" data-mission-row>
                <th scope="row" role="rowheader">
                  <a href={missionHref(m.id, tenant)}>{m.brief.company}</a>
                </th>
                <td role="cell" data-label="Route">
                  {desk ? (
                    <RouteWords label={m.route_label} none="No route yet" />
                  ) : (
                    (m.route_label ?? 'No route yet')
                  )}
                </td>
                <td role="cell" data-label="Stage">
                  <StatusChip status={stageChip(m.status, overdue)} />
                </td>
                <td role="cell" data-label="Owner">
                  {ownerName(queue.owners, m.owner_id)}
                </td>
                <td role="cell" data-label="Due">
                  <time dateTime={m.due_at}>{formatDate(m.due_at)}</time>
                  {isStale(m.updated_at, m.status) && m.updated_at && (
                    <span data-stale> · {quietLabel(m.updated_at)}</span>
                  )}
                </td>
                <td role="cell" data-label="Next action">
                  {m.next_action || 'Not recorded'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
