'use client';
// Team assignment on the team pages (ADR-094): Bulk Assign with one result per mission, and, in the mission room, the
// commitment (service target) and the next action. Every rule and role is decided by the database through
// /api/team-assignment; these forms only keep what the person typed through an authenticator check, a stale version or
// a failure, and say what happened to each record. Nothing here is a second authority.
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { BulkAssignResult } from '@corridra/domain/operator-assignment';
import type { AssignmentHistory } from '@corridra/auth/operator-assignment';
import { Dialog } from '../../components/ux/dialog';
import { DateTimeInput } from '../../components/ux/date-time-input';
import { formatDateTime } from '../../lib/ux/format';
import { isStepUpResponse, sendWithStepUp, stepUpKeptMessage } from '../../lib/ux/step-up';
import { w, type Lane2Key } from '../../lib/i18n/ws/ws-lane2';
import { roleNames } from './workspace-controls';
import './team-assignment.css';

export type AssignCandidate = { id: string; version: number; title: string; owner: string | null };
export type AssignOwner = { user_id: string; name: string; role: string };
type Notice = { kind: 'status' | 'alert'; text: string } | null;

const MAX_ITEMS = 50;
/** The words of one key with its {named} parts filled in. */
export const fill = (key: Lane2Key, parts: Record<string, string | number>) =>
  w(key).replace(/\{(\w+)\}/g, (_, name: string) => String(parts[name] ?? ''));

