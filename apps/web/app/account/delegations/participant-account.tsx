'use client';
import { ParticipantProjectionSharing } from './programme-projections';
import { realCustomerInput } from '@corridra/domain/customer-input-mode';
import { registrationsBack, registrationsHelper } from '../frame-copy';
import { ProgrammeContext } from './programme-context';
import { ProgrammeObjectives } from './programme-objectives';
import { DelegatePath } from './delegate-path';
import { ParticipantResults } from './participant-results';
import { ParticipantPlace } from './participant-place';
import { MyReminders } from './my-reminders';
import { Fold } from '../fold';
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { CorridraIcon } from '../../../components/corridra-icon';
import { FieldError } from '../../../components/field-error';
import { formatDate, formatDateTime } from '../../../lib/ux/format';
import { MenuButton, OverflowMenu } from '../../../components/ux/overflow-menu';
import './participant-account.css';
import { useParticipantView, type ParticipantScope } from './participant-client';
import { ParticipantLabelEditor, dropLabelDrafts } from './participant-label';
import type { OwnFeeStatus, OwnPlace } from '@corridra/auth/customer-programme-terms';
import { homeLines, placeWords, wayIn } from './participant-home-model';
import { StatusPill } from '../move/status-pill';
import { LinkCard, StartRequestCard, WayInLine } from './join-cards-v18';

/** Customer account v18 (canvas artboard 14): what the page hands in for the two cards and the apply card. */
export type JoinV18 = {
  /** The apply card (the person's applications), when programme pages are on. */
  apply?: ReactNode;
  /** Where New Request goes for this person: the same address as the sidebar and the header. */
  startRequestHref: string;
};

