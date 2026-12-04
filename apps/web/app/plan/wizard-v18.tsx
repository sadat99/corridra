'use client';
// The six-step New Request dialog of customer account v18 (canvas wizard, owner 3 Dec 2026): Goal, Where, Type,
// Outcomes, Details, Review. One dialog for every entry (the sidebar capsule, the phone New, the Home and My Work
// buttons), shown on the request page of the business Acting for names. Name, email and business come from the account
// and Acting for, so there is no contact step. Closing keeps a draft in My Work (the existing mission draft); Send
// uses the existing request command and lands in the new request's room. With CORRIDRA_UX_ACCOUNT_V18 at "false" the
// page draws the five-step form instead and this file is not used.
import './wizard-v18.css';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { CorridraIcon } from '../../components/corridra-icon';
import { rememberSentRequest } from '../../lib/private-request-storage';
import { wizardWords, type WizardGoalKey } from '../../lib/ux/account-v18-wizard-words';
import {
  changeGoal,
  emptyAnswers,
  firstOpenStep,
  fromDraftDetails,
  stepAnswered,
  toDraftDetails,
  toggleOutcome,
  wizardSteps,
  type WizardAnswers,
} from '../../lib/ux/wizard-v18-model';
import {
  loadLatestDraft,
  saveDraft,
  sendRequest,
  SaveMemory,
  type SavedDraft,
  type WizardScope,
} from './wizard-v18-api';
import {
  DetailsStep,
  GoalStep,
  OutcomesStep,
  ReviewStep,
  TypeStep,
  WhereStep,
  WizardSummary,
} from './wizard-v18-parts';

export type WizardProps = {
  scope: WizardScope;
  person: { name: string; email: string };
  business: string;
  /** The saved-draft commands are open. Without them nothing claims a draft was kept. */
  draftsEnabled: boolean;
  /** Open the newest saved draft of this business (the My Work Continue link). */
  resume: boolean;
  /** A goal the address named: the dialog starts at step 2 with it chosen. */
  presetGoal: WizardGoalKey | null;
};

export function NewRequestWizard(props: WizardProps) {
  return <Wizard key={JSON.stringify(props.scope)} {...props} />;
}

const neverChanges = () => () => {};
const reasonKeys = ['goal', 'where', 'type', 'outcomes', 'details', 'consent'] as const;
const zone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

