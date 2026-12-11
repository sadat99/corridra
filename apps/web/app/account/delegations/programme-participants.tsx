'use client';
import { realCustomerInput } from '@corridra/domain/customer-input-mode';
import { ProgrammeObjectives } from './programme-objectives';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { formatDateTime } from '../../../lib/ux/format';
import Link from 'next/link';
import { CopyButton } from '../../../components/ux/copy-button';
import {
  archivedProgrammeMessage,
  useParticipantView,
  type ParticipantScope,
} from './participant-client';
import { ParticipantLabelEditor, dropLabelDrafts } from './participant-label';
import { ProgrammePeopleBoard } from './programme-people-board';
import {
  v18ProgrammeRoomWords,
  v18StageSectionWords as stageSectionWords,
} from '../../../lib/ux/account-v18-words';
import { useReadWhenRoomMoves, useRoomV2 } from './programme-room-context';
import type { ReadState } from './programme-people-board-model';
type Props = ParticipantScope & {
  workspaceId: string;
  programmeId: string;
  missionSharesEnabled?: boolean;
  /** ADR-084 S3: the people board comes first and the invitation and access controls sit in one closed disclosure. */
  boardEnabled?: boolean;
  /** Where the programme has a public page panel, the board also reads its applications. */
  applicationsOn?: boolean;
  /** Counts the changes made in the public page panel; the board reads its applications again when it grows. */
  pageChanges?: number;
  // An archived programme takes no new invitations or registrations until it is restored (owner, 6 Nov 2026).
  archived?: boolean;
  /**
   * The organising room draws this panel by stage, each time with its own part: `invite` (Invite a participant and the
   * invitations), `registered` (the people who registered) and `board` (the people board, where it is on). Without a
   * part the panel is whole, as the earlier room draws it.
   */
  part?: 'invite' | 'registered' | 'board';
};
export function ProgrammeParticipants(props: Props) {
  return (
    <ScopedParticipants
      key={props.issuer + ':' + props.subject + ':' + props.workspaceId + ':' + props.programmeId}
      {...props}
    />
  );
}
function ScopedParticipants(props: Props) {
  const labelInput = useRef<HTMLInputElement>(null);
  const [label, setLabel] = useState(realCustomerInput() ? '' : 'Synthetic participant invitation'),
    [recipientEmail, setRecipientEmail] = useState(''),
    [reason, setReason] = useState(''),
    [issueAck, setIssueAck] = useState(false),
    [changeAck, setChangeAck] = useState(false),
    [error, setError] = useState('');
  const [changeTarget, setChangeTarget] = useState<{
    id: string;
    kind: 'invitation' | 'registration';
  } | null>(null);
  const [accessError, setAccessError] = useState('');
  const clear = useCallback(() => {
    // Whatever refused access, the typed label corrections go with the rest of the private details.
    dropLabelDrafts();
    setLabel(realCustomerInput() ? '' : 'Synthetic participant invitation');
    setRecipientEmail('');
    setChangeTarget(null);
    setAccessError('');
    setReason('');
    setIssueAck(false);
    setChangeAck(false);
    setError('');
  }, []);
  const saved = useCallback((command: { action: string }) => {
    if (command.action === 'emailInvitation') return;
    if (command.action === 'invite') {
      setLabel(realCustomerInput() ? '' : 'Synthetic participant invitation');
      setRecipientEmail('');
      setIssueAck(false);
    } else {
      setChangeTarget(null);
      setReason('');
      setChangeAck(false);
      setAccessError('');
    }
  }, []);
  // The people board keeps what it already shows while the list is read again after a saved command.
  const view = useParticipantView(props, clear, saved, props.boardEnabled === true);
  // In the organising room the list is read again when the person comes back to this view; there is no Reload button.
  const room = useRoomV2();
  const inRoom = room !== null;
  useReadWhenRoomMoves(() => void view.load());
  // The invitation and access disclosure keeps its open state when the list refreshes or expires.
  const [manageOpen, setManageOpen] = useState(false);
  const [labelNote, setLabelNote] = useState('');
  const codeInput = useRef<HTMLInputElement>(null);
  // Email Invitation is disabled while its request runs, which drops focus from it; focus goes back when the answer is in.
  const emailButton = useRef<HTMLButtonElement>(null),
    emailAsked = useRef(false);
  useEffect(() => {
    if (view.busy || !emailAsked.current) return;
    emailAsked.current = false;
    if (document.activeElement === document.body)
      emailButton.current?.focus({ preventScroll: true });
  }, [view.busy]);
  useEffect(() => {
    const protect = (event: BeforeUnloadEvent) => {
      if (
        label !== 'Synthetic participant invitation' ||
        reason ||
        view.pending ||
        view.result?.token
      ) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [label, reason, view.pending, view.result]);
  function revoke(id: string, kind: 'invitation' | 'registration') {
    setError('');
    if (changeTarget?.id !== id || changeTarget.kind !== kind) {
      setChangeTarget({ id, kind });
      setReason('');
      setChangeAck(false);
      setAccessError('Give a reason and confirm the programme access change.');
      return;
    }
    if (reason.trim().length < 10 || reason.trim().length > 500 || !changeAck) {
      setAccessError('Give a reason and confirm the programme access change.');
      return;
    }
    void view.send({
      action: 'revoke',
      commandId: crypto.randomUUID(),
      workspaceId: props.workspaceId,
      programmeId: props.programmeId,
      kind,
      targetId: id,
      reason: reason.trim(),
      acknowledged: true,
    });
    setChangeAck(false);
  }
  const accessFields = (
    <div className="operator-form">
      <h4>Change programme access</h4>
      {accessError && <p role="alert">{accessError}</p>}
      <label className="field">
        Reason for access change
        <textarea
          value={reason}
          minLength={10}
          maxLength={500}
          disabled={view.busy}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      <label className="check-field">
        <input
          type="checkbox"
          checked={changeAck}
          disabled={view.busy}
          onChange={(e) => setChangeAck(e.target.checked)}
        />
        I confirm this access change. Revoking an invitation stops new registrations; revoking a
        registration ends programme access. Separate commercial permissions remain governed by their
        own grants. Reissuing an invitation does not restore a revoked registration.
      </label>
      <button
        type="button"
        className="primary-link"
        disabled={view.busy || !!view.pending || !changeAck || reason.trim().length < 10}
        onClick={() => {
          if (changeTarget) revoke(changeTarget.id, changeTarget.kind);
        }}
      >
        Confirm Access Change
      </button>
      <button
        type="button"
        className="text-link"
        onClick={() => {
          setChangeTarget(null);
          setReason('');
          setChangeAck(false);
          setAccessError('');
        }}
      >
        Cancel Access Change
      </button>
    </div>
  );
  const intro = (
    <p>
      {realCustomerInput()
        ? 'A registration records interest and permission to share a display name. Eligibility, private missions, meetings and fees are not managed here.'
        : 'Use fictional information only. A registration records interest and permission to share a display name. Eligibility, private missions, meetings and fees are not managed here.'}{' '}
    </p>
  );
  const data = view.data;
  const hiddenView = !view.visible;
  const ready = view.status === 'ready' && data;
  const boardOn = props.boardEnabled === true;
  // What the board may say about invitations and registrations: only what this read settled on.
  const peopleRead: ReadState = hiddenView
    ? 'loading'
    : view.status === 'denied'
      ? 'failed'
      : view.status;
  const inviteForm = !view.pending && !props.archived && (
    <form
      className="operator-form"
      onSubmit={(event) => {
        event.preventDefault();
        setError('');
        if (
          (!realCustomerInput() && !label.trim().startsWith('Synthetic ')) ||
          label.trim().length < (realCustomerInput() ? 2 : 11) ||
          label.trim().length > 120 ||
          !issueAck
        ) {
          setError(
            realCustomerInput()
              ? 'Enter a display label and confirm permission to share it.'
              : 'Use a fictional label beginning with Synthetic and confirm sample use.',
          );
          return;
        }
        void view.send({
          action: 'invite',
          commandId: crypto.randomUUID(),
          workspaceId: props.workspaceId,
          programmeId: props.programmeId,
          label: label.trim(),
          ...(recipientEmail.trim() ? { recipientEmail: recipientEmail.trim() } : {}),
          acknowledged: true,
        });
        setIssueAck(false);
      }}
    >
      <h4 className={inRoom ? 'sr-only' : undefined}>
        {' '}
        {realCustomerInput() ? 'Create an invitation code' : 'Create a sample invitation'}{' '}
      </h4>
      <label className="field">
        Invitation label
        <input
          ref={labelInput}
          value={label}
          required
          minLength={realCustomerInput() ? 2 : 11}
          maxLength={120}
          disabled={view.busy}
          onChange={(e) => setLabel(e.target.value)}
        />
      </label>
      <label className="field">
        Participant email (optional)
        <input
          type="email"
          autoComplete="off"
          maxLength={254}
          value={recipientEmail}
          disabled={view.busy}
          onChange={(event) => setRecipientEmail(event.target.value)}
        />
      </label>
      <label className="check-field">
        <input
          type="checkbox"
          checked={issueAck}
          required
          disabled={view.busy}
          onChange={(e) => setIssueAck(e.target.checked)}
        />
        {realCustomerInput()
          ? 'I have permission to share this code with the participant and store their email if I enter it. Email is sent only when I choose Email Invitation.'
          : 'I have permission to share this sample code and store the participant email if I enter it. Email is sent only when I choose Email Invitation.'}{' '}
      </label>
      <button className="primary-link" disabled={view.busy}>
        {realCustomerInput() ? 'Create Invitation Code' : 'Create Sample Invitation Code'}{' '}
      </button>
    </form>
  );
  // Invite Participants leads when there is no one yet (CORRIDRA_UX_ROOM_V2): the form comes before the empty lists.
  // In the organising room the invitation card always comes first (owner, 7 Dec 2026); the earlier room keeps the earlier order.
  const leadInvite = inRoom && !!ready;
  const { part } = props;
  const card = (title: string, body: ReactNode, why?: string) =>
    inRoom ? (
      <section className="programme-card programme-people-card" aria-label={title}>
        <h4 className="programme-card-title">{title}</h4>
        {why ? <p className="room-group-purpose programme-card-why">{why}</p> : null}
        <div className="programme-people-body">{body}</div>
      </section>
    ) : (
      <>
        <h4>{title}</h4>
        {body}
      </>
    );
  // What the last email command said, kept on the code it was sent for.
  const emailNote = typeof view.result?.emailNote === 'string' ? view.result.emailNote : '';
  const codeResult = ready ? (
    <>
      {view.result?.action === 'invite' && view.result.issued === true && (
        <div>
          <div className="ux-copy-row">
            <label className="field">
              {realCustomerInput() ? 'Private invitation code' : 'Private sample invitation code'}{' '}
              <input
                ref={codeInput}
                readOnly
                autoComplete="off"
                value={String(view.result.token)}
              />
            </label>
            <CopyButton value={String(view.result.token)} target={codeInput} />
          </div>
          <p>This code is shown once. Copy it now.</p>
          <p>
            Send it to the participant yourself. It clears when this view is hidden or expires;
            after that, create a replacement code. If you entered an email, you can also choose
            Email Invitation. The recipient can use{' '}
            <Link prefetch={false} className="text-link" href="/account/delegations">
              Delegation registrations
            </Link>{' '}
            to inspect and accept it.
          </p>
          {view.result.canEmail === true && !props.archived && (
            <>
              <button
                ref={emailButton}
                type="button"
                className="text-link"
                disabled={view.busy}
                onClick={() => {
                  emailAsked.current = true;
                  void view.send({
                    action: 'emailInvitation',
                    commandId: crypto.randomUUID(),
                    workspaceId: props.workspaceId,
                    programmeId: props.programmeId,
                    invitationId: view.result!.id,
                    token: view.result!.token,
                    acknowledged: true,
                  });
                }}
              >
                Email Invitation
              </button>
              <p role="status" aria-live="polite" className={emailNote ? undefined : 'sr-only'}>
                {emailNote}
              </p>
            </>
          )}
        </div>
      )}
    </>
  ) : null;
  const manage = ready ? (
    <>
      {leadInvite &&
        (!part || part === 'invite') &&
        card(
          v18ProgrammeRoomWords.inviteCard,
          <>
            {intro}
            {inviteForm}
            {codeResult}
          </>,
          stageSectionWords.invitations.cards.invite,
        )}
      {(!part || part === 'invite') &&
        card(
          'Invitations',
          <>
            {!inRoom || data.invitations.length > 0 ? (
              <p>
                For your participants&apos; security, a code is shown only once, when you create it.
                If a code is lost or has expired, create a replacement code.
              </p>
            ) : null}
            {data.invitations.length === 0 ? (
              <p className="ux-empty">
                {' '}
                {realCustomerInput() ? 'No invitations yet.' : 'No sample invitations yet.'}{' '}
              </p>
            ) : (
              <ul>
                {data.invitations.map((i) => (
                  <li key={i.id}>
                    <strong>{i.label}</strong>
                    <p>
                      {i.status === 'ISSUED'
                        ? 'Invitation available'
                        : i.status === 'USED'
                          ? 'Invitation used'
                          : 'Invitation unavailable'}{' '}
                      · Expires {formatDateTime(i.expiresAt)}
                    </p>
                    {!view.pending && !props.archived && (
                      <button
                        type="button"
                        className="text-link"
                        disabled={view.busy}
                        onClick={() => {
                          setLabel(i.label);
                          setIssueAck(false);
                          labelInput.current?.focus();
                        }}
                      >
                        Create Replacement Code<span className="sr-only"> for {i.label}</span>
                      </button>
                    )}
                    {i.status === 'ISSUED' && (
                      <button
                        data-intent="destructive"
                        type="button"
                        className="text-link"
                        disabled={view.busy || !!view.pending}
                        onClick={() => revoke(i.id, 'invitation')}
                      >
                        Revoke Invitation
                      </button>
                    )}
                    {!view.pending &&
                      changeTarget?.id === i.id &&
                      changeTarget.kind === 'invitation' &&
                      accessFields}
                  </li>
                ))}
              </ul>
            )}
            {data.nextInvitationAfter && (
              <button
                type="button"
                className="text-link"
                disabled={view.busy}
                onClick={() => void view.load('invitations', data.nextInvitationAfter!)}
              >
                Load More Invitations
              </button>
            )}
          </>,
          stageSectionWords.invitations.cards.list,
        )}
      {(!part || part === 'registered') &&
        card(
          inRoom ? stageSectionWords.registered.title : 'Consented registrations',
          <>
            {data.registrations.length === 0 ? (
              <p className="ux-empty">No consented registrations yet.</p>
            ) : (
              <ul>
                {data.registrations.map((r) => (
                  <li key={r.id}>
                    <strong>{r.displayLabel}</strong>
                    <p>
                      {r.status === 'REGISTERED'
                        ? 'Registered · Self-declared'
                        : r.status === 'WITHDRAWN'
                          ? 'Participant withdrew'
                          : 'Programme access revoked'}
                    </p>
                    {r.status === 'REGISTERED' &&
                      typeof r.labelVersion === 'number' &&
                      r.displayLabel && (
                        <ParticipantLabelEditor
                          key={r.id}
                          registrationId={r.id}
                          label={r.displayLabel}
                          version={r.labelVersion}
                          headers={{
                            'x-corridra-customer-subject': props.subject,
                            'x-corridra-customer-issuer': props.issuer,
                          }}
                          mine={false}
                          onChanged={() => void view.load()}
                          onNote={setLabelNote}
                          onDenied={view.deny}
                        />
                      )}
                    {props.missionSharesEnabled && r.status === 'REGISTERED' && (
                      <ProgrammeObjectives
                        subject={props.subject}
                        issuer={props.issuer}
                        registrationId={r.id}
                        view="manage"
                      />
                    )}
                    {r.status === 'REGISTERED' && (
                      <button
                        data-intent="destructive"
                        type="button"
                        className="text-link"
                        disabled={view.busy || !!view.pending}
                        onClick={() => revoke(r.id, 'registration')}
                      >
                        Revoke Programme Access
                      </button>
                    )}
                    {!view.pending &&
                      changeTarget?.id === r.id &&
                      changeTarget.kind === 'registration' &&
                      accessFields}
                  </li>
                ))}
              </ul>
            )}
            {data.nextRegistrationAfter && (
              <button
                type="button"
                className="text-link"
                disabled={view.busy}
                onClick={() => void view.load('registrations', data.nextRegistrationAfter!)}
              >
                Load More Registrations
              </button>
            )}
          </>,
          stageSectionWords.registered.why,
        )}
      {props.archived && part !== 'registered' && <p role="status">{archivedProgrammeMessage}</p>}
      {!leadInvite && inviteForm}
    </>
  ) : null;
  const hidden = hiddenView;
  // The board is not part of the private participant details: its applications come from their own read, so it
  // stays mounted (and keeps a typed decline reason) while the participant details are hidden.
  if (hidden && !boardOn)
    return (
      <p role="status">Participant details are hidden. Access will be checked when you return.</p>
    );
  return (
    <section
      className="delivery-view ux-saved-commercial-report"
      aria-label={
        part
          ? undefined
          : realCustomerInput()
            ? 'Programme participants'
            : 'Sample programme participants'
      }
    >
      {part ? null : <h3> {realCustomerInput() ? 'Participants' : 'Sample participants'} </h3>}
      {!boardOn && !inRoom && intro}
      {hidden && (
        <p role="status">Participant details are hidden. Access will be checked when you return.</p>
      )}
      {!hidden && view.status === 'loading' && (
        <p role="status">Checking programme participant access…</p>
      )}
      {view.status === 'denied' && (
        <p role="alert">
          Only current programme workspace owners and administrators can manage these invitations
          and registrations.
        </p>
      )}
      {view.status === 'unavailable' && (
        <p role="status">
          {' '}
          {realCustomerInput()
            ? 'Delegation participation is unavailable.'
            : 'Sample delegation participation is unavailable.'}{' '}
        </p>
      )}
      {view.status === 'failed' && (
        <p role="alert">
          {inRoom
            ? 'Participant details could not be confirmed. Try Again.'
            : 'Participant details could not be confirmed. Reload to check access.'}
        </p>
      )}
      {boardOn && (!part || part === 'board') && (
        <ProgrammePeopleBoard
          subject={props.subject}
          issuer={props.issuer}
          workspaceId={props.workspaceId}
          programmeId={props.programmeId}
          applicationsOn={props.applicationsOn === true}
          pageChanges={props.pageChanges}
          people={peopleRead}
          refreshing={view.refreshing}
          invitations={data?.invitations ?? []}
          registrations={data?.registrations ?? []}
          moreInvitations={data?.nextInvitationAfter ?? null}
          moreRegistrations={data?.nextRegistrationAfter ?? null}
          busy={view.busy}
          onMore={(which, cursor) => void view.load(which, cursor)}
        />
      )}
      {part === 'board'
        ? null
        : boardOn
          ? ready &&
            (inRoom ? (
              manage
            ) : (
              <details
                className="people-board-manage"
                open={manageOpen || leadInvite}
                onToggle={(event) => setManageOpen(event.currentTarget.open)}
              >
                <summary>
                  {leadInvite
                    ? 'Invite Participants'
                    : realCustomerInput()
                      ? 'Invite, Edit Labels or Remove Access'
                      : 'Create Sample Invitations, Edit Labels or Remove Access'}
                </summary>
                {intro}
                {manage}
              </details>
            ))
          : manage}
      {leadInvite ? null : codeResult}
      {view.pending && view.status === 'ready' && (
        <button
          type="button"
          className="primary-link"
          disabled={view.busy}
          onClick={() => void view.send(view.pending!)}
        >
          Retry Same Participant Request
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {view.notice && !(inRoom && view.status === 'failed') && <p role="status">{view.notice}</p>}
      {labelNote && <p role="status">{labelNote}</p>}
      {view.status !== 'loading' && !inRoom && (
        <button
          type="button"
          className="text-link"
          disabled={view.busy}
          onClick={() => void view.load()}
        >
          Reload Programme Participants
        </button>
      )}
      {view.status === 'failed' && inRoom && (
        <button type="button" className="text-link" onClick={() => void view.load()}>
          Try Again
        </button>
      )}
    </section>
  );
}
