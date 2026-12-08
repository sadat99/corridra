'use client';
import { customerLabelAllowed, realCustomerInput } from '@corridra/domain/customer-input-mode';
import { customerProvenanceAllowed } from '@corridra/domain/customer-input-mode';
import { useCallback, useEffect, useRef, useState } from 'react';
import { inRoomWords, readFetch, writeFetch } from './programme-reads';
import { useRoomV2 } from './programme-room-context';
export type ParticipantScope = {
  subject: string;
  issuer: string;
  workspaceId?: string;
  programmeId?: string;
};
export type Invitation = {
  id: string;
  label: string;
  expiresAt: string;
  status: 'ISSUED' | 'USED' | 'UNAVAILABLE';
};
export type Registration = {
  id: string;
  programmeId?: string;
  displayLabel?: string;
  // Present only where participant label correction is installed; absent means the controls stay hidden.
  labelVersion?: number;
  // Who made the latest correction of the label, when there was one.
  labelChangedBy?: 'participant' | 'organiser';
  consentedAt?: string;
  name?: string;
  reportingPurpose?: string;
  status: 'REGISTERED' | 'REVOKED' | 'WITHDRAWN';
};
type View = {
  invitations: Invitation[];
  registrations: Registration[];
  nextInvitationAfter: string | null;
  nextRegistrationAfter: string | null;
};
// The refusal the database gives while a programme is archived (owner decision of 6 Nov 2026), shown as it is.
export const archivedProgrammeMessage =
  'This programme is archived. Restore it to accept new invitations and registrations.';
// What a participant reads for the same rule: they cannot restore anything.
export const archivedParticipantMessage =
  'This programme is archived and is not accepting registrations right now.';
// The same rule when it is the whole workspace that is archived, for a member and for an invitee.
const archivedWorkspaceMessages = [
  'This workspace is archived. Restore it to send new private requests, invitations and registrations.',
  'This workspace is archived and is not accepting new invitations or registrations right now.',
];
export type ParticipantCommand = Record<string, unknown> & { action: string; commandId?: string };
export const isUuid = (v: unknown): v is string =>
  typeof v === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, min: number, max: number): v is string =>
  typeof v === 'string' && v.length >= min && v.length <= max;
const date = (v: unknown): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v));
const syntheticLabel = (v: unknown): v is string =>
  text(v, 11, 120) && customerLabelAllowed(v) && !/[\u0000-\u001f\u007f]/u.test(v);
