'use client';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  ProgrammeProjection,
  OwnProgrammeProjection,
} from '@corridra/auth/customer-programme-projections';
import { realCustomerInput } from '@corridra/domain/customer-input-mode';
import { formatDate, formatDateTime } from '../../../lib/ux/format';
import { groupAgendaByDay } from '../../../lib/programme-agenda';
import { DateTimeInput } from '../../../components/ux/date-time-input';
import { Place } from '../../../components/ux/flag';
import { placeName } from '../request-words';
import { v18ProgrammeRoomWords } from '../../../lib/ux/account-v18-words';
import { useReadWhenRoomMoves, useRoomV2 } from './programme-room-context';
import { readFetch, writeFetch } from './programme-reads';

type Identity = { subject: string; issuer: string };
// What a confirmed save reports back to the form that sent it.
type SavedReceipt = { resourceId: unknown; version: number };
type Query =
  | { view: 'owner'; workspaceId: string; programmeId: string; after?: string }
  | { view: 'own'; registrationId: string; after?: string };
const missingLabels: Record<string, string> = {
  confirmedPlace: 'Confirmed place',
  currentEligibility: 'Current eligibility',
  currentTerms: 'Current terms acceptance',
  currentSharedCompany: 'Current shared company profile',
};
/**
 * When a scheduled activity runs: in the programme's time zone, else the activity's own, else UTC, which the line
 * then says was not recorded.
 */
