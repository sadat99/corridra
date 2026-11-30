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
import { CountryOptions } from './country-options';
import type { Mission, Owner } from './missions';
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

/** The zone staff type times in: the team works in Dhaka time, and the field says so (OV3-21). */
const teamZone = 'Asia/Dhaka';
const sameInstant = (a: string | null, b: string | null) =>
  !!a && !!b && new Date(a).getTime() === new Date(b).getTime();

type Field = 'words' | 'due' | 'reason' | 'commitment' | 'profile';
type Result = { part: string; saved: boolean; text: string };

/**
 * Operator v3 (OV3-21, owner decision V8): the one dialog behind "Change Owner and Next Action". It asks for the
 * owner, the next action, a required due date and a reason, and carries the commitment and the market and target
 * profile in closed groups. A group is drawn only when this person may use it (`can`, read by the server). Each part
 * still goes to its own existing command and nothing here is a second authority: the owner or details to the mission
 * command, a changed next action or due date alone to the next-action command (the mission command does not write the
 * ADR-094 next-action version) and a commitment to the commitment command. A part is sent only if it changed. When
 * one saves and another is refused, the line names each result and what was typed stays.
 */
export function OwnerNextActionForm({
  tenant,
  mission,
  owners,
  can,
  target,
  canAssign,
  assign,
  onBusy,
  onProgress,
  onSaved,
}: {
  tenant: string;
  mission: Mission;
  owners: Owner[];
  /** What the server lets this person do on this mission (the assignment history read); null while unread. */
  can: AssignmentHistory['can'] | null;
  target: AssignmentHistory['target'] | null;
  /** The mission command's authority: an owner, admin or operator on an open mission. */
  canAssign: boolean;
  /** Sends one mission command through the page's code-checked request and throws the server's words. */
  assign: (body: unknown) => Promise<unknown>;
  /** Tells the dialog a request is out, so it cannot be closed under it. */
  onBusy: (busy: boolean) => void;
  /** A part saved and another did not: the mission is read again and the dialog stays open. */
  onProgress: () => Promise<void>;
  onSaved: (text: string) => void;
}) {
  const hint = useId();
  const commitmentAllowed = can?.setTarget === true && target !== null;
  const nextActionAllowed = canAssign || can?.changeNextAction === true;
  const [owner, setOwner] = useState(mission.owner_id);
  const [words, setWords] = useState(mission.next_action);
  const [due, setDue] = useState<string | null>(mission.due_at);
  const [reason, setReason] = useState('');
  const [commitment, setCommitment] = useState<string | null>(target?.targetAt ?? null);
  const [market, setMarket] = useState(mission.country_code ?? 'OTHER');
  const [profile, setProfile] = useState(mission.target_profile ?? '');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [commitmentOpen, setCommitmentOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [invalid, setInvalid] = useState<Field | null>(null);
  // What a stale answer sent back, used while the page still holds the older mission or commitment.
  const [stale, setStale] = useState<{
    forVersion: number;
    version: number;
    nextAction: string;
    dueAt: string | null;
  } | null>(null);
  const [staleTarget, setStaleTarget] = useState<AssignmentHistory['target'] | null>(null);
  const now =
    stale && stale.forVersion === mission.version
      ? stale
      : {
          version: mission.version,
          nextAction: mission.next_action,
          dueAt: mission.due_at as string | null,
        };
  const targetNow = staleTarget ?? target ?? { version: 0, targetAt: null };
  const command = useRef<{ key: string; id: string } | null>(null);
  const commandFor = (key: string) => {
    if (command.current?.key !== key) command.current = { key, id: crypto.randomUUID() };
    return command.current.id;
  };
  const ownerChanged = owner !== mission.owner_id;
  const detailsChanged =
    canAssign &&
    (market !== (mission.country_code ?? 'OTHER') || profile !== (mission.target_profile ?? ''));
  const actionChanged =
    nextActionAllowed && (words.trim() !== now.nextAction || !sameInstant(due, now.dueAt));
  const commitmentChanged =
    commitmentAllowed && !!commitment && !sameInstant(commitment, targetNow.targetAt);
  // The owner and the market or target profile can only go to the mission command, and so can a next action that
  // this person may not send to the next-action command.
  const viaMission =
    canAssign && (ownerChanged || detailsChanged || (actionChanged && !can?.changeNextAction));
  const viaNextAction = !viaMission && actionChanged;

  function stop(field: Field, text: string | null) {
    setInvalid(field);
    setNotice(text ? { kind: 'alert', text } : null);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (nextActionAllowed && (words.trim().length < 3 || words.trim().length > 300))
      return stop('words', w('ws2.room.nextActionNeedWords'));
    if (nextActionAllowed && !due) return stop('due', null);
    if (!ownerChanged && !detailsChanged && !actionChanged && !commitmentChanged) {
      setInvalid(null);
      setNotice({ kind: 'alert', text: 'Nothing has changed yet. Change a field, then save.' });
      return;
    }
    if (reason.trim().length < (commitmentChanged ? 10 : 3))
      return stop(
        'reason',
        commitmentChanged ? w('ws2.assign.needReason') : w('ws2.room.nextActionNeedReason'),
      );
    if (commitmentChanged && Date.parse(commitment!) <= Date.now()) return stop('commitment', null);
    if (viaMission && profile.trim().length < 3) {
      // The mission command refuses an empty target profile, so its group opens and asks for it.
      setDetailsOpen(true);
      return stop('profile', 'Write the target profile in 3 to 1000 characters.');
    }
    setInvalid(null);
    setNotice(null);
    setBusy(true);
    onBusy(true);
    const results: Result[] = [];
    try {
      if (viaMission) {
        try {
          await assign({
            id: mission.id,
            version: mission.version,
            commandId: commandFor(
              JSON.stringify([
                'mission',
                mission.version,
                owner,
                words.trim(),
                due,
                market,
                profile,
                reason.trim(),
              ]),
            ),
            action: 'assign',
            reason: reason.trim(),
            ownerId: owner,
            nextAction: words.trim(),
            dueAt: new Date(due ?? mission.due_at).toISOString(),
            marketCode: market,
            targetProfile: profile,
          });
          results.push({ part: 'Owner and next action', saved: true, text: '' });
        } catch (error) {
          results.push({
            part: 'Owner and next action',
            saved: false,
            text: error instanceof Error ? error.message : w('ws2.room.saveFailed'),
          });
        }
      } else if (viaNextAction) {
        results.push(await sendNextAction());
      }
      if (commitmentChanged) results.push(await sendCommitment());
    } finally {
      setBusy(false);
      onBusy(false);
    }
    const failed = results.filter((r) => !r.saved);
    const saved = results.filter((r) => r.saved);
    if (!failed.length) {
      const changed = [
        ownerChanged && viaMission ? 'owner' : '',
        actionChanged ? 'next action and due date' : '',
        detailsChanged ? 'market and target profile' : '',
        commitmentChanged ? 'commitment' : '',
      ].filter(Boolean);
      onSaved(`Owner and Next Action saved. Changed: ${changed.join(', ')}.`);
      return;
    }
    setNotice({
      kind: 'alert',
      text: [
        ...saved.map((r) => `${r.part} saved.`),
        ...failed.map((r) => `${r.part} not saved: ${r.text}`),
      ].join(' '),
    });
    // A saved part moved the mission on: the page reads it again, and what was typed for the other part stays.
    if (saved.length) await onProgress();
  }
  async function sendNextAction(): Promise<Result> {
    const part = 'Next action';
    try {
      const response = await post('next-action', {
        tenant,
        commandId: commandFor(
          JSON.stringify(['next', now.version, words.trim(), due, reason.trim()]),
        ),
        missionId: mission.id,
        expectedVersion: now.version,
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
          setStale({ forVersion: mission.version, ...body.current });
          return { part, saved: false, text: w('ws2.room.nextActionStale') };
        }
        return { part, saved: false, text: body.error ?? w('ws2.room.saveFailed') };
      }
      if (!response.ok)
        return { part, saved: false, text: await errorText(response, w('ws2.room.saveFailed')) };
      return { part, saved: true, text: '' };
    } catch {
      return { part, saved: false, text: w('ws2.room.noAnswer') };
    }
  }
  async function sendCommitment(): Promise<Result> {
    const part = 'Commitment';
    try {
      const response = await post('target', {
        tenant,
        commandId: commandFor(
          JSON.stringify(['target', targetNow.version, commitment, reason.trim()]),
        ),
        missionId: mission.id,
        expectedTargetVersion: targetNow.version,
        targetAt: commitment,
        reason: reason.trim(),
      });
      if (response.status === 409) {
        const body = (await response.json()) as {
          code?: string;
          error?: string;
          current?: { targetVersion: number; targetAt: string | null };
        };
        if (body.code === 'STALE' && body.current) {
          setStaleTarget({ version: body.current.targetVersion, targetAt: body.current.targetAt });
          return { part, saved: false, text: w('ws2.room.commitmentStale') };
        }
        return { part, saved: false, text: body.error ?? w('ws2.room.saveFailed') };
      }
      if (!response.ok)
        return { part, saved: false, text: await errorText(response, w('ws2.room.saveFailed')) };
      return { part, saved: true, text: '' };
    } catch {
      return { part, saved: false, text: w('ws2.room.noAnswer') };
    }
  }
  const invalidMark = (field: Field) => (invalid === field ? true : undefined);
  return (
    <form className="operator-form owner-next-form" onSubmit={submit} noValidate aria-busy={busy}>
      {canAssign && (
        <label className="field">
          Assigned owner
          <select
            value={owner}
            disabled={busy}
            data-autofocus
            onChange={(e) => setOwner(e.currentTarget.value)}
          >
            {owners.map((o) => (
              <option key={o.user_id} value={o.user_id}>
                {o.name} · {o.role}
              </option>
            ))}
          </select>
        </label>
      )}
      {nextActionAllowed && (
        <>
          <label className="field">
            {w('ws2.room.nextAction')}
            <input
              value={words}
              minLength={3}
              maxLength={300}
              disabled={busy}
              data-autofocus={canAssign ? undefined : true}
              aria-invalid={invalidMark('words')}
              aria-describedby={`${hint}-words`}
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
            label="Due at"
            value={due}
            timeZone={teamZone}
            disabled={busy}
            onChange={(value) => {
              setDue(value);
              if (invalid === 'due') setInvalid(null);
            }}
            error={invalid === 'due' ? w('ws2.room.nextActionNeedDue') : undefined}
            required
          />
        </>
      )}
      <label className="field">
        Reason for change
        <textarea
          value={reason}
          maxLength={500}
          disabled={busy}
          aria-invalid={invalidMark('reason')}
          aria-describedby={ownerChanged ? `${hint}-handover` : undefined}
          onChange={(e) => {
            setReason(e.currentTarget.value);
            if (invalid === 'reason') setInvalid(null);
          }}
        />
      </label>
      {ownerChanged && (
        <p className="guide-hint" id={`${hint}-handover`}>
          This note is kept as the hand-over note for them.
        </p>
      )}
      {commitmentAllowed && (
        <details
          className="owner-next-group"
          open={commitmentOpen || invalid === 'commitment'}
          onToggle={(e) => setCommitmentOpen(e.currentTarget.open)}
        >
          <summary>Commitment</summary>
          <p>
            {w('ws2.room.commitment')}:{' '}
            {targetNow.targetAt ? formatDateTime(targetNow.targetAt) : w('ws2.room.commitmentNone')}
          </p>
          <DateTimeInput
            label={w('ws2.room.commitmentAt')}
            value={commitment}
            timeZone={teamZone}
            disabled={busy}
            onChange={(value) => {
              setCommitment(value);
              if (invalid === 'commitment') setInvalid(null);
            }}
            error={invalid === 'commitment' ? w('ws2.room.commitmentNeedTime') : undefined}
          />
        </details>
      )}
      {canAssign && (
        <details
          className="owner-next-group"
          open={detailsOpen}
          onToggle={(e) => setDetailsOpen(e.currentTarget.open)}
        >
          <summary>Market and Target Profile</summary>
          <label className="field">
            Structured market
            <select
              value={market}
              disabled={busy}
              onChange={(e) => setMarket(e.currentTarget.value)}
            >
              <CountryOptions />
              <option value="OTHER">Other / needs classification</option>
            </select>
          </label>
          <label className="field">
            Target profile
            <textarea
              value={profile}
              minLength={3}
              maxLength={1000}
              disabled={busy}
              aria-invalid={invalidMark('profile')}
              onChange={(e) => {
                setProfile(e.currentTarget.value);
                if (invalid === 'profile') setInvalid(null);
              }}
            />
          </label>
        </details>
      )}
      {notice && (
        <p role={notice.kind} className={notice.kind === 'alert' ? 'ux-error-summary' : undefined}>
          {notice.text}
        </p>
      )}
      <button type="submit" className="primary-link" disabled={busy}>
        Save Changes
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