export function parseParticipantView(value: unknown, scope: ParticipantScope): View {
  if (
    !object(value) ||
    !customerProvenanceAllowed(value.synthetic) ||
    !Array.isArray(value.registrations) ||
    value.registrations.length > 25
  )
    throw Error('Invalid participant view');
  const manage = !!scope.programmeId;
  if (
    manage &&
    (value.workspaceId !== scope.workspaceId || value.programmeId !== scope.programmeId)
  )
    throw Error('Participant scope changed');
  const registrations: Registration[] = value.registrations.map((r) => {
    if (
      !object(r) ||
      !isUuid(r.id) ||
      !['REGISTERED', 'REVOKED', 'WITHDRAWN'].includes(String(r.status))
    )
      throw Error('Invalid registration');
    if (
      r.labelVersion !== undefined &&
      !(Number.isInteger(r.labelVersion) && Number(r.labelVersion) >= 0)
    )
      throw Error('Invalid label version');
    const changedBy: Registration['labelChangedBy'] =
      r.labelChangedBy === 'participant'
        ? 'participant'
        : r.labelChangedBy === 'organiser'
          ? 'organiser'
          : undefined;
    const base = {
      id: r.id,
      status: r.status as Registration['status'],
      ...(r.labelVersion === undefined ? {} : { labelVersion: Number(r.labelVersion) }),
      ...(changedBy ? { labelChangedBy: changedBy } : {}),
    };
    if (manage) {
      if (!syntheticLabel(r.displayLabel) || !date(r.consentedAt))
        throw Error('Invalid registration');
      return { ...base, displayLabel: r.displayLabel, consentedAt: r.consentedAt };
    }
    if (!isUuid(r.programmeId) || !customerProvenanceAllowed(r.synthetic))
      throw Error('Invalid own registration');
    if (r.status !== 'REGISTERED') return { ...base, programmeId: r.programmeId };
    if (
      !text(r.name, 3, 160) ||
      !text(r.reportingPurpose, 10, 500) ||
      !syntheticLabel(r.displayLabel) ||
      !date(r.consentedAt)
    )
      throw Error('Invalid programme metadata');
    return {
      ...base,
      programmeId: r.programmeId,
      name: r.name,
      reportingPurpose: r.reportingPurpose,
      displayLabel: r.displayLabel,
      consentedAt: r.consentedAt,
    };
  });
  let invitations: Invitation[] = [];
  if (manage) {
    if (!Array.isArray(value.invitations) || value.invitations.length > 25)
      throw Error('Invalid invitations');
    invitations = value.invitations.map((i) => {
      if (
        !object(i) ||
        !isUuid(i.id) ||
        !syntheticLabel(i.label) ||
        !date(i.expiresAt) ||
        !['ISSUED', 'USED', 'UNAVAILABLE'].includes(String(i.status))
      )
        throw Error('Invalid invitation');
      return {
        id: i.id,
        label: i.label,
        expiresAt: i.expiresAt,
        status: (i.status === 'ISSUED' && Date.parse(i.expiresAt) <= Date.now()
          ? 'UNAVAILABLE'
          : i.status) as Invitation['status'],
      };
    });
  }
  const nextI = manage ? value.nextInvitationAfter : null,
    nextR = manage ? value.nextRegistrationAfter : value.nextAfter;
  for (const [rows, next] of [
    [invitations, nextI],
    [registrations, nextR],
  ] as const)
    if (
      new Set(rows.map((r) => r.id)).size !== rows.length ||
      !(next === null || (isUuid(next) && next === rows.at(-1)?.id))
    )
      throw Error('Invalid participant cursor');
  return {
    invitations,
    registrations,
    nextInvitationAfter: nextI as string | null,
    nextRegistrationAfter: nextR as string | null,
  };
}
export function parseParticipantResult(value: unknown, payload: ParticipantCommand) {
  if (!object(value) || !customerProvenanceAllowed(value.synthetic) || !isUuid(value.programmeId))
    throw Error('Unconfirmed participant response');
  if (payload.programmeId && value.programmeId !== payload.programmeId)
    throw Error('Unconfirmed programme scope');
  if (payload.action === 'preview') {
    if (
      !text(value.name, 3, 160) ||
      !text(value.reportingPurpose, 10, 500) ||
      !date(value.expiresAt) ||
      Date.parse(value.expiresAt) <= Date.now()
    )
      throw Error('Invalid invitation preview');
    return {
      action: 'preview',
      programmeId: value.programmeId,
      name: value.name,
      reportingPurpose: value.reportingPurpose,
      expiresAt: value.expiresAt,
    };
  }
  if (!isUuid(value.id)) throw Error('Unconfirmed participant response');
  if (payload.action === 'emailInvitation') {
    if (
      value.id !== payload.invitationId ||
      !['sent', 'not_sent', 'off'].includes(String(value.email))
    )
      throw Error('Unconfirmed invitation email');
    return {
      action: 'emailInvitation',
      id: value.id,
      programmeId: value.programmeId,
      email: value.email,
    };
  }
  if (payload.action === 'invite') {
    if (
      !date(value.expiresAt) ||
      typeof value.issued !== 'boolean' ||
      (value.issued
        ? !text(value.token, 43, 43) ||
          !/^[A-Za-z0-9_-]{43}$/.test(value.token) ||
          Date.parse(value.expiresAt) <= Date.now()
        : value.token !== null)
    )
      throw Error('Unconfirmed invitation issuance');
    return {
      action: 'invite',
      id: value.id,
      programmeId: value.programmeId,
      expiresAt: value.expiresAt,
      issued: value.issued,
      token: value.issued ? value.token : null,
      canEmail: value.canEmail === true,
    };
  }
  const expected =
    payload.action === 'accept'
      ? ['REGISTERED']
      : payload.action === 'withdraw'
        ? ['WITHDRAWN']
        : ['REVOKED', 'WITHDRAWN'];
  if (
    !expected.includes(String(value.status)) ||
    (payload.targetId && value.id !== payload.targetId) ||
    (payload.registrationId && value.id !== payload.registrationId)
  )
    throw Error('Unconfirmed participant outcome');
  return {
    action: payload.action,
    id: value.id,
    programmeId: value.programmeId,
    status: value.status,
  };
}
export function useParticipantView(
  scope: ParticipantScope,
  clearDraft: () => void,
  onOutcome?: (command: ParticipantCommand) => void,
  /**
   * ADR-084 S3 (people board): keep what was read on screen while a reload runs, and say that it is refreshing, so a
   * saved command does not unmount the lists. Expiry, a refusal, a failed read or a hidden page still clear it.
   */
  keepWhileReloading = false,
) {
  const { subject, issuer, workspaceId, programmeId } = scope;
  const [data, setData] = useState<View | null>(null),
    [status, setStatus] = useState<'loading' | 'ready' | 'failed' | 'unavailable' | 'denied'>(
      'loading',
    );
  const [busy, setBusy] = useState(false),
    [visible, setVisible] = useState(true),
    [notice, setNotice] = useState(''),
    [refreshing, setRefreshing] = useState(false),
    // When what was read stops being valid (epoch milliseconds), so a holder of a copy can drop it on time too.
    [validUntil, setValidUntil] = useState<number | null>(null);
  const [pending, setPending] = useState<ParticipantCommand | null>(null),
    [result, setResult] = useState<Record<string, unknown> | null>(null);
  const active = useRef(false),
    available = useRef(false),
    get = useRef<AbortController | null>(null),
    post = useRef<AbortController | null>(null),
    reading = useRef(false),
    writing = useRef(false),
    intent = useRef<ParticipantCommand | null>(null),
    deadline = useRef(0),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    // CQ-87: the programme name from the invitation the person checked, for a plain confirmation.
    previewName = useRef<string | null>(null);
  // The one place that ends everything in flight. Every request owns an AbortController and every await is followed by a check of
  // it, so aborting here means a late answer (fetched before the end, delivered after) is discarded and can never bring private
  // details back. Used when access is refused, when the view expires, when the page is hidden and on unmount.
  const invalidate = useCallback(() => {
    available.current = false;
    if (timer.current) clearTimeout(timer.current);
    get.current?.abort();
    post.current?.abort();
    reading.current = false;
    writing.current = false;
    setRefreshing(false);
  }, []);
  const changed = useRoomV2()?.changed;
  const expire = useCallback(() => {
    // In the room a view that ran out of time is read again by the room, with no sentence about reloading.
    if (changed) return changed();
    invalidate();
    setBusy(false);
    setData(null);
    setResult(null);
    setStatus('failed');
    setNotice('This private view expired. Reload to check access again.');
  }, [invalidate, changed]);
  const deny = useCallback(() => {
    invalidate();
    setBusy(false);
    intent.current = null;
    setPending(null);
    setData(null);
    setResult(null);
    setStatus('denied');
    setNotice('Account or programme access changed. Private details were cleared.');
    clearDraft();
  }, [clearDraft, invalidate]);
  const load = useCallback(
    async (
      which?: 'invitations' | 'registrations',
      cursor?: string,
      preserveResult = false,
      // What is on screen stays while this one read runs, so the place and the focus of the person are kept.
      keepView = false,
    ) => {
      if (reading.current || writing.current || !active.current) return;
      reading.current = true;
      setBusy(true);
      if (!which) {
        available.current = false;
        // What stays on screen keeps its deadline and its timer while it is read again, so a read that hangs cannot keep a
        // one-time code or a private list past its expiry. A read that answers sets both afresh, below.
        if (keepWhileReloading || keepView) setRefreshing(true);
        else {
          deadline.current = 0;
          if (timer.current) clearTimeout(timer.current);
          setData(null);
          setStatus('loading');
        }
        if (!preserveResult) {
          setResult(null);
          setNotice('');
        }
      }
      const task = new AbortController();
      get.current = task;
      try {
        const query = new URLSearchParams(
          programmeId
            ? { view: 'manage', workspaceId: workspaceId!, programmeId }
            : { view: 'own' },
        );
        if (which && cursor)
          query.set(
            programmeId
              ? which === 'invitations'
                ? 'invitationAfter'
                : 'registrationAfter'
              : 'after',
            cursor,
          );
        const response = await readFetch('/api/customer-programme-participants?' + query, {
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'x-corridra-customer-subject': subject, 'x-corridra-customer-issuer': issuer },
          signal: task.signal,
        });
        if (task.signal.aborted || !active.current) return;
        if ([401, 403, 409].includes(response.status)) {
          deny();
          return;
        }
        if (response.status === 503) {
          available.current = false;
          if (timer.current) clearTimeout(timer.current);
          setData(null);
          setResult(null);
          setStatus('unavailable');
          return;
        }
        if (!response.ok) throw Error('Participant read failed');
        const value = parseParticipantView(await response.json(), {
          subject,
          issuer,
          workspaceId,
          programmeId,
        });
        if (task.signal.aborted || !active.current) return;
        if (!which) deadline.current = Date.now() + 60000;
        for (const invitation of value.invitations)
          if (invitation.status === 'ISSUED')
            deadline.current = Math.min(deadline.current, Date.parse(invitation.expiresAt));
        if (deadline.current <= Date.now()) {
          expire();
          return;
        }
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(expire, deadline.current - Date.now());
        setValidUntil(deadline.current);
        setData((old) => {
          if (!which || !old) return value;
          if (which === 'invitations')
            return {
              ...old,
              invitations: [
                ...old.invitations,
                ...value.invitations.filter((r) => !old.invitations.some((p) => p.id === r.id)),
              ],
              nextInvitationAfter: value.nextInvitationAfter,
            };
          return {
            ...old,
            registrations: [
              ...old.registrations,
              ...value.registrations.filter((r) => !old.registrations.some((p) => p.id === r.id)),
            ],
            nextRegistrationAfter: value.nextRegistrationAfter,
          };
        });
        available.current = true;
        setStatus('ready');
      } catch {
        if (!task.signal.aborted && active.current) {
          available.current = false;
          if (timer.current) clearTimeout(timer.current);
          setData(null);
          setResult(null);
          setStatus('failed');
          setNotice('Participant details could not be checked. Reload to try again.');
        }
      } finally {
        if (!task.signal.aborted && active.current) {
          reading.current = false;
          setBusy(false);
          setRefreshing(false);
        }
      }
    },
    [subject, issuer, workspaceId, programmeId, deny, expire, keepWhileReloading],
  );
  const send = useCallback(
    async (payload: ParticipantCommand) => {
      if (
        writing.current ||
        reading.current ||
        !active.current ||
        !available.current ||
        status !== 'ready'
      )
        return;
      if (deadline.current <= Date.now()) {
        expire();
        return;
      }
      const command = intent.current ?? payload;
      // The command kept for an exact retry and the one shown as pending are always the same one: a kept command is sent
      // in place of whatever is asked next, so it must never be kept without the retry button and the folded forms that
      // say so. An email in flight changes nothing the screens show, so it is kept only once its outcome is unconfirmed
      // and the page keeps its length until then; one cut off by a hidden page or an expired view is not kept at all.
      const keepForRetry = () => {
        intent.current = command;
        setPending(command);
      };
      if (command.action !== 'preview' && command.action !== 'emailInvitation') keepForRetry();
      writing.current = true;
      setBusy(true);
      // Where this command's words go. An email's are kept on the code it sends (`emailNote`), so the screen says them
      // beside the Email Invitation button and the notice under the section, and with it the page length, is left alone.
      // With no code on screen (an email retried after a reload) they go under the section like any other command's.
      const besideCode = command.action === 'emailInvitation' && result?.action === 'invite';
      const say = (words: string) =>
        besideCode
          ? setResult((old) => (old ? { ...old, emailNote: words } : old))
          : setNotice(words);
      say('');
      if (command.action !== 'emailInvitation') setResult(null);
      const task = new AbortController();
      post.current = task;
      try {
        const response = await writeFetch('/api/customer-programme-participants', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: {
            'content-type': 'application/json',
            'x-corridra-customer-subject': subject,
            'x-corridra-customer-issuer': issuer,
          },
          body: JSON.stringify(command),
          signal: task.signal,
        });
        if (task.signal.aborted || !active.current) return;
        if ([401, 403].includes(response.status)) {
          if (command.action !== 'preview') {
            deny();
            return;
          }
          // The route refuses a wrong or expired code exactly as it refuses lost access. The person keeps the page and the
          // code they typed; the list is read again in place, and that read clears everything if access really is gone.
          setResult({ action: 'previewRefused', requestToken: command.token });
          writing.current = false;
          await load(undefined, undefined, true, true);
          return;
        }
        if (response.status === 409) {
          intent.current = null;
          setPending(null);
          const refusal = String(
            ((await response.json().catch(() => null)) as { error?: string } | null)?.error ?? '',
          );
          if (
            refusal === archivedProgrammeMessage ||
            refusal === archivedParticipantMessage ||
            archivedWorkspaceMessages.includes(refusal)
          ) {
            say(refusal);
            return;
          }
          setData(null);
          setStatus('failed');
          setNotice('This request conflicts with current state. Reload before trying again.');
          return;
        }
        if (response.status === 503) {
          available.current = false;
          if (timer.current) clearTimeout(timer.current);
          if (command.action !== 'preview') keepForRetry();
          setData(null);
          setStatus('unavailable');
          setNotice('Participation is unavailable. Reload before retrying an unconfirmed request.');
          return;
        }
        if ([400, 415, 422].includes(response.status)) {
          intent.current = null;
          setPending(null);
          say('This request was not accepted. Check the details and try again.');
          return;
        }
        if (!response.ok) throw Error('Unconfirmed participant command');
        const value = parseParticipantResult(await response.json(), command);
        if (task.signal.aborted || !active.current) return;
        if (typeof value.expiresAt === 'string') {
          deadline.current = Math.min(deadline.current, Date.parse(value.expiresAt));
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(expire, Math.max(0, deadline.current - Date.now()));
          setValidUntil(deadline.current);
        }
        if (command.action === 'preview')
          previewName.current = typeof value.name === 'string' ? value.name : null;
        setResult((old) =>
          command.action === 'emailInvitation'
            ? old?.action === 'invite' && old.id === value.id
              ? { ...old, email: value.email }
              : null
            : {
                ...value,
                ...(command.action === 'preview' ? { requestToken: command.token } : {}),
              },
        );
        if (command.action !== 'preview') {
          onOutcome?.(command);
          intent.current = null;
          setPending(null);
          writing.current = false;
          say(
            command.action === 'emailInvitation'
              ? value.email === 'sent'
                ? 'Invitation email sent.'
                : 'The email was not sent. Retry the email or copy the code and share it yourself.'
              : command.action === 'invite'
                ? value.issued
                  ? realCustomerInput()
                    ? 'The invitation code is ready. Copy it and send it to the participant yourself.'
                    : 'The sample invitation code is ready. No message was sent.'
                  : 'The invitation already exists. Its code cannot be shown again; create a replacement code.'
                : command.action === 'accept'
                  ? previewName.current
                    ? `You’re registered for ${previewName.current}.`
                    : 'You’re registered for this programme.'
                  : 'The programme access change is saved. Check the updated list.',
          );
          // An email changes nothing in the list, so the code and its button stay where they are while it is read again.
          await load(undefined, undefined, true, command.action === 'emailInvitation');
        }
        if (task.signal.aborted || !active.current) return;
        return value;
      } catch {
        if (!task.signal.aborted && active.current) {
          if (command.action !== 'preview') keepForRetry();
          say(
            command.action === 'preview'
              ? 'The invitation could not be checked. Try again.'
              : 'Saving could not be confirmed. Retry the same request before changing it.',
          );
        }
      } finally {
        if (!task.signal.aborted && active.current) {
          writing.current = false;
          setBusy(false);
        }
      }
    },
    [subject, issuer, load, deny, expire, status, result, onOutcome],
  );
  useEffect(() => {
    active.current = true;
    void Promise.resolve().then(() => {
      if (active.current) void load();
    });
    const hide = () => {
      invalidate();
      setBusy(false);
      setVisible(false);
      setData(null);
      setResult(null);
      setNotice('');
      setStatus('loading');
    };
    const show = () => {
      setVisible(true);
      void load();
    };
    const visibility = () => (document.visibilityState === 'hidden' ? hide() : show());
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', show);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      active.current = false;
      invalidate();
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', show);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [load, invalidate]);
  return {
    data,
    status,
    busy,
    refreshing,
    visible,
    notice: changed ? inRoomWords(notice) : notice,
    pending,
    result,
    load,
    send,
    deny,
    validUntil,
  };
}