export function agendaTimes(
  row: Pick<ProgrammeProjection['agenda'][number], 'startsAt' | 'endsAt' | 'timezone'>,
  zone: string | undefined,
): string {
  const recorded = zone ?? row.timezone;
  const moment = (at: string | null) => formatDateTime(at ?? '', { timeZone: recorded ?? 'UTC' });
  return `${moment(row.startsAt)} to ${moment(row.endsAt)}${recorded ? '' : ', time zone not recorded'}`;
}
function useProjection<T extends { expiresAt: string }>(identity: Identity, query: Query) {
  const [data, setData] = useState<T | null>(null),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [canRetry, setCanRetry] = useState(false),
    [visible, setVisible] = useState(false);
  const request = useRef<AbortController | null>(null),
    sequence = useRef(0),
    pending = useRef<{
      signature: string;
      body: Record<string, unknown>;
      onSaved?: (receipt: SavedReceipt) => void;
    } | null>(null),
    mounted = useRef(true);
  const queryText = new URLSearchParams(query).toString();
  const host = useCallback((node: HTMLElement | null) => {
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      queueMicrotask(() => setVisible(true));
      return;
    }
    const observer = new IntersectionObserver((e) => setVisible(!!e.at(-1)?.isIntersecting), {
      rootMargin: '200px',
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const headers = {
    'x-corridra-customer-subject': identity.subject,
    'x-corridra-customer-issuer': identity.issuer,
  };
  const load = useCallback(async (): Promise<void> => {
    if (document.hidden) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const ticket = ++sequence.current;
    try {
      const response = await readFetch('/api/customer-programme-projections?' + queryText, {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          'x-corridra-customer-subject': identity.subject,
          'x-corridra-customer-issuer': identity.issuer,
        },
        signal: controller.signal,
      });
      if (!response.ok)
        throw Error(
          response.status === 403
            ? 'This view needs the permitted programme account.'
            : response.status === 429
              ? 'Too many requests just now. Wait a minute, then refresh.'
              : 'Programme data could not be read.',
        );
      const value = (await response.json()) as T & Record<string, unknown>,
        q = new URLSearchParams(queryText);
      if (
        !value ||
        !Number.isFinite(Date.parse(value.expiresAt)) ||
        Date.parse(value.expiresAt) <= Date.now() ||
        (q.get('view') === 'owner'
          ? value.workspaceId !== q.get('workspaceId') ||
            value.programmeId !== q.get('programmeId') ||
            !Array.isArray(value.companies) ||
            !Array.isArray(value.agenda)
          : value.registrationId !== q.get('registrationId') || !Array.isArray(value.missionLinks))
      )
        throw Error('Programme context changed. Refresh this page.');
      if (ticket === sequence.current && mounted.current) {
        setData(value);
        setNotice('');
      }
    } catch (error) {
      if (!controller.signal.aborted && ticket === sequence.current && mounted.current) {
        setData(null);
        setNotice(
          error instanceof TypeError
            ? 'Programme data did not arrive. Check your connection, then refresh.'
            : error instanceof Error
              ? error.message
              : 'Programme data is unavailable.',
        );
      }
    }
  }, [queryText, identity.subject, identity.issuer]);
  useEffect(() => {
    mounted.current = true;
    const initial = visible ? setTimeout(() => void load(), 0) : undefined;
    const cancel = () => {
      ++sequence.current;
      request.current?.abort();
    };
    const visibility = () => {
      if (document.hidden) {
        ++sequence.current;
        request.current?.abort();
        setData(null);
      } else if (visible) void load();
    };
    document.addEventListener('visibilitychange', visibility);
    return () => {
      mounted.current = false;
      clearTimeout(initial);
      cancel();
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [load, visible]);
  useEffect(() => {
    if (!data) return;
    const remaining = Date.parse(data.expiresAt) - Date.now();
    const expiry = setTimeout(() => setData(null), Math.max(0, remaining));
    const renew = visible
      ? setTimeout(() => void load(), Math.max(1000, remaining - 5000))
      : undefined;
    return () => {
      clearTimeout(expiry);
      clearTimeout(renew);
    };
  }, [data, visible, load]);
  async function send(input: Record<string, unknown>, onSaved?: (receipt: SavedReceipt) => void) {
    if (busy) return false;
    const signature = JSON.stringify(input);
    if (pending.current?.signature !== signature)
      pending.current = {
        signature,
        body: { ...input, commandId: crypto.randomUUID(), acknowledged: true },
        onSaved,
      };
    setBusy(true);
    setNotice('');
    try {
      const response = await writeFetch('/api/customer-programme-projections', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify(pending.current.body),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw Error(
          typeof body?.error === 'string'
            ? body.error
            : 'Change could not be confirmed. Refresh before trying again.',
        );
      }
      const receipt = (await response.json()) as Record<string, unknown>;
      const expectedResource = input.registrationId ?? input.linkId ?? input.taskId;
      if (
        receipt.commandId !== pending.current.body.commandId ||
        receipt.resourceId !== expectedResource ||
        receipt.version !== Number(input.expectedVersion) + 1 ||
        !Number.isFinite(Date.parse(String(receipt.expiresAt))) ||
        Date.parse(String(receipt.expiresAt)) <= Date.now()
      )
        throw Error('Save could not be confirmed. Retry the same change.');
      if (!mounted.current) return false;
      pending.current.onSaved?.({
        resourceId: receipt.resourceId,
        version: Number(receipt.version),
      });
      pending.current = null;
      setCanRetry(false);
      await load();
      return true;
    } catch (error) {
      if (mounted.current) {
        setCanRetry(true);
        setData(null);
        setNotice(
          error instanceof TypeError
            ? 'The change did not reach Corridra. Check your connection, then retry the same change.'
            : error instanceof Error
              ? error.message
              : 'Change could not be confirmed. Refresh before trying again.',
        );
      }
      return false;
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  async function retry() {
    const body = pending.current?.body;
    if (!body) return;
    const input = { ...body };
    delete input.commandId;
    delete input.acknowledged;
    await send(input, pending.current?.onSaved);
  }
  // Forget an unconfirmed change, for a form that moves on to something else. Returns what was dropped, if anything.
  function discard() {
    const dropped = pending.current?.body ?? null;
    if (!dropped) return null;
    pending.current = null;
    setCanRetry(false);
    setNotice('');
    return dropped;
  }
  return { data, notice, busy, load, send, host, retry, canRetry, discard };
}

/**
 * The organiser's projection for the Programme Room's Overview (approved work rooms, 5 Nov 2026): the same read,
 * the same access rules, the same expiry and the same hiding as the panels below, and nothing it can write.
 */
export function useProgrammeGlance(identity: Identity, workspaceId: string, programmeId: string) {
  const { data, notice, host } = useProjection<ProgrammeProjection>(identity, {
    view: 'owner',
    workspaceId,
    programmeId,
  });
  return { data, notice, host };
}

export function ProgrammeProjectionPanel(
  props: Identity & {
    workspaceId: string;
    programmeId: string;
    view: 'companies' | 'agenda' | 'results';
  },
) {
  return (
    <OwnerPanel
      key={[props.subject, props.issuer, props.workspaceId, props.programmeId].join(':')}
      {...props}
    />
  );
}
function OwnerPanel(
  props: Identity & {
    workspaceId: string;
    programmeId: string;
    view: 'companies' | 'agenda' | 'results';
  },
) {
  const [after, setAfter] = useState<string | undefined>(),
    [taskId, setTaskId] = useState(''),
    [start, setStart] = useState<string | null>(null),
    [end, setEnd] = useState<string | null>(null),
    [audience, setAudience] = useState<'ALL' | 'SELECTED'>('ALL'),
    [attendees, setAttendees] = useState<string[]>([]),
    // The activity version the organiser saw when the form was filled; saves are checked against it.
    [seenVersion, setSeenVersion] = useState<number | null>(null),
    // Title of the activity whose last change could not be confirmed when the form moved away from it.
    [unconfirmedTitle, setUnconfirmedTitle] = useState<string | null>(null);
  const shownTask = useRef(''),
    activitySelect = useRef<HTMLSelectElement>(null),
    staleNotice = useId();
  const { host, ...view } = useProjection<ProgrammeProjection>(props, {
    view: 'owner',
    workspaceId: props.workspaceId,
    programmeId: props.programmeId,
    ...(after ? { after } : {}),
  });
  // In the organising room the programme is read again when the person comes back to this view, so there is no refresh
  // button: only a read that gave no data offers Try Again.
  const room = useRoomV2();
  const inRoom = room !== null;
  // In the organising room the agenda is the When column of the task table, and the form is drawn in the open row (or, for
  // a new activity, under the button), so it is closed until one is asked for.
  const grid = props.view === 'agenda' ? room?.tasks : undefined;
  const [adding, setAdding] = useState(false);
  useReadWhenRoomMoves(() => void view.load());
  const d = view.data;
  const task = d?.agenda.find((t) => t.taskId === taskId),
    zone = d?.context?.timezone;
  const stale = !view.busy && !!task && seenVersion !== null && task.version !== seenVersion;
  function edit(id: string) {
    const row = d?.agenda.find((t) => t.taskId === id);
    if (!row) return;
    // A change left unconfirmed for another activity must not be retried against this one, and the
    // organiser is told it may or may not have been saved.
    const dropped = view.discard();
    setUnconfirmedTitle(
      dropped ? (d?.agenda.find((t) => t.taskId === dropped.taskId)?.title ?? 'an activity') : null,
    );
    shownTask.current = id;
    setTaskId(id);
    setSeenVersion(row.version);
    setStart(row.startsAt);
    setEnd(row.endsAt);
    setAudience(row.audience);
    setAttendees(row.attendees);
  }
  function startActivity() {
    view.discard();
    shownTask.current = '';
    setTaskId('');
    setSeenVersion(null);
    setStart(null);
    setEnd(null);
    setAudience('ALL');
    setAttendees([]);
  }
  const latestEdit = useRef(edit);
  const openedFor = useRef<string | null>(null);
  const openId = grid?.openId ?? null;
  const rowKnown = !!d?.agenda.some((t) => t.taskId === openId);
  useEffect(() => {
    latestEdit.current = edit;
  });
  useEffect(() => {
    if (openId === null) openedFor.current = null;
    else if (rowKnown && openedFor.current !== openId) {
      openedFor.current = openId;
      latestEdit.current(openId);
      setAdding(false);
    }
  }, [openId, rowKnown]);
  // Only a save of the activity the form shows moves the version the form is checked against.
  const savedByThisForm = (saved: SavedReceipt) => {
    if (saved.resourceId === shownTask.current) setSeenVersion(saved.version);
  };
  const paging =
    d && (after || d.nextAfter) ? (
      <div className="button-row">
        {after && (
          <button
            className="text-link"
            type="button"
            disabled={view.busy}
            onClick={() => setAfter(undefined)}
          >
            First Participant Page
          </button>
        )}
        {d.nextAfter && (
          <button
            className="text-link"
            type="button"
            disabled={view.busy}
            onClick={() => setAfter(d.nextAfter!)}
          >
            Next Participant Page
          </button>
        )}
      </div>
    ) : null;
  const grouped = groupAgendaByDay(d?.agenda ?? [], d?.conflicts ?? [], zone);
  const agendaRow = (row: ProgrammeProjection['agenda'][number], overlapsWith: string[]) => (
    <li key={row.taskId}>
      <strong>{row.title}</strong> · {row.status}
      {row.needsReview && (
        <>
          {' · '}
          <strong>Needs review</strong>
        </>
      )}
      {row.scheduled && <p>{agendaTimes(row, zone)}</p>}
      {overlapsWith.length > 0 && (
        <p>
          <strong>Overlaps with {overlapsWith.join(', ')}</strong>
        </p>
      )}
      {row.needsReview && <p role="status">Programme dates changed. Review this activity.</p>}
      <button
        className="text-link"
        type="button"
        disabled={view.busy}
        onClick={() => edit(row.taskId)}
      >
        Edit Schedule for {row.title}
      </button>
    </li>
  );
  const panel = openId ? (grid?.slot('panel', openId) ?? null) : null;
  // The form an organiser fills to schedule one activity; the agenda has a row for every task, so it is there whenever a task is.
  const scheduleForm =
    d && d.agenda.length > 0 ? (
      <form
        className="operator-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!task || !start || !end || seenVersion === null || stale) return;
          void view.send(
            {
              action: 'schedule',
              workspaceId: props.workspaceId,
              programmeId: props.programmeId,
              taskId,
              expectedVersion: seenVersion,
              scheduled: true,
              startsAt: start,
              endsAt: end,
              audience,
              attendees: audience === 'ALL' ? [] : attendees,
            },
            savedByThisForm,
          );
        }}
      >
        <label className="field">
          Activity
          <select
            ref={activitySelect}
            value={taskId}
            disabled={view.busy}
            required
            onChange={(e) => edit(e.target.value)}
          >
            <option value="">Choose an existing coordination task</option>
            {d.agenda.map((t) => (
              <option key={t.taskId} value={t.taskId}>
                {t.title}
              </option>
            ))}
          </select>
        </label>
        <DateTimeInput
          label="Activity starts"
          value={start}
          onChange={setStart}
          timeZone={zone}
          disabled={view.busy || !zone}
          required
        />
        <DateTimeInput
          label="Activity ends"
          value={end}
          onChange={setEnd}
          timeZone={zone}
          disabled={view.busy || !zone}
          required
        />
        <label className="field">
          Attendees
          <select
            value={audience}
            disabled={view.busy}
            onChange={(e) => {
              setAudience(e.target.value as 'ALL' | 'SELECTED');
              setAttendees([]);
            }}
          >
            <option value="ALL">All active participants</option>
            <option value="SELECTED">Selected active participants</option>
          </select>
        </label>
        {audience === 'SELECTED' && (
          <fieldset>
            <legend>Select participants ({attendees.length} selected across pages)</legend>
            {d.companies.map((row) => (
              <label className="check-field" key={row.registrationId}>
                <input
                  type="checkbox"
                  checked={attendees.includes(row.registrationId)}
                  disabled={view.busy}
                  onChange={(e) =>
                    setAttendees((a) =>
                      e.target.checked
                        ? [...a, row.registrationId]
                        : a.filter((x) => x !== row.registrationId),
                    )
                  }
                />
                {row.label}
              </label>
            ))}
            {paging}
          </fieldset>
        )}
        {stale && (
          <>
            <p role="status" id={staleNotice}>
              This activity changed after you opened it. That can be another organiser, or your own
              earlier save that could not be confirmed. Reloading replaces the entries currently
              typed with the latest saved schedule.
            </p>
            <button
              className="text-link"
              type="button"
              onClick={() => {
                edit(taskId);
                activitySelect.current?.focus();
              }}
            >
              Reload This Activity
            </button>
          </>
        )}
        <button
          className="primary-link"
          type="submit"
          aria-describedby={stale ? staleNotice : undefined}
          disabled={
            view.busy ||
            stale ||
            !zone ||
            !task ||
            task.status === 'CANCELLED' ||
            (audience === 'SELECTED' && !attendees.length)
          }
        >
          Save Activity Schedule
        </button>
        {task?.scheduled && (
          <button
            className="text-link"
            type="button"
            aria-describedby={stale ? staleNotice : undefined}
            disabled={view.busy || stale || seenVersion === null}
            onClick={() =>
              void view.send(
                {
                  action: 'schedule',
                  workspaceId: props.workspaceId,
                  programmeId: props.programmeId,
                  taskId,
                  expectedVersion: seenVersion,
                  scheduled: false,
                },
                savedByThisForm,
              )
            }
          >
            Remove Schedule
          </button>
        )}
      </form>
    ) : null;
  const countsNote = (
    <p>
      Counts come only from missions that a participant chose to share and separately allowed to be
      counted. A participant&apos;s own report of a meeting never counts as qualified.
    </p>
  );
  const overlaps = new Map<string, string[]>();
  for (const { row, overlapsWith } of grouped.days.flatMap((day) => day.items))
    overlaps.set(row.taskId, overlapsWith);
  const whenCell = (row: ProgrammeProjection['agenda'][number]) => (
    <>
      {row.scheduled ? agendaTimes(row, zone) : v18ProgrammeRoomWords.tasksTable.notScheduled}
      {row.needsReview && (
        <>
          {' · '}
          <strong>Needs review</strong>
        </>
      )}
      {(overlaps.get(row.taskId) ?? []).length > 0 && (
        <span className="task-meta">
          <strong>Overlaps with {overlaps.get(row.taskId)!.join(', ')}</strong>
        </span>
      )}
      {row.needsReview && (
        <span className="task-meta" role="status">
          Programme dates changed. Review this activity.
        </span>
      )}
    </>
  );
  // With nobody registered the readiness card would only say 0 of 0, so the organising room leaves it out.
  if (inRoom && props.view === 'companies' && d && d.readiness.activeParticipants === 0)
    return <section ref={host} aria-label="Programme companies and readiness" hidden />;
  return (
    <section
      ref={host}
      className={inRoom && props.view === 'results' ? 'detail-card' : undefined}
      aria-label={
        props.view === 'results'
          ? 'Programme results'
          : props.view === 'companies'
            ? 'Programme companies and readiness'
            : 'Programme timed agenda'
      }
      aria-busy={view.busy}
    >
      {inRoom && props.view !== 'agenda' ? null : (
        <h4>
          {props.view === 'results'
            ? 'Meeting results'
            : props.view === 'companies'
              ? 'Companies and readiness'
              : grid
                ? v18ProgrammeRoomWords.tasksTable.addActivityTitle
                : 'Timed agenda'}
        </h4>
      )}
      {view.notice && <p role="alert">{view.notice}</p>}
      {view.canRetry && (
        <button
          className="text-link"
          type="button"
          disabled={view.busy}
          onClick={() => void view.retry()}
        >
          Retry Same Change
        </button>
      )}
      {(!inRoom || !d) && (
        <button
          className="text-link"
          type="button"
          disabled={view.busy}
          onClick={() => void view.load()}
        >
          {inRoom ? 'Try Again' : 'Refresh Programme Projection'}
        </button>
      )}
      {props.view === 'results' ? (
        <>
          {inRoom ? (
            <details>
              <summary>{v18ProgrammeRoomWords.meetingCountsSummary}</summary>
              {countsNote}
            </details>
          ) : (
            countsNote
          )}
          {!d ? (
            <p role="status">
              {inRoom
                ? 'Not measured yet: programme data is loading or could not be read. Try Again.'
                : 'Not measured yet: programme data is loading or has expired. Refresh to read it again.'}
            </p>
          ) : d.meetings.scheduled === null || d.meetings.qualifiedHeld === null ? (
            <p>
              {d.meetings.state === 'NOT_SHARED'
                ? 'Not shared: no participant has allowed meeting counts yet.'
                : 'Not measured yet: the shared missions are unavailable, so no count can be given.'}
            </p>
          ) : (
            <>
              <p>Scheduled meetings: {d.meetings.scheduled}</p>
              <p>Qualified held meetings: {d.meetings.qualifiedHeld}</p>
              <p>
                Counts cover {d.meetings.sharedLinks} permitted shared mission links from{' '}
                {d.meetings.participantsSharing} of {d.readiness.activeParticipants} active
                participants. They do not represent all private activity.
              </p>
              {d.meetings.unavailableLinks > 0 && (
                <p>{d.meetings.unavailableLinks} shared links are unavailable and excluded.</p>
              )}
            </>
          )}
        </>
      ) : !d ? (
        <p role="status">
          {inRoom
            ? 'Programme data is loading or could not be read. Try Again.'
            : 'Programme data is loading or has expired. Refresh to read it again.'}
        </p>
      ) : props.view === 'companies' ? (
        <>
          <p>
            <strong>
              {d.readiness.readyParticipants} of {d.readiness.activeParticipants} active
              participants ready
            </strong>
          </p>
          <p>
            Ready means an active registration, current eligibility, confirmed place, current terms
            accepted and a current shared company profile. This checklist is not legal, financial or
            company verification.
          </p>
          {d.companies.length === 0 ? (
            <p>No active participants on this page.</p>
          ) : (
            <ul>
              {d.companies.map((row) => (
                <li key={row.registrationId}>
                  <h5>{row.label}</h5>
                  {row.company ? (
                    <>
                      <p>
                        {row.company.name} ·{' '}
                        <Place
                          value={row.company.countryCode}
                          name={placeName(row.company.countryCode)}
                        />
                      </p>
                      <p>
                        {row.company.roles.join(', ')} · {row.company.sectors.join(', ')}
                      </p>
                      <p>{row.company.objective}</p>
                      <p>
                        Participant-shared, self-reported · profile version{' '}
                        {row.company.profileVersion}
                      </p>
                    </>
                  ) : (
                    <p>Company not shared or unavailable.</p>
                  )}
                  <p>
                    {row.ready
                      ? 'Ready'
                      : 'Still needed: ' + row.missing.map((x) => missingLabels[x] ?? x).join(', ')}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {paging}
          <h5>Meetings from explicitly shared missions</h5>
          {d.meetings.scheduled === null ? (
            <p>
              Meeting counts are {d.meetings.state === 'NOT_SHARED' ? 'not shared' : 'unavailable'}.
            </p>
          ) : (
            <>
              <p>
                Scheduled meetings: {d.meetings.scheduled}. Qualified held meetings:{' '}
                {d.meetings.qualifiedHeld}.
              </p>
              <p>
                Counts cover {d.meetings.sharedLinks} permitted shared mission links from{' '}
                {d.meetings.participantsSharing} of {d.readiness.activeParticipants} active
                participants. They do not represent all private activity.
              </p>
              {d.meetings.unavailableLinks > 0 && (
                <p>{d.meetings.unavailableLinks} shared links are unavailable and excluded.</p>
              )}
            </>
          )}
        </>
      ) : (
        <>
          <p>
            Activities use the programme time zone
            {zone ? ': ' + zone : '. Set programme dates and time zone in Overview first.'}.
          </p>
          {d.conflicts.length > 0 ? (
            <div role="status">
              <h5>Attendee overlaps</h5>
              <ul>
                {d.conflicts.map((c) => (
                  <li key={c.left + ':' + c.right}>
                    {d.agenda.find((t) => t.taskId === c.left)?.title} overlaps{' '}
                    {d.agenda.find((t) => t.taskId === c.right)?.title}.
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p>No attendee overlaps recorded.</p>
          )}
          {unconfirmedTitle && (
            <p role="status">
              An earlier change to {unconfirmedTitle} could not be confirmed and may or may not have
              been saved. Check its schedule in the list before changing it again.
            </p>
          )}
          {grid ? (
            <>
              {d.agenda.map((row) => {
                const cell = grid.slot('when', row.taskId);
                return cell ? createPortal(whenCell(row), cell, row.taskId) : null;
              })}
              {/* An activity the table does not show yet (more tasks than its first page) keeps its schedule and Edit Schedule here. */}
              {d.agenda.some((row) => !grid.slot('when', row.taskId)) && (
                <>
                  <h5>{v18ProgrammeRoomWords.moreTasksHeading}</h5>
                  <ul>
                    {d.agenda
                      .filter((row) => !grid.slot('when', row.taskId))
                      .map((row) => (
                        <li key={row.taskId}>
                          <strong>{row.title}</strong> · {row.status} · {whenCell(row)}{' '}
                          <button
                            className="text-link"
                            type="button"
                            disabled={view.busy}
                            onClick={() => {
                              grid.open(null);
                              edit(row.taskId);
                              setAdding(true);
                            }}
                          >
                            Edit Schedule for {row.title}
                          </button>
                        </li>
                      ))}
                  </ul>
                </>
              )}
              {d.agenda.length === 0 ? (
                <p>{v18ProgrammeRoomWords.noTasksToSchedule}</p>
              ) : (
                <>
                  <p>{v18ProgrammeRoomWords.tasksTable.addActivityLine}</p>
                  {adding ? (
                    <button
                      className="text-link"
                      type="button"
                      disabled={view.busy}
                      onClick={() => setAdding(false)}
                    >
                      {v18ProgrammeRoomWords.tasksTable.closeActivity}
                    </button>
                  ) : (
                    <button
                      className="text-link"
                      type="button"
                      disabled={view.busy}
                      onClick={() => {
                        grid.open(null);
                        startActivity();
                        setAdding(true);
                      }}
                    >
                      {v18ProgrammeRoomWords.tasksTable.addActivity}
                    </button>
                  )}
                  {adding && !openId ? scheduleForm : null}
                  {openId && panel ? createPortal(scheduleForm, panel) : null}
                </>
              )}
            </>
          ) : (
            <>
              {grouped.days.map((day) => (
                <section key={day.zone + day.dayKey} aria-labelledby={'agenda-day-' + day.dayKey}>
                  <h5 id={'agenda-day-' + day.dayKey}>
                    {formatDate(day.headingAt, { timeZone: day.zone })}
                  </h5>
                  <ul>{day.items.map(({ row, overlapsWith }) => agendaRow(row, overlapsWith))}</ul>
                </section>
              ))}
              {grouped.zoneMissing.length > 0 && (
                <section aria-labelledby="agenda-zone-missing">
                  <h5 id="agenda-zone-missing">Time zone not recorded</h5>
                  <ul>{grouped.zoneMissing.map((row) => agendaRow(row, []))}</ul>
                </section>
              )}
              {grouped.unscheduled.length > 0 && (
                <section aria-labelledby="agenda-unscheduled">
                  <h5 id="agenda-unscheduled">Not scheduled yet</h5>
                  <ul>{grouped.unscheduled.map((row) => agendaRow(row, []))}</ul>
                </section>
              )}
              {d.agenda.length === 0 ? (
                <p>
                  Create a coordination task in Plan and report, then return here to schedule it.
                </p>
              ) : (
                scheduleForm
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}

export function ParticipantProjectionSharing(props: Identity & { registrationId: string }) {
  return (
    <OwnSharing key={[props.issuer, props.subject, props.registrationId].join(':')} {...props} />
  );
}
function OwnSharing(props: Identity & { registrationId: string }) {
  const [objective, setObjective] = useState(''),
    [consentProfileId, setConsentProfileId] = useState<string | null>(null),
    [after, setAfter] = useState<string | undefined>();
  const heading = useRef<HTMLHeadingElement>(null);
  const { host, ...view } = useProjection<OwnProgrammeProjection>(props, {
      view: 'own',
      registrationId: props.registrationId,
      ...(after ? { after } : {}),
    }),
    d = view.data;
  return (
    <section ref={host} aria-label="Programme company and meeting sharing" aria-busy={view.busy}>
      <h4 ref={heading} tabIndex={-1}>
        Company and meeting sharing
      </h4>
      <p>
        The programme owner and admins can see only the fields you explicitly share here.
        Meeting-count permission is separate from sharing an objective.
      </p>
      {view.notice && <p role="alert">{view.notice}</p>}
      {view.canRetry && (
        <button
          className="text-link"
          type="button"
          disabled={view.busy}
          onClick={() => void view.retry()}
        >
          Retry Same Change
        </button>
      )}
      <button
        className="text-link reload-v18"
        type="button"
        disabled={view.busy}
        onClick={() => void view.load()}
      >
        Refresh Sharing
      </button>
      {!d ? (
        <p role="status">Sharing data is loading or has expired.</p>
      ) : (
        <>
          {d.profile && d.active ? (
            <form
              className="operator-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (!d.profile || consentProfileId !== d.profile.id) return;
                void view
                  .send({
                    action: 'company',
                    registrationId: props.registrationId,
                    expectedVersion: d.company.version,
                    shared: true,
                    profileId: d.profile.id,
                    profileVersion: d.profile.version,
                    objective,
                  })
                  .then((ok) => {
                    if (ok) setConsentProfileId(null);
                  });
              }}
            >
              <h5>Review the exact company fields</h5>
              <p>
                {d.profile.name} ·{' '}
                <Place value={d.profile.countryCode} name={placeName(d.profile.countryCode)} />
              </p>
              <p>
                {d.profile.roles.join(', ')} · {d.profile.sectors.join(', ')}
              </p>
              <label className="field">
                Short objective to share
                {!realCustomerInput() && (
                  <span>Use made-up information starting with “Synthetic ”.</span>
                )}
                <textarea
                  required
                  minLength={realCustomerInput() ? 2 : 11}
                  maxLength={500}
                  value={objective}
                  disabled={view.busy}
                  onChange={(e) => setObjective(e.target.value)}
                />
              </label>
              <label className="check-field">
                <input
                  type="checkbox"
                  required
                  checked={consentProfileId === d.profile.id}
                  disabled={view.busy}
                  onChange={(e) => setConsentProfileId(e.target.checked ? d.profile!.id : null)}
                />
                I agree to share these company fields and this objective with the programme owner
                and admins.
              </label>
              <button
                className="primary-link"
                type="submit"
                disabled={view.busy || consentProfileId !== d.profile.id}
              >
                {d.company.shared ? 'Update Company Sharing' : 'Share Company Profile'}
              </button>
            </form>
          ) : (
            <p>
              Confirm your place using your company profile in Your place first. Sharing also
              requires an active registration and current company authority.
            </p>
          )}
          {d.company.sourceChanged && (
            <>
              <p role="status">
                {d.profile && d.active
                  ? 'Your company for this place changed after you shared. Programme organisers do not see a company until you review it and share again.'
                  : 'Your company for this place changed after you shared. Programme organisers do not see a company until you share again.'}
              </p>
              <button
                className="text-link"
                type="button"
                disabled={view.busy}
                onClick={() =>
                  void view
                    .send({
                      action: 'company',
                      registrationId: props.registrationId,
                      expectedVersion: d.company.version,
                      shared: false,
                    })
                    .then((ok) => {
                      // The button leaves the page once cleared; keep keyboard focus inside this section.
                      if (ok) heading.current?.focus();
                    })
                }
              >
                Clear Earlier Company Permission
              </button>
            </>
          )}
          {d.company.shared && (
            <>
              <p>
                Company sharing is on. Changes to your private profile are not automatically shared.
              </p>
              <button
                className="text-link"
                type="button"
                disabled={view.busy}
                onClick={() =>
                  void view.send({
                    action: 'company',
                    registrationId: props.registrationId,
                    expectedVersion: d.company.version,
                    shared: false,
                  })
                }
              >
                Stop Sharing Company
              </button>
            </>
          )}
          <h5>Aggregate meeting counts</h5>
          <p>
            Sharing permits scheduled and qualified-held counts only. It does not share contacts,
            meeting titles, notes, offers or financial values.
          </p>
          {d.missionLinks.length === 0 ? (
            <p>Share a mission objective first to choose its separate count permission here.</p>
          ) : (
            <ul>
              {d.missionLinks.map((link) => (
                <li key={link.id}>
                  <p>{link.summary ?? 'Shared mission is unavailable'}</p>
                  <label className="check-field">
                    <input
                      type="checkbox"
                      checked={link.shared}
                      disabled={view.busy || (!link.available && !link.shared)}
                      onChange={(e) =>
                        void view.send({
                          action: 'meetings',
                          linkId: link.id,
                          expectedVersion: link.version,
                          shared: e.target.checked,
                        })
                      }
                    />
                    Share aggregate meeting counts for this mission
                  </label>
                  {!link.available && <p>Source access is unavailable; its counts are excluded.</p>}
                </li>
              ))}
            </ul>
          )}
          {(after || d.nextLinkAfter) && (
            <div className="button-row">
              {after && (
                <button className="text-link" type="button" onClick={() => setAfter(undefined)}>
                  First Mission Page
                </button>
              )}
              {d.nextLinkAfter && (
                <button
                  className="text-link"
                  type="button"
                  onClick={() => setAfter(d.nextLinkAfter!)}
                >
                  Next Mission Page
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
