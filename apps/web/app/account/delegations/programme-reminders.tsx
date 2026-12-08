'use client';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import type { TermsState } from '@corridra/auth/customer-programme-terms';
import { MyReminders } from './my-reminders';
import { createPortal } from 'react-dom';
import { v18ProgrammeRoomWords } from '../../../lib/ux/account-v18-words';
import { useReadWhenRoomMoves, useRoomV2 } from './programme-room-context';
import { failureText, parseState, termsApi, TermsError } from './terms-client';
import { inRoomWords, viewExpired } from './programme-reads';

type Props = {
  subject: string;
  issuer: string;
  workspaceId: string;
  programmeId: string;
  coordinationEnabled?: boolean;
};
type Phase = 'loading' | 'ready' | 'denied' | 'unavailable' | 'failed';

// Who does what, and the person's own reminders, for one programme. It is the Reminders tab of the terms panel, moved
// under the tasks in Programme and meetings (CORRIDRA_UX_ROOM_V2): the same read of the terms state, the same owner
// command and the same reminders, with nothing changed.
export function ProgrammeReminders(props: Props) {
  return (
    <ScopedReminders
      key={props.issuer + ':' + props.subject + ':' + props.workspaceId + ':' + props.programmeId}
      {...props}
    />
  );
}

function ScopedReminders({
  subject,
  issuer,
  workspaceId,
  programmeId,
  coordinationEnabled,
}: Props) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [state, setState] = useState<TermsState | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [owners, setOwners] = useState<Record<string, { key: string; visible: boolean }>>({});
  const active = useRef(true);
  const task = useRef<AbortController | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const writing = useRef(false);
  const intent = useRef<{ signature: string; commandId: string } | null>(null);
  const api = useRef(termsApi(subject, issuer));
  // In the organising room each task's owner is a list in its row of the task table, and the rest of the owner command sits in the row's edit panel.
  const grid = useRoomV2()?.tasks;

  const changed = useRoomV2()?.changed;
  const lose = useCallback(
    (to: Phase, message = '') => {
      if (changed && message === viewExpired) return changed();
      if (timer.current) clearTimeout(timer.current);
      setState(null);
      setOwners({});
      intent.current = null;
      setPhase(to);
      setNotice(changed ? inRoomWords(message) : message);
    },
    [changed],
  );
  const load = useCallback(
    async (keepNotice = false) => {
      task.current?.abort();
      const controller = new AbortController();
      task.current = controller;
      if (!keepNotice) setNotice('');
      try {
        const st = parseState(
          await api.current.get({ view: 'state', workspaceId, programmeId }, controller.signal),
          workspaceId,
          programmeId,
        );
        if (controller.signal.aborted || !active.current) return;
        setState(st);
        setPhase('ready');
        setOwners(
          Object.fromEntries(
            st.tasks.map((x) => [
              x.id,
              { key: x.plan.assigneeKey ?? '', visible: x.plan.participantVisible },
            ]),
          ),
        );
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(
          () => lose('failed', 'This private view expired. Reload to check access again.'),
          Math.max(Date.parse(st.expiresAt) - Date.now(), 1000),
        );
      } catch (e) {
        if (controller.signal.aborted || !active.current) return;
        if (e instanceof TermsError && e.kind === 'denied')
          lose('denied', 'Account or programme access changed. Private details were cleared.');
        else if (e instanceof TermsError && e.kind === 'unavailable')
          lose('unavailable', 'Programme terms are unavailable right now.');
        else lose('failed', 'This could not be loaded. Reload to check access and try again.');
      }
    },
    [workspaceId, programmeId, lose],
  );
  useEffect(() => {
    active.current = true;
    void Promise.resolve().then(() => {
      if (active.current) void load();
    });
    return () => {
      active.current = false;
      task.current?.abort();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [load]);
  const readAgain = useCallback(() => void load(true), [load]);
  useReadWhenRoomMoves(readAgain);

  async function saveOwner(t: TermsState['tasks'][number]) {
    if (writing.current) return;
    const o = owners[t.id]!;
    const input = {
      taskId: t.id,
      expectedVersion: t.plan.version,
      assigneeKey: o.key || null,
      participantVisible: o.visible,
    };
    const signature = 'assign' + JSON.stringify(input);
    if (intent.current?.signature !== signature)
      intent.current = { signature, commandId: crypto.randomUUID() };
    writing.current = true;
    setBusy(true);
    setError('');
    try {
      await api.current.post('assign', {
        commandId: intent.current.commandId,
        workspaceId,
        programmeId,
        ...input,
      });
      intent.current = null;
      setNotice('Task owner saved.');
      await load(true);
    } catch (e) {
      if (e instanceof TermsError && e.kind === 'denied')
        lose('denied', 'Account or programme access changed. Private details were cleared.');
      else setError(failureText(e));
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  const ownerSelect = (
    x: TermsState['tasks'][number],
    o: { key: string; visible: boolean },
    onPick: (() => void) | undefined,
    quiet: boolean,
  ) => (
    <label className="field">
      {quiet ? (
        <span className="sr-only">{v18ProgrammeRoomWords.ownerOf(x.title)}</span>
      ) : (
        v18ProgrammeRoomWords.ownerOf(x.title)
      )}
      <select
        value={o.key}
        disabled={busy}
        onChange={(ev) => {
          setOwners({ ...owners, [x.id]: { ...o, key: ev.target.value } });
          onPick?.();
        }}
      >
        <option value="">{v18ProgrammeRoomWords.tasksTable.noOwner}</option>
        {state?.members.map((m) => (
          <option key={m.key} value={m.key}>
            {m.label}
            {m.isYou ? ' (you)' : ''}
          </option>
        ))}
      </select>
    </label>
  );
  const visibleBox = (x: TermsState['tasks'][number], o: { key: string; visible: boolean }) => (
    <label className="check-field">
      <input
        type="checkbox"
        checked={o.visible}
        disabled={busy}
        onChange={(ev) => setOwners({ ...owners, [x.id]: { ...o, visible: ev.target.checked } })}
      />
      Show the title and due date to people with a place
    </label>
  );
  const saveButton = (x: TermsState['tasks'][number], o: { key: string; visible: boolean }) => (
    <button
      type="button"
      className="text-link"
      disabled={
        busy || (o.key === (x.plan.assigneeKey ?? '') && o.visible === x.plan.participantVisible)
      }
      onClick={() => void saveOwner(x)}
    >
      Save Owner for {x.title}
    </button>
  );

  return (
    <section
      className="detail-card"
      aria-label="Programme reminders"
      aria-busy={busy || phase === 'loading'}
    >
      {grid ? null : <h4>Reminders</h4>}
      {phase === 'loading' && <p role="status">Loading reminders…</p>}
      {phase === 'unavailable' && <p role="status">{notice}</p>}
      {(phase === 'denied' || phase === 'failed') && (
        <>
          <p role="alert">{notice}</p>
          {phase === 'failed' && (
            <button type="button" className="text-link" onClick={() => void load()}>
              Try Again
            </button>
          )}
        </>
      )}
      {phase === 'ready' && state && (
        <div id={'terms-panel-' + programmeId + '-reminders'}>
          {notice && <p role="status">{notice}</p>}
          {error && <p role="alert">{error}</p>}
          {!grid && <h5>Who does what</h5>}
          {!coordinationEnabled ? (
            <p>Tasks are not switched on for this workspace.</p>
          ) : grid ? (
            <>
              {state.tasks.map((x) => {
                const o = owners[x.id] ?? { key: '', visible: false };
                const ownerCell = grid.slot('owner', x.id);
                const panel = grid.openId === x.id ? grid.slot('panel', x.id) : null;
                return (
                  <Fragment key={x.id}>
                    {ownerCell &&
                      createPortal(
                        ownerSelect(x, o, () => grid.open(x.id), true),
                        ownerCell,
                      )}
                    {panel &&
                      createPortal(
                        <div className="task-owner-panel">
                          {visibleBox(x, o)}
                          {saveButton(x, o)}
                        </div>,
                        panel,
                      )}
                  </Fragment>
                );
              })}
              {/* A task the table does not show yet (more tasks than its first page) keeps its controls here. */}
              {state.tasks.some((x) => !grid.slot('owner', x.id)) && (
                <ul>
                  {state.tasks
                    .filter((x) => !grid.slot('owner', x.id))
                    .map((x) => {
                      const o = owners[x.id] ?? { key: '', visible: false };
                      return (
                        <li key={x.id}>
                          <strong>{x.title}</strong>
                          {x.dueOn ? ' · due ' + x.dueOn : ''} ·{' '}
                          {x.status.toLowerCase().replace('_', ' ')}
                          {ownerSelect(x, o, undefined, false)}
                          {visibleBox(x, o)}
                          {saveButton(x, o)}
                        </li>
                      );
                    })}
                </ul>
              )}
            </>
          ) : state.tasks.length === 0 ? (
            <p>No tasks yet. Add tasks under Coordinate and report, then give them owners here.</p>
          ) : (
            <ul>
              {state.tasks.map((x) => {
                const o = owners[x.id] ?? { key: '', visible: false };
                return (
                  <li key={x.id}>
                    <strong>{x.title}</strong>
                    {x.dueOn ? ' · due ' + x.dueOn : ''} ·{' '}
                    {x.status.toLowerCase().replace('_', ' ')}
                    <label className="field">
                      Owner of {x.title}
                      <select
                        value={o.key}
                        disabled={busy}
                        onChange={(ev) =>
                          setOwners({ ...owners, [x.id]: { ...o, key: ev.target.value } })
                        }
                      >
                        <option value="">No one yet</option>
                        {state.members.map((m) => (
                          <option key={m.key} value={m.key}>
                            {m.label}
                            {m.isYou ? ' (you)' : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="check-field">
                      <input
                        type="checkbox"
                        checked={o.visible}
                        disabled={busy}
                        onChange={(ev) =>
                          setOwners({ ...owners, [x.id]: { ...o, visible: ev.target.checked } })
                        }
                      />
                      Show the title and due date to people with a place
                    </label>
                    <button
                      type="button"
                      className="text-link"
                      disabled={
                        busy ||
                        (o.key === (x.plan.assigneeKey ?? '') &&
                          o.visible === x.plan.participantVisible)
                      }
                      onClick={() => void saveOwner(x)}
                    >
                      Save Owner for {x.title}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <MyReminders subject={subject} issuer={issuer} />
        </div>
      )}
    </section>
  );
}