// The capsule's tone for a place: confirmed is good, a place still to confirm or refused needs the person's care.
const placeTone = {
  PLACED: 'positive',
  NOT_APPLIED: 'caution',
  NOT_ELIGIBLE: 'caution',
  WAITLISTED: 'info',
  CANCELLED: 'unknown',
} as const;
export function ParticipantAccount(
  props: ParticipantScope & {
    missionSharesEnabled?: boolean;
    contextEnabled?: boolean;
    coordinationEnabled?: boolean;
    termsEnabled?: boolean;
    projectionsEnabled?: boolean;
    /** Programme pages and shared objectives are both on: the delegate's objective path is shown. */
    objectivePathEnabled?: boolean;
    draftsEnabled?: boolean;
    /** The page frame shows the back link and the helper line; this section leaves them out. */
    framed?: boolean;
    /** ADR-084 S4 (CORRIDRA_DELEGATION_FIRST_RUN): each registration says where you are, what is open and what is next. */
    homeEnabled?: boolean;
    /** Customer account v18: Join or continue as two cards, the apply card and the Continue list. */
    v18?: JoinV18;
  },
) {
  return <ScopedAccount key={props.issuer + ':' + props.subject} {...props} />;
}
function ScopedAccount(
  props: ParticipantScope & {
    missionSharesEnabled?: boolean;
    contextEnabled?: boolean;
    coordinationEnabled?: boolean;
    termsEnabled?: boolean;
    projectionsEnabled?: boolean;
    /** Programme pages and shared objectives are both on: the delegate's objective path is shown. */
    objectivePathEnabled?: boolean;
    draftsEnabled?: boolean;
    framed?: boolean;
    homeEnabled?: boolean;
    v18?: JoinV18;
  },
) {
  const [token, setToken] = useState(''),
    [label, setLabel] = useState(''),
    [consent, setConsent] = useState(false),
    [reason, setReason] = useState(''),
    [withdrawAck, setWithdrawAck] = useState(false),
    [error, setError] = useState(''),
    // What is wrong with the invitation code as typed, said at its field.
    [codeError, setCodeError] = useState('');
  const codeErrorId = useId();
  const codeTitleId = useId();
  const [withdrawTarget, setWithdrawTarget] = useState<string | null>(null);
  // The place and recorded fee status each registration's own section already read, kept only to word the home line.
  const [reads, setReads] = useState<
    Record<string, { place: OwnPlace; fees: OwnFeeStatus | null } | undefined>
  >({});
  const handRead = useCallback(
    (id: string, place: OwnPlace | null, fees: OwnFeeStatus | null) =>
      setReads((all) => ({ ...all, [id]: place ? { place, fees } : undefined })),
    [],
  );
  // The delegate asked to share their objective from the path: the objective tools open with these words ready.
  const [shareStart, setShareStart] = useState<{ registrationId: string; summary: string } | null>(
    null,
  );
  const [withdrawError, setWithdrawError] = useState('');
  // With the page frame the withdrawal starts from a menu that closes on its choice; focus goes to the first field.
  const reasonField = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (props.framed && withdrawTarget) reasonField.current?.focus();
  }, [props.framed, withdrawTarget]);
  const clear = useCallback(() => {
    // Whatever refused access, the typed label corrections go with the rest of the private details.
    dropLabelDrafts();
    setReads({});
    setToken('');
    setWithdrawTarget(null);
    setWithdrawError('');
    setLabel('');
    setConsent(false);
    setReason('');
    setWithdrawAck(false);
    setError('');
    setCodeError('');
  }, []);
  const saved = useCallback((command: { action: string }) => {
    if (command.action === 'accept') {
      setToken('');
      setLabel('');
      setConsent(false);
    } else {
      setWithdrawTarget(null);
      setReason('');
      setWithdrawAck(false);
      setWithdrawError('');
    }
  }, []);
  const view = useParticipantView(props, clear, saved);
  const [labelNote, setLabelNote] = useState('');
  const preview =
    view.result?.action === 'preview' && view.result.requestToken === token ? view.result : null;
  // The refusal belongs to the code that was checked: once the code changes it no longer applies.
  const codeMessage =
    codeError ||
    (view.result?.action === 'previewRefused' && view.result.requestToken === token
      ? 'That code is not valid or has expired. Check it and try again.'
      : '');
  useEffect(() => {
    const protect = (e: BeforeUnloadEvent) => {
      if (token || label || reason || view.pending) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [token, label, reason, view.pending]);
  function withdraw(id: string) {
    setError('');
    if (withdrawTarget !== id) {
      setWithdrawTarget(id);
      setReason('');
      setWithdrawAck(false);
      setWithdrawError('Give a reason and confirm withdrawal before ending programme access.');
      return;
    }
    if (reason.trim().length < 10 || reason.trim().length > 500 || !withdrawAck) {
      setWithdrawError('Give a reason and confirm withdrawal before ending programme access.');
      return;
    }
    void view.send({
      action: 'withdraw',
      commandId: crypto.randomUUID(),
      registrationId: id,
      reason: reason.trim(),
      acknowledged: true,
    });
    setWithdrawAck(false);
  }
  const withdrawalFields = (
    <div className="operator-form">
      <h4>Withdraw programme access</h4>
      {withdrawError && <p role="alert">{withdrawError}</p>}
      <label className="field">
        Reason for withdrawal
        <textarea
          ref={reasonField}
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
          checked={withdrawAck}
          disabled={view.busy}
          onChange={(e) => setWithdrawAck(e.target.checked)}
        />
        {realCustomerInput()
          ? 'I confirm withdrawal. My registration history is retained, and this action does not change separate commercial permissions. Rejoining this programme after withdrawal is not available.'
          : 'I confirm withdrawal. My registration history is retained, and this action does not change separate commercial permissions. Rejoining this sample programme after withdrawal is not available.'}{' '}
      </label>
      <button
        type="button"
        className="primary-link"
        disabled={view.busy || !!view.pending || !withdrawAck || reason.trim().length < 10}
        onClick={() => {
          if (withdrawTarget) withdraw(withdrawTarget);
        }}
      >
        Confirm Withdrawal
      </button>
      <button
        type="button"
        className="text-link"
        onClick={() => {
          setWithdrawTarget(null);
          setReason('');
          setWithdrawAck(false);
          setWithdrawError('');
        }}
      >
        Cancel Withdrawal
      </button>
    </div>
  );
  const v18 = props.v18;
  // The apply card does its own read, so it is drawn whatever state the registrations are in (it was always on this page).
  if (!view.visible)
    return (
      <>
        <p role="status">
          Your programme details are hidden. Access will be checked when you return.
        </p>
        {v18?.apply ? <div className="join18-lower">{v18.apply}</div> : null}
      </>
    );
  const previewWords = v18
    ? realCustomerInput()
      ? 'Find the Programme'
      : 'Find the Sample Programme'
    : realCustomerInput()
      ? 'Preview Invitation'
      : 'Preview Sample Invitation';
  const statusLines = (
    <>
      {view.status === 'loading' && <p role="status">Checking your programme access…</p>}
      {view.status === 'denied' && (
        <p role="alert">
          Your account or programme access could not be confirmed. Previous details were cleared.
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
        <p role="alert">Your programme details could not be checked. Reload to try again.</p>
      )}
    </>
  );
  const previewForm = (
    <form
      className="operator-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setError('');
        setCodeError('');
        setConsent(false);
        if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
          setCodeError('Enter the full code from your invitation.');
          return;
        }
        void view.send({ action: 'preview', token });
      }}
    >
      {!v18 && (
        <h2> {realCustomerInput() ? 'Check an invitation' : 'Inspect a sample invitation'} </h2>
      )}
      <label className="field">
        {realCustomerInput() ? 'Private invitation code' : 'Private sample invitation code'}{' '}
        <input
          type="password"
          autoComplete="off"
          placeholder={v18 ? 'Paste the code' : undefined}
          value={token}
          required
          minLength={43}
          maxLength={43}
          disabled={view.busy}
          aria-invalid={codeMessage ? true : undefined}
          aria-describedby={codeMessage ? codeErrorId : undefined}
          onChange={(e) => {
            setToken(e.target.value);
            setConsent(false);
            setCodeError('');
          }}
        />
      </label>
      {codeMessage && <FieldError id={codeErrorId}>{codeMessage}</FieldError>}
      <button
        className={props.framed && preview ? 'text-link' : 'primary-link'}
        disabled={view.busy}
      >
        {previewWords}{' '}
      </button>
    </form>
  );
  const registerForm = preview && (
    <form
      className="operator-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setError('');
        if (
          (!realCustomerInput() && !label.trim().startsWith('Synthetic ')) ||
          label.trim().length < (realCustomerInput() ? 2 : 11) ||
          label.trim().length > 120 ||
          !consent
        ) {
          setError(
            realCustomerInput()
              ? 'Enter your display name and consent to sharing it.'
              : 'Use a fictional display name beginning with Synthetic and consent to sharing it.',
          );
          return;
        }
        await view.send({
          action: 'accept',
          commandId: crypto.randomUUID(),
          programmeId: preview.programmeId,
          token,
          displayLabel: label.trim(),
          consented: true,
        });
      }}
    >
      <h3>{String(preview.name)}</h3>
      <p>{String(preview.reportingPurpose)}</p>
      <p>
        Invitation expires {formatDateTime(String(preview.expiresAt))}. Registration records
        interest; eligibility, meetings and fees are not confirmed.
      </p>
      <label className="field">
        {realCustomerInput() ? 'Display name' : 'Fictional display name'}{' '}
        <input
          value={label}
          required
          minLength={realCustomerInput() ? 2 : 11}
          maxLength={120}
          disabled={view.busy}
          onChange={(e) => setLabel(e.target.value)}
        />
      </label>
      <label className="check-field">
        <input
          type="checkbox"
          checked={consent}
          required
          disabled={view.busy}
          onChange={(e) => setConsent(e.target.checked)}
        />
        {realCustomerInput()
          ? 'I consent to sharing this display name with this programme’s organisers.'
          : 'I consent to sharing this fictional display name with this programme&apos;s organisers.'}{' '}
      </label>
      <button className="primary-link" disabled={view.busy}>
        {realCustomerInput() ? 'Register for Programme' : 'Register for Sample Programme'}{' '}
      </button>
    </form>
  );
  const listBody = view.status === 'ready' && view.data && (
    <>
      <h2>
        {' '}
        {v18
          ? 'Continue'
          : realCustomerInput()
            ? 'Your registrations'
            : 'Your sample registrations'}{' '}
      </h2>
      {view.data.registrations.length === 0 ? (
        <p className="ux-empty">
          {' '}
          {realCustomerInput() ? 'No registrations yet.' : 'No sample registrations yet.'}{' '}
        </p>
      ) : (
        <ul className={props.framed ? 'ux-reg-list' : undefined}>
          {view.data.registrations.map((r) => {
            const read = props.homeEnabled ? reads[r.id] : undefined;
            // The way in and the status capsule of Join or continue read the same place and fee reads.
            const placeRead = props.homeEnabled || v18 ? reads[r.id] : undefined;
            const way = v18 ? wayIn(placeRead?.place ?? null, placeRead?.fees ?? null) : null;
            const due =
              placeRead?.place.enrolment.status === 'PLACED'
                ? placeRead.place.tasks[0]?.dueOn
                : null;
            const home = read
              ? homeLines({ registrationId: r.id, place: read.place, fees: read.fees })
              : null;
            return (
              <li key={r.id} id={'registration-' + r.id}>
                {r.status === 'REGISTERED' ? (
                  <>
                    <h3>{r.name}</h3>
                    {v18 && placeRead && (
                      <p className="join18-meta">
                        {/* The step line below says where the person is; "No place yet" never sits beside it. */}
                        {way && placeRead.place.enrolment.status === 'NOT_APPLIED' ? null : (
                          <StatusPill
                            words={placeWords(placeRead.place)}
                            tone={placeTone[placeRead.place.enrolment.status]}
                          />
                        )}
                        {due && (
                          <span className="join18-due" lang="en">
                            Task due {formatDate(due)}
                          </span>
                        )}
                      </p>
                    )}
                    {v18 && way && <WayInLine way={way} />}
                    {!home?.where && <p>{r.reportingPurpose}</p>}
                    <p>
                      {r.displayLabel} ·{' '}
                      {r.labelChangedBy === 'organiser'
                        ? 'Label changed by the organiser'
                        : 'Registered, self-declared'}
                    </p>
                    {home?.where && (
                      <p className="ux-home-line">
                        <strong>{home.where}.</strong> {home.open}
                      </p>
                    )}
                    {typeof r.labelVersion === 'number' && r.displayLabel && (
                      <ParticipantLabelEditor
                        key={r.id}
                        registrationId={r.id}
                        label={r.displayLabel}
                        version={r.labelVersion}
                        headers={{
                          'x-corridra-customer-subject': props.subject,
                          'x-corridra-customer-issuer': props.issuer,
                        }}
                        mine={true}
                        onChanged={() => void view.load()}
                        onNote={setLabelNote}
                        onDenied={view.deny}
                      />
                    )}
                    <Fold
                      anchor={'registration-' + r.id}
                      open={shareStart?.registrationId === r.id}
                      summary={
                        home?.next
                          ? 'Next: ' + home.next.text
                          : 'Programme details, objectives and results'
                      }
                    >
                      {home?.next && <p>Programme details, objectives and results</p>}
                      {home?.where && <p>{r.reportingPurpose}</p>}
                      {props.objectivePathEnabled && props.missionSharesEnabled && (
                        <DelegatePath
                          subject={props.subject}
                          issuer={props.issuer}
                          registrationId={r.id}
                          programmeName={r.name ?? ''}
                          displayLabel={r.displayLabel ?? ''}
                          draftsEnabled={!!props.draftsEnabled}
                          onShare={(summary) => setShareStart({ registrationId: r.id, summary })}
                        />
                      )}
                      {props.contextEnabled && (
                        <ProgrammeContext
                          subject={props.subject}
                          issuer={props.issuer}
                          programmeId={r.programmeId!}
                          registrationId={r.id}
                        />
                      )}
                      {props.missionSharesEnabled && (
                        <ProgrammeObjectives
                          subject={props.subject}
                          issuer={props.issuer}
                          registrationId={r.id}
                          view="own"
                          start={shareStart?.registrationId === r.id ? shareStart : undefined}
                        />
                      )}
                      {props.termsEnabled && (
                        <ParticipantPlace
                          subject={props.subject}
                          issuer={props.issuer}
                          registrationId={r.id}
                          onRead={props.homeEnabled || v18 ? handRead : undefined}
                        />
                      )}
                      {props.projectionsEnabled && (
                        <ParticipantProjectionSharing
                          subject={props.subject}
                          issuer={props.issuer}
                          registrationId={r.id}
                        />
                      )}
                      {props.coordinationEnabled && (
                        <ParticipantResults
                          subject={props.subject}
                          issuer={props.issuer}
                          registrationId={r.id}
                        />
                      )}
                    </Fold>
                    {props.framed ? (
                      // A rare action: one tap deeper in the row menu. The confirm step is the withdrawal form below it.
                      <OverflowMenu
                        label={'More actions for ' + (r.name ?? 'this programme')}
                        trigger={<CorridraIcon name="more" />}
                        className="ux-reg-more"
                        align="start"
                      >
                        <MenuButton
                          data-menu-close=""
                          disabled={view.busy || !!view.pending}
                          onClick={() => withdraw(r.id)}
                        >
                          Withdraw From Programme
                        </MenuButton>
                      </OverflowMenu>
                    ) : (
                      <button
                        type="button"
                        className="text-link"
                        disabled={view.busy || !!view.pending}
                        onClick={() => withdraw(r.id)}
                      >
                        Withdraw From Programme
                      </button>
                    )}
                    {!view.pending && withdrawTarget === r.id && withdrawalFields}
                  </>
                ) : (
                  <p>
                    {r.status === 'WITHDRAWN'
                      ? realCustomerInput()
                        ? 'You withdrew from this programme.'
                        : 'You withdrew from this sample programme.'
                      : realCustomerInput()
                        ? 'Access to this programme was revoked.'
                        : 'Access to this sample programme was revoked.'}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {view.data.nextRegistrationAfter && (
        <button
          type="button"
          className="text-link"
          disabled={view.busy}
          onClick={() => void view.load('registrations', view.data!.nextRegistrationAfter!)}
        >
          Load More of My Registrations
        </button>
      )}
    </>
  );
  return (
    <section
      className={
        props.framed
          ? 'delivery-view ux-saved-commercial-report ux-reg'
          : 'delivery-view ux-saved-commercial-report'
      }
      aria-label={
        realCustomerInput() ? 'My delegation participation' : 'My sample delegation participation'
      }
    >
      {/* Only a section drawn on its own (fixtures) has this link. On the page, `framed` is always set and the
          menu is the way back (UI/UX.v4.1: no back links). */}
      {!props.framed && (
        <>
          <a className="text-link ux-back" href={registrationsBack.href}>
            {registrationsBack.label}
          </a>
          <p>{registrationsHelper()} </p>
        </>
      )}
      {props.termsEnabled && <MyReminders subject={props.subject} issuer={props.issuer} />}
      {v18 ? (
        <div className="join18-cards">
          <section className="join18-card" aria-labelledby={codeTitleId}>
            <h2 id={codeTitleId} className="join18-h2" lang="en">
              I have an invitation code
            </h2>
            {statusLines}
            {view.status === 'ready' && view.data && !view.pending && (
              <>
                {previewForm}
                {registerForm}
              </>
            )}
          </section>
          <LinkCard />
        </div>
      ) : (
        statusLines
      )}
      {v18 && (v18.apply || (view.status === 'ready' && view.data)) ? (
        <div className="join18-lower">
          {v18.apply}
          {view.status === 'ready' && view.data ? (
            <section className="join18-continue" aria-label="Continue">
              {listBody}
            </section>
          ) : null}
        </div>
      ) : null}
      {view.status === 'ready' &&
        view.data &&
        (v18 ? (
          view.data.registrations.some((r) => r.status === 'REGISTERED') && (
            <StartRequestCard href={v18.startRequestHref} />
          )
        ) : (
          <>
            {listBody}
            {!view.pending && (
              <Fold
                summary={
                  realCustomerInput() ? 'Check an invitation' : 'Inspect a sample invitation'
                }
                open={!!preview || !!codeMessage}
              >
                {previewForm}
                {registerForm}
              </Fold>
            )}
          </>
        ))}
      {view.pending && view.status === 'ready' && (
        <button
          type="button"
          className="primary-link"
          disabled={view.busy}
          onClick={() => void view.send(view.pending!)}
        >
          Retry Same Programme Request
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {view.notice && <p role="status">{view.notice}</p>}
      {labelNote && <p role="status">{labelNote}</p>}
      {view.status !== 'loading' && (
        <button
          type="button"
          className="text-link"
          disabled={view.busy}
          onClick={() => void view.load()}
        >
          {realCustomerInput() ? 'Reload My Registrations' : 'Reload My Sample Registrations'}{' '}
        </button>
      )}
    </section>
  );
}