async function post(path: string, body: unknown) {
  return sendWithStepUp(() =>
    fetch(`/api/team-assignment/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify(body),
    }),
  );
}
async function errorText(response: Response, fallback: string) {
  if (await isStepUpResponse(response)) return stepUpKeptMessage;
  try {
    const body = (await response.json()) as { error?: unknown };
    return typeof body.error === 'string' ? body.error : fallback;
  } catch {
    return fallback;
  }
}

/** The Assign Missions button and its centred dialog. Shown only to the roles the server named (owner, admin). */
export function BulkAssign({
  tenant,
  candidates,
  owners,
  preselect,
  onAssigned,
}: {
  tenant: string;
  candidates: AssignCandidate[];
  owners: AssignOwner[];
  /** Assignment exceptions start chosen; a plain list starts with none chosen. */
  preselect: boolean;
  onAssigned: () => void;
}) {
  const [open, setOpen] = useState(false);
  const listed = candidates.slice(0, MAX_ITEMS);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [owner, setOwner] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [problem, setProblem] = useState<Lane2Key | null>(null);
  const ids = useId();
  const [result, setResult] = useState<BulkAssignResult | null>(null);
  // One command id per exact input, so a retry after a failure or a code check can never apply twice.
  const command = useRef<{ key: string; id: string } | null>(null);
  function start() {
    setChosen(new Set(preselect ? listed.map((c) => c.id) : []));
    setOwner('');
    setReason('');
    setNotice(null);
    setProblem(null);
    setResult(null);
    command.current = null;
    setOpen(true);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const missing: Lane2Key | null = !chosen.size
      ? 'ws2.assign.needOne'
      : !owner
        ? 'ws2.assign.needOwner'
        : reason.trim().length < 10
          ? 'ws2.assign.needReason'
          : null;
    setProblem(missing);
    if (missing) return;
    const items = listed
      .filter((c) => chosen.has(c.id))
      .map((c) => ({ missionId: c.id, expectedVersion: c.version }));
    const key = JSON.stringify([owner, reason.trim(), items]);
    if (command.current?.key !== key) command.current = { key, id: crypto.randomUUID() };
    setBusy(true);
    setNotice(null);
    try {
      const response = await post('bulk', {
        tenant,
        commandId: command.current.id,
        ownerId: owner,
        reason: reason.trim(),
        items,
      });
      if (!response.ok) {
        const fallback =
          response.status === 403
            ? w('ws2.assign.denied')
            : response.status === 503
              ? w('ws2.assign.notInstalled')
              : w('ws2.assign.failed');
        setNotice({ kind: 'alert', text: await errorText(response, fallback) });
        return;
      }
      // The lists are read again when the result is closed, so the result stays on screen until then.
      setResult((await response.json()) as BulkAssignResult);
    } catch {
      setNotice({ kind: 'alert', text: w('ws2.assign.noAnswer') });
    } finally {
      setBusy(false);
    }
  }
  const title = (id: string) => candidates.find((c) => c.id === id)?.title ?? id.slice(0, 8);
  const assigned = result?.results.filter((r) => r.outcome === 'ASSIGNED').length ?? 0;
  return (
    <>
      <button
        type="button"
        className="secondary-link"
        onClick={start}
        disabled={!listed.length}
        aria-describedby={listed.length ? undefined : 'bulk-assign-none'}
      >
        {w('ws2.assign.open')}
      </button>
      {!listed.length && (
        <p className="guide-hint" id="bulk-assign-none">
          {w('ws2.assign.none')}
        </p>
      )}
      <Dialog
        open={open}
        onClose={() => {
          setOpen(false);
          if (result) onAssigned();
        }}
        title={w('ws2.assign.title')}
        locked={busy}
      >
        {result ? (
          <div className="ux-assign-result" data-testid="bulk-assign-result">
            <h3 tabIndex={-1} data-autofocus>
              {w('ws2.assign.resultTitle')}
            </h3>
            <p role="status">
              {fill('ws2.assign.summary', { assigned, total: result.results.length })}
            </p>
            <ul>
              {result.results.map((r) => (
                <li key={r.missionId} data-outcome={r.outcome}>
                  <strong>{title(r.missionId)}</strong>:{' '}
                  {w(`ws2.assign.outcome.${r.outcome}` as Lane2Key)}
                </li>
              ))}
            </ul>
            <button type="button" className="primary-link" onClick={() => setOpen(false)}>
              {w('ws2.assign.done')}
            </button>
          </div>
        ) : (
          <form className="operator-form" onSubmit={submit} noValidate>
            <p>{w('ws2.assign.lead')}</p>
            <fieldset
              className="ux-assign-choices"
              data-invalid={problem === 'ws2.assign.needOne' || undefined}
              aria-describedby={problem === 'ws2.assign.needOne' ? `${ids}-problem` : undefined}
            >
              <legend>{w('ws2.assign.missions')}</legend>
              <p className="guide-hint">
                {candidates.length > MAX_ITEMS
                  ? w('ws2.assign.capped')
                  : w('ws2.assign.missionsHint')}
              </p>
              {listed.map((c) => (
                <label key={c.id} className="ux-assign-choice">
                  <input
                    type="checkbox"
                    checked={chosen.has(c.id)}
                    onChange={(e) => {
                      const next = new Set(chosen);
                      if (e.currentTarget.checked) next.add(c.id);
                      else next.delete(c.id);
                      setChosen(next);
                      setProblem(null);
                    }}
                  />
                  {c.title}
                  {c.owner ? ` (${c.owner})` : ''}
                </label>
              ))}
            </fieldset>
            <label className="field">
              {w('ws2.assign.owner')}
              <select
                value={owner}
                aria-invalid={problem === 'ws2.assign.needOwner' || undefined}
                aria-describedby={problem === 'ws2.assign.needOwner' ? `${ids}-problem` : undefined}
                onChange={(e) => {
                  setOwner(e.currentTarget.value);
                  setProblem(null);
                }}
              >
                <option value="">{w('ws2.assign.ownerPick')}</option>
                {owners.map((o) => (
                  <option key={o.user_id} value={o.user_id}>
                    {o.name} · {roleNames[o.role] ?? o.role}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              {w('ws2.assign.reason')}
              <textarea
                value={reason}
                minLength={10}
                maxLength={500}
                aria-invalid={problem === 'ws2.assign.needReason' || undefined}
                aria-describedby={
                  problem === 'ws2.assign.needReason'
                    ? `${ids}-reason ${ids}-problem`
                    : `${ids}-reason`
                }
                onChange={(e) => {
                  setReason(e.currentTarget.value);
                  setProblem(null);
                }}
              />
            </label>
            <p className="guide-hint" id={`${ids}-reason`}>
              {w('ws2.assign.reasonHint')}
            </p>
            {problem && (
              <p role="alert" className="ux-error-summary" id={`${ids}-problem`}>
                {w(problem)}
              </p>
            )}
            {notice && (
              <p
                role={notice.kind}
                className={notice.kind === 'alert' ? 'ux-error-summary' : undefined}
              >
                {notice.text}
              </p>
            )}
            <p className="guide-hint">{w('ws2.assign.codeNote')}</p>
            <button type="submit" className="primary-link" disabled={busy}>
              {w('ws2.assign.submit')}
            </button>
          </form>
        )}
      </Dialog>
    </>
  );
}

/** The commitment form inside the mission room dialog. A stale version shows the current one and keeps the input. */
export function CommitmentForm({
  tenant,
  missionId,
  current,
  onSaved,
}: {
  tenant: string;
  missionId: string;
  current: AssignmentHistory['target'];
  onSaved: (text: string) => void;
}) {
  const [target, setTarget] = useState(current);
  const [at, setAt] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  // The field a message concerns carries the red edge (UI/UX.v4 error banner); hints are linked by id.
  const [invalid, setInvalid] = useState<'at' | 'reason' | null>(null);
  const hint = useId();
  const command = useRef<{ key: string; id: string } | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!at || Date.parse(at) <= Date.now()) {
      // The time field shows its own message beside it.
      setInvalid('at');
      setNotice(null);
      return;
    }
    if (reason.trim().length < 10) {
      setInvalid('reason');
      setNotice({ kind: 'alert', text: w('ws2.assign.needReason') });
      return;
    }
    setInvalid(null);
    const key = JSON.stringify([target.version, at, reason.trim()]);
    if (command.current?.key !== key) command.current = { key, id: crypto.randomUUID() };
    setBusy(true);
    setNotice(null);
    try {
      const response = await post('target', {
        tenant,
        commandId: command.current.id,
        missionId,
        expectedTargetVersion: target.version,
        targetAt: at,
        reason: reason.trim(),
      });
      if (response.status === 409) {
        const body = (await response.json()) as {
          code?: string;
          error?: string;
          current?: { targetVersion: number; targetAt: string | null };
        };
        if (body.code === 'STALE' && body.current) {
          setTarget({ version: body.current.targetVersion, targetAt: body.current.targetAt });
          setNotice({ kind: 'alert', text: w('ws2.room.commitmentStale') });
          return;
        }
        setNotice({ kind: 'alert', text: body.error ?? w('ws2.room.saveFailed') });
        return;
      }
      if (!response.ok) {
        setNotice({ kind: 'alert', text: await errorText(response, w('ws2.room.saveFailed')) });
        return;
      }
      onSaved(w('ws2.room.commitmentSaved'));
    } catch {
      setNotice({ kind: 'alert', text: w('ws2.room.noAnswer') });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="operator-form" onSubmit={submit} noValidate aria-busy={busy}>
      <p>{w('ws2.room.commitmentLead')}</p>
      <p data-testid="commitment-current">
        {w('ws2.room.commitment')}:{' '}
        {target.targetAt ? formatDateTime(target.targetAt) : w('ws2.room.commitmentNone')}
      </p>
      <DateTimeInput
        label={w('ws2.room.commitmentAt')}
        value={at}
        onChange={(value) => {
          setAt(value);
          if (invalid === 'at') setInvalid(null);
        }}
        error={invalid === 'at' ? w('ws2.room.commitmentNeedTime') : undefined}
        required
      />
      <label className="field">
        {w('ws2.assign.reason')}
        <textarea
          value={reason}
          maxLength={500}
          aria-invalid={invalid === 'reason' || undefined}
          aria-describedby={
            invalid === 'reason' ? `${hint}-reason ${hint}-error` : `${hint}-reason`
          }
          onChange={(e) => {
            setReason(e.currentTarget.value);
            if (invalid === 'reason') setInvalid(null);
          }}
        />
      </label>
      <p className="guide-hint" id={`${hint}-reason`}>
        {w('ws2.assign.reasonHint')}
      </p>
      {notice && (
        <p
          id={`${hint}-error`}
          role={notice.kind}
          className={notice.kind === 'alert' ? 'ux-error-summary' : undefined}
        >
          {notice.text}
        </p>
      )}
      <button type="submit" className="primary-link" disabled={busy}>
        {w('ws2.room.setCommitment')}
      </button>
    </form>
  );
}

/** The next-action form inside the mission room dialog. A stale version shows the current record and keeps the input. */
export function NextActionForm({
  tenant,
  mission,
  onSaved,
}: {
  tenant: string;
  mission: { id: string; version: number; next_action: string; due_at: string };
  onSaved: (text: string) => void;
}) {
  // Hints sit outside the labels and are linked by id, so each field's name stays exactly its label.
  const hint = useId();
  const [current, setCurrent] = useState({
    version: mission.version,
    nextAction: mission.next_action,
    dueAt: mission.due_at as string | null,
  });
  const [words, setWords] = useState(mission.next_action);
  const [due, setDue] = useState<string | null>(mission.due_at);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  // The field the message concerns carries the red edge and points at the message (UI/UX.v4 error banner).
  const [invalid, setInvalid] = useState<'words' | 'due' | 'reason' | null>(null);
  const command = useRef<{ key: string; id: string } | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    // One message for the first field that needs a change, in the field's own words; nothing is sent until all three fit.
    const missing: Lane2Key | null =
      words.trim().length < 3 || words.trim().length > 300
        ? 'ws2.room.nextActionNeedWords'
        : !due
          ? 'ws2.room.nextActionNeedDue'
          : reason.trim().length < 3
            ? 'ws2.room.nextActionNeedReason'
            : null;
    setInvalid(
      missing === 'ws2.room.nextActionNeedWords'
        ? 'words'
        : missing === 'ws2.room.nextActionNeedDue'
          ? 'due'
          : missing
            ? 'reason'
            : null,
    );
    if (missing) {
      // The date field shows its own message beside it; the others use the form's banner.
      setNotice(
        missing === 'ws2.room.nextActionNeedDue' ? null : { kind: 'alert', text: w(missing) },
      );
      return;
    }
    const key = JSON.stringify([current.version, words.trim(), due, reason.trim()]);
    if (command.current?.key !== key) command.current = { key, id: crypto.randomUUID() };
    setBusy(true);
    setNotice(null);
    try {
      const response = await post('next-action', {
        tenant,
        commandId: command.current.id,
        missionId: mission.id,
        expectedVersion: current.version,
        nextAction: words.trim(),
        dueAt: due,
        reason: reason.trim(),
      });
      if (response.status === 409) {
        const body = (await response.json()) as {
          code?: string;
          error?: string;
          current?: { version: number; nextAction: string; dueAt: string | null };
        };
        if (body.code === 'STALE' && body.current) {
          setCurrent(body.current);
          setNotice({ kind: 'alert', text: w('ws2.room.nextActionStale') });
          return;
        }
        setNotice({ kind: 'alert', text: body.error ?? w('ws2.room.saveFailed') });
        return;
      }
      if (!response.ok) {
        setNotice({ kind: 'alert', text: await errorText(response, w('ws2.room.saveFailed')) });
        return;
      }
      onSaved(w('ws2.room.nextActionSaved'));
    } catch {
      setNotice({ kind: 'alert', text: w('ws2.room.noAnswer') });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="operator-form" onSubmit={submit} noValidate aria-busy={busy}>
      <p>{w('ws2.room.nextActionLead')}</p>
      <p data-testid="next-action-current">
        {w('ws2.room.nextActionCurrent')}: {current.nextAction}
        {current.dueAt ? ` · ${formatDateTime(current.dueAt)}` : ''}
      </p>
      <label className="field">
        {w('ws2.room.nextAction')}
        <input
          value={words}
          minLength={3}
          maxLength={300}
          aria-invalid={invalid === 'words' || undefined}
          aria-describedby={invalid === 'words' ? `${hint}-words ${hint}-error` : `${hint}-words`}
          onChange={(e) => {
            setWords(e.currentTarget.value);
            if (invalid === 'words') setInvalid(null);
          }}
        />
      </label>
      <p className="guide-hint" id={`${hint}-words`}>
        {w('ws2.room.nextActionHint')}
      </p>
      <DateTimeInput
        label={w('ws2.room.nextActionDue')}
        value={due}
        onChange={(value) => {
          setDue(value);
          if (invalid === 'due') setInvalid(null);
        }}
        error={invalid === 'due' ? w('ws2.room.nextActionNeedDue') : undefined}
        required
      />
      <label className="field">
        {w('ws2.assign.reason')}
        <textarea
          value={reason}
          maxLength={500}
          aria-invalid={invalid === 'reason' || undefined}
          aria-describedby={
            invalid === 'reason' ? `${hint}-reason ${hint}-error` : `${hint}-reason`
          }
          onChange={(e) => {
            setReason(e.currentTarget.value);
            if (invalid === 'reason') setInvalid(null);
          }}
        />
      </label>
      <p className="guide-hint" id={`${hint}-reason`}>
        {w('ws2.room.nextActionReasonHint')}
      </p>
      {notice && (
        <p
          id={`${hint}-error`}
          role={notice.kind}
          className={notice.kind === 'alert' ? 'ux-error-summary' : undefined}
        >
          {notice.text}
        </p>
      )}
      <button type="submit" className="primary-link" disabled={busy}>
        {w('ws2.room.save')}
      </button>
    </form>
  );
}

/** The history answer, or null when it is not in the shape the route gives (then it is treated as unreadable). */
function historyShape(value: unknown): AssignmentHistory | null {
  const v = value as Partial<AssignmentHistory> | null;
  return v &&
    typeof v.installed === 'boolean' &&
    v.can &&
    v.target &&
    Array.isArray(v.targets) &&
    Array.isArray(v.nextActions) &&
    Array.isArray(v.assignments)
    ? (v as AssignmentHistory)
    : null;
}

/** Reads the assignment history of one mission for the room; `failed` when it could not be read. */
export function useAssignmentHistory(tenant: string, missionId: string, revision: number) {
  const [state, setState] = useState<
    { kind: 'loading' } | { kind: 'failed' } | { kind: 'ok'; value: AssignmentHistory }
  >({ kind: 'loading' });
  useEffect(() => {
    let active = true;
    fetch(`/api/team-assignment/history?${new URLSearchParams({ tenant, mission: missionId })}`, {
      cache: 'no-store',
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('unreadable');
        const value = historyShape(await response.json());
        if (!value) throw new Error('unreadable');
        if (active) setState({ kind: 'ok', value });
      })
      .catch(() => active && setState({ kind: 'failed' }));
    return () => {
      active = false;
    };
  }, [tenant, missionId, revision]);
  return state;
}

/** The History tab's record of assignments, commitments and next actions, newest first. */
export function AssignmentHistoryList({
  state,
  ownerName,
}: {
  state: ReturnType<typeof useAssignmentHistory>;
  ownerName: (id: string) => string;
}) {
  if (state.kind === 'loading') return <p role="status">{w('ws2.today.loading')}</p>;
  if (state.kind === 'failed') return <p role="status">{w('ws2.room.historyFailed')}</p>;
  const h = state.value;
  if (!h.installed) return <p>{w('ws2.room.historyNotInstalled')}</p>;
  const rows = [
    ...h.assignments.map((a) => ({
      at: a.at,
      text: `${fill('ws2.room.historyAssigned', { from: ownerName(a.previousOwnerId), to: ownerName(a.newOwnerId), by: ownerName(a.actorId) })} ${a.reason}`,
    })),
    ...h.targets.map((t) => ({
      at: t.at,
      text: `${fill('ws2.room.historyTarget', { version: t.version, at: formatDateTime(t.targetAt), by: ownerName(t.setBy) })} ${t.reason}`,
    })),
    ...h.nextActions.map((n) => ({
      at: n.at,
      text: `${fill('ws2.room.historyNext', { words: n.nextAction, at: formatDateTime(n.dueAt), by: ownerName(n.setBy) })} ${n.reason}`,
    })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  if (!rows.length) return <p>{w('ws2.room.historyEmpty')}</p>;
  return (
    <ul data-testid="assignment-history">
      {rows.map((row, i) => (
        <li key={`${row.at}-${i}`}>
          <time dateTime={row.at}>{formatDateTime(row.at)}</time> · {row.text}
        </li>
      ))}
    </ul>
  );
}