function Wizard({
  scope: scopeProp,
  person,
  business,
  draftsEnabled,
  resume,
  presetGoal,
}: WizardProps) {
  // The scope never changes for one dialog (the key above is the scope), so it is read once.
  const [scope] = useState(scopeProp);
  const router = useRouter();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const titleId = `${uid}-title`;
  const reasonId = `${uid}-reason`;
  const [answers, setAnswers] = useState<WizardAnswers>({ ...emptyAnswers, goal: presetGoal });
  const [step, setStep] = useState(presetGoal ? 1 : 0);
  const [open, setOpen] = useState(true);
  const [loading, setLoading] = useState(resume);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [goalNote, setGoalNote] = useState('');
  const [closed, setClosed] = useState<'saved' | 'unsaved' | null>(null);
  // False on the server and in the first render, true once the page is live in the browser.
  const live = useSyncExternalStore(
    neverChanges,
    () => true,
    () => false,
  );
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement | null>(null);
  const closedCard = useRef<HTMLElement>(null);
  const draft = useRef<SavedDraft | null>(null);
  const savedSignature = useRef('');
  const memory = useRef(new SaveMemory());
  const sendId = useRef('');
  const flight = useRef(false);

  const who = () => ({ name: person.name, email: person.email, business, timezone: zone() });

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) node.showModal();
    if (!open && node.open) node.close();
  }, [open]);
  useEffect(() => {
    if (open && !loading) heading.current?.focus();
  }, [step, open, loading]);
  useEffect(() => {
    if (!open) closedCard.current?.focus();
  }, [open]);
  useEffect(() => {
    if (!resume) return;
    let active = true;
    loadLatestDraft(scope).then(
      (found) => {
        if (!active) return;
        if (found === 'denied') setError(wizardWords.errors.denied);
        else if (found) {
          const restored = fromDraftDetails(found.details);
          draft.current = found.draft;
          setAnswers(restored);
          setStep(firstOpenStep(restored));
        }
        setLoading(false);
      },
      () => {
        if (!active) return;
        setError(wizardWords.draftLoadFailed);
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, [resume, scope]);

  /** Any change to an answer takes the tick back: what was agreed to is what is on screen when Send is pressed. */
  const update = (patch: Partial<WizardAnswers>) => {
    setAnswers((current) => ({ ...current, ...patch, consent: false }));
    setError('');
  };
  const onGoal = (goal: WizardGoalKey) => {
    const next = changeGoal(answers, goal);
    setAnswers({ ...next.answers, consent: false });
    setGoalNote(next.cleared ? wizardWords.goalChanged : '');
    setError('');
  };

  const answered = stepAnswered(answers, step);
  const reason = answered ? '' : wizardWords.reasons[reasonKeys[step]!];
  const last = step === wizardSteps - 1;

  function focusFirstEmpty() {
    body.current?.querySelector<HTMLElement>('[data-wizard-field]')?.focus();
  }

  async function persist(): Promise<'saved' | 'denied' | 'conflict' | 'failed'> {
    const details = toDraftDetails(answers, who());
    const signature = JSON.stringify(details);
    if (draft.current && signature === savedSignature.current) return 'saved';
    const out = await saveDraft(scope, draft.current, details, memory.current);
    if (out.kind === 'saved') {
      draft.current = out.draft;
      savedSignature.current = signature;
      return 'saved';
    }
    if (out.kind === 'conflict' && draft.current && out.current)
      draft.current = { id: draft.current.id, version: out.current };
    return out.kind;
  }

  function finishClose(note: 'saved' | 'unsaved' | null) {
    setClosed(note);
    setOpen(false);
  }

  async function requestClose() {
    if (busy || flight.current) return;
    if (!answers.goal || loading) return finishClose(null);
    if (!draftsEnabled) return finishClose('unsaved');
    flight.current = true;
    setBusy(true);
    setError('');
    const result = await persist();
    flight.current = false;
    setBusy(false);
    if (result === 'saved') finishClose('saved');
    else
      setError(
        result === 'denied'
          ? wizardWords.errors.denied
          : result === 'conflict'
            ? wizardWords.draftConflict
            : wizardWords.draftSaveFailed,
      );
  }

  function next() {
    if (busy) return;
    if (!answered) return focusFirstEmpty();
    setError('');
    setGoalNote('');
    setStep((current) => Math.min(wizardSteps - 1, current + 1));
  }
  function back() {
    if (busy) return;
    setError('');
    setStep((current) => Math.max(0, current - 1));
  }

  async function send() {
    if (flight.current || busy) return;
    if (!answers.consent) return focusFirstEmpty();
    const firstOpen = firstOpenStep(answers);
    if (firstOpen < wizardSteps - 1) {
      setStep(firstOpen);
      return;
    }
    flight.current = true;
    setBusy(true);
    setError('');
    try {
      if (draftsEnabled) {
        const saved = await persist();
        if (saved !== 'saved') {
          setError(
            saved === 'denied'
              ? wizardWords.errors.denied
              : saved === 'conflict'
                ? wizardWords.draftConflict
                : wizardWords.errors.send,
          );
          return;
        }
      }
      sendId.current ||= crypto.randomUUID();
      const outcome = await sendRequest(
        scope,
        toDraftDetails(answers, who()),
        draftsEnabled ? draft.current : null,
        sendId.current,
      );
      if (outcome.kind === 'sent') {
        try {
          rememberSentRequest(sessionStorage, outcome.requestId);
        } catch {
          /* The room opens without it when this tab cannot keep it. */
        }
        router.replace(`/account/rooms/${encodeURIComponent(outcome.requestId)}?sent=1`);
        return;
      }
      setError(
        outcome.kind === 'denied'
          ? wizardWords.errors.denied
          : outcome.kind === 'conflict'
            ? wizardWords.errors.conflict
            : outcome.kind === 'archived'
              ? outcome.message
              : outcome.kind === 'not-closed'
                ? wizardWords.errors.notClosed
                : wizardWords.errors.send,
      );
    } finally {
      flight.current = false;
      setBusy(false);
    }
  }

  const headingRef = (node: HTMLHeadingElement | null) => {
    heading.current = node;
  };
  const common = { titleId, headingRef };

  return (
    <>
      <dialog
        ref={dialog}
        className="wiz18"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-account="v18"
        onCancel={(event) => {
          event.preventDefault();
          void requestClose();
        }}
        onClick={(event) => {
          // A press on the dimmed area (the dialog element itself, outside the panel) closes it like Close does.
          if (event.target === event.currentTarget) void requestClose();
        }}
      >
        <div className="wiz18-panel" aria-busy={busy || loading}>
          <WizardSummary
            answers={answers}
            business={business}
            live={live}
            className="wiz18-summary wiz18-summary-side"
          />
          <div className="wiz18-main">
            <div className="wiz18-head">
              <span className="wiz18-step" lang="en">
                {wizardWords.stepOf(step + 1)}
              </span>
              <button
                type="button"
                className="wiz18-close"
                onClick={() => void requestClose()}
                aria-disabled={busy}
                lang="en"
              >
                <CorridraIcon name="close" />
                <span>{wizardWords.close}</span>
              </button>
            </div>
            <div className="wiz18-bar" aria-hidden="true">
              {Array.from({ length: wizardSteps }, (_, index) => (
                <i key={index} data-filled={index <= step ? '' : undefined} />
              ))}
            </div>
            <div className="wiz18-body" ref={body}>
              {loading ? (
                <p role="status" className="wiz18-note" lang="en">
                  {wizardWords.loadingDraft}
                </p>
              ) : (
                <>
                  {step === 0 && (
                    <GoalStep {...common} answers={answers} onGoal={onGoal} status={goalNote} />
                  )}
                  {step === 1 && (
                    <WhereStep
                      {...common}
                      answers={answers}
                      onCountry={(country) => update({ country })}
                    />
                  )}
                  {step === 2 && (
                    <TypeStep {...common} answers={answers} onType={(type) => update({ type })} />
                  )}
                  {step === 3 && (
                    <OutcomesStep
                      {...common}
                      answers={answers}
                      onOutcome={(key) => {
                        setAnswers(toggleOutcome({ ...answers, consent: false }, key));
                        setError('');
                      }}
                    />
                  )}
                  {step === 4 && (
                    <DetailsStep
                      {...common}
                      answers={answers}
                      onDetails={(details) => update({ details })}
                      describedBy={reasonId}
                    />
                  )}
                  {step === 5 && (
                    <ReviewStep
                      {...common}
                      answers={answers}
                      business={business}
                      person={person}
                      onConsent={() => {
                        setAnswers({ ...answers, consent: !answers.consent });
                        setError('');
                      }}
                    />
                  )}
                  {error && (
                    <p role="alert" className="wiz18-error" lang="en">
                      {error}
                    </p>
                  )}
                </>
              )}
            </div>
            {!loading && (
              <div className="wiz18-foot">
                {step > 0 ? (
                  <button
                    type="button"
                    className="wiz18-back"
                    onClick={back}
                    aria-disabled={busy}
                    lang="en"
                  >
                    <CorridraIcon name="arrow" />
                    <span>{wizardWords.back}</span>
                  </button>
                ) : (
                  <span />
                )}
                <span
                  id={reasonId}
                  className="wiz18-help"
                  data-kind={reason ? 'reason' : 'help'}
                  lang="en"
                >
                  {reason || wizardWords.draftHelp}
                </span>
                <button
                  type="button"
                  className="wiz18-primary"
                  aria-disabled={busy || (last ? !answers.consent : !answered)}
                  aria-describedby={reasonId}
                  onClick={() => (last ? void send() : next())}
                  lang="en"
                >
                  {last ? (busy ? wizardWords.sending : wizardWords.send) : wizardWords.next}
                </button>
              </div>
            )}
          </div>
        </div>
      </dialog>
      {!open && (
        <section
          className="wiz18-closed"
          ref={closedCard}
          tabIndex={-1}
          aria-label={wizardWords.dialogLabel}
          lang="en"
        >
          {closed && (
            <p role="status">
              {closed === 'saved' ? wizardWords.draftSaved : wizardWords.draftNotSaved}
            </p>
          )}
          <div className="wiz18-closed-actions">
            <button
              type="button"
              className="wiz18-primary"
              onClick={() => {
                setClosed(null);
                setOpen(true);
              }}
            >
              {wizardWords.continueRequest}
            </button>
            <Link prefetch={false} className="text-link" href="/account?view=work">
              {wizardWords.openMyWork}
            </Link>
          </div>
        </section>
      )}
    </>
  );
}
