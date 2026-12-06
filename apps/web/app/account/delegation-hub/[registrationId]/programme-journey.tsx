'use client';
// One programme the person takes part in (owner prototype, 6 Dec 2026): the title and place words, the six-step tracker,
// the one next step with its single action, then the sections in journey order (your place, fee and payment, tasks,
// objectives and results) and a side card about the registration. Every section is the component the registrations list
// has always used (place, terms, apply, give up, fee question, payment declaration, label, objectives, results), recomposed;
// no command, consent, request shape or access rule is new. A section that does not apply is not drawn, and nothing is
// shown that the registration's own reads do not say.
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import {
  v18DelegationWords,
  v18TakingPartWords as words,
} from '../../../../lib/ux/account-v18-words';
import { formatUtcDay } from '../../../../lib/ux/format';
import { Fold } from '../../fold';
import { DelegatePath } from '../../delegations/delegate-path';
import { ParticipantFeeDispute } from '../../delegations/participant-fee-dispute';
import { ParticipantPaymentDeclaration } from '../../delegations/participant-payment-declaration';
import { ParticipantLabelEditor } from '../../delegations/participant-label';
import {
  ApplyForm,
  ChangedTerms,
  CriteriaDisclosure,
  FeeStatus,
  GiveUpPlace,
  PlaceEligibility,
  TermsDisclosure,
  type ReadyPlace,
} from '../../delegations/participant-place';
import { ParticipantResults } from '../../delegations/participant-results';
import { ProgrammeContext } from '../../delegations/programme-context';
import { ProgrammeObjectives } from '../../delegations/programme-objectives';
import { ParticipantProjectionSharing } from '../../delegations/programme-projections';
import {
  outstandingAmounts,
  placeWords,
  wayInSteps,
} from '../../delegations/participant-home-model';
import { useOwnPlace } from '../../delegations/use-own-place';
import { ParticipantWithdraw } from '../participant-withdraw';
import { standing, type NextTarget } from '../taking-part-model';
import './programme-journey.css';

export type JourneyRegistration = {
  id: string;
  name: string;
  programmeId?: string;
  /** The day the person registered, worded on the server. */
  registeredOn?: string;
  displayLabel?: string;
  labelVersion?: number;
  labelChangedBy?: 'participant' | 'organiser';
  reportingPurpose?: string;
};
export type JourneyFlags = {
  termsEnabled: boolean;
  contextEnabled: boolean;
  missionSharesEnabled: boolean;
  coordinationEnabled: boolean;
  projectionsEnabled: boolean;
  /** Programme pages and shared objectives are both on: the delegate's objective path is shown. */
  objectivePathEnabled: boolean;
  draftsEnabled: boolean;
};
type Props = {
  registration: JourneyRegistration;
  flags: JourneyFlags;
  subject: string;
  issuer: string;
};

export function ProgrammeJourney(props: Props) {
  return props.flags.termsEnabled ? (
    <WithPlace key={props.issuer + ':' + props.subject + ':' + props.registration.id} {...props} />
  ) : (
    <Journey {...props} place={null} />
  );
}

function WithPlace(props: Props) {
  const place = useOwnPlace({
    subject: props.subject,
    issuer: props.issuer,
    registrationId: props.registration.id,
  });
  return <Journey {...props} place={place} />;
}

/** A row that opens a disclosure: the row's words on the left, what the person does on the right. */
function RowSummary({ label, action }: { label: ReactNode; action: string }) {
  return (
    <>
      <span>{label}</span>
      <span className="takepart-act">{action}</span>
    </>
  );
}

function Journey({
  registration: r,
  flags,
  subject,
  issuer,
  place,
}: Props & { place: ReturnType<typeof useOwnPlace> | null }) {
  const router = useRouter();
  const [labelNote, setLabelNote] = useState('');
  const [labelDenied, setLabelDenied] = useState(false);
  // The delegate asked to share their objective from the path: the objective tools open with these words ready.
  const [shareStart, setShareStart] = useState<{ registrationId: string; summary: string } | null>(
    null,
  );
  const ready: ReadyPlace | null =
    place?.phase === 'ready' && place.data ? { ...place, data: place.data } : null;
  const state = standing(ready ? { place: ready.data, fees: ready.feeStatus } : null);
  const who = { subject, issuer, registrationId: r.id };
  const feesApply = !!ready?.data.terms?.feesApply;
  const owed = ready && feesApply ? outstandingAmounts(ready.feeStatus) : [];
  const amounts = ready?.feeStatus?.amounts ?? [];
  const tasks = ready?.status === 'PLACED' ? ready.data.tasks : [];
  const subtitle = [
    r.registeredOn ? words.programme.registeredOn(r.registeredOn) : null,
    ready ? placeWords(ready.data) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const anchor = (target: NextTarget) => '#' + target;
  const objectivesOn =
    flags.objectivePathEnabled ||
    flags.contextEnabled ||
    flags.missionSharesEnabled ||
    flags.projectionsEnabled;
  return (
    <div className="takepart">
      {subtitle ? (
        <p className="takepart-meta" lang="en">
          {subtitle}
        </p>
      ) : null}
      {state.way ? (
        <ol className="takepart-tracker" aria-label={words.programme.trackerLabel} lang="en">
          {wayInSteps.map((name, index) => (
            <li
              key={name}
              data-state={
                index + 1 < state.way!.step
                  ? 'done'
                  : index + 1 === state.way!.step
                    ? 'now'
                    : 'later'
              }
              aria-current={index + 1 === state.way!.step ? 'step' : undefined}
            >
              <i aria-hidden="true" />
              {name}
            </li>
          ))}
        </ol>
      ) : null}
      {state.way ? (
        <p className="takepart-stepline" lang="en">
          {v18DelegationWords.stepOf(state.way.step, wayInSteps.length, state.way.name)}
        </p>
      ) : null}
      {state.next ? (
        <section className="takepart-next" aria-labelledby="takepart-next-title">
          <div className="takepart-next-words">
            <p className="takepart-eyebrow" lang="en">
              {words.programme.nextEyebrow}
            </p>
            <h2 id="takepart-next-title" className="takepart-h2" lang="en">
              {state.next.title}
            </h2>
            <p className="takepart-line" lang="en">
              {state.next.line}
            </p>
          </div>
          {state.next.button && state.next.target ? (
            <a className="button deleg18-btn" href={anchor(state.next.target)} lang="en">
              {state.next.button}
            </a>
          ) : null}
        </section>
      ) : null}
      <div className="takepart-cols">
        <div className="takepart-main">
          {place ? (
            <section id="place" className="takepart-sec" aria-labelledby="takepart-place">
              <h2 id="takepart-place" className="takepart-h2" lang="en">
                {words.programme.placeTitle}
              </h2>
              {place.phase === 'loading' && <p role="status">{words.programme.checking}</p>}
              {place.phase === 'unavailable' && (
                <p role="status">Places are unavailable right now.</p>
              )}
              {place.phase === 'denied' && (
                <p role="alert">
                  Your access changed. Private details were cleared. Reload your account.
                </p>
              )}
              {place.phase === 'failed' && (
                <>
                  <p role="alert">{words.programme.readFailed}</p>
                  <button type="button" className="text-link" onClick={() => void place.load()}>
                    {words.programme.reloadFailed}
                  </button>
                </>
              )}
              {ready && (
                <>
                  {place.notice && <p role="status">{place.notice}</p>}
                  {place.error && <p role="alert">{place.error}</p>}
                  <p className="takepart-row takepart-first" lang="en">
                    <b>{placeWords(ready.data)}</b>
                  </p>
                  <PlaceEligibility place={ready} />
                  <div className="takepart-disclose">
                    <TermsDisclosure
                      place={ready}
                      who={who}
                      withFeeStatus={false}
                      summary={(version) => (
                        <RowSummary
                          label={'Programme Terms, Version ' + version}
                          action={words.next.termsButton}
                        />
                      )}
                    />
                    <CriteriaDisclosure
                      place={ready}
                      summary={
                        <RowSummary label="Who Can Take Part" action={words.programme.read} />
                      }
                    />
                  </div>
                  <ChangedTerms place={ready} />
                  <ApplyForm place={ready} />
                  <GiveUpPlace place={ready} />
                </>
              )}
            </section>
          ) : null}
          {ready && feesApply ? (
            <section id="fee" className="takepart-sec" aria-labelledby="takepart-fee">
              <h2 id="takepart-fee" className="takepart-h2" lang="en">
                {words.programme.feeTitle}
              </h2>
              <p className="takepart-line" lang="en">
                {words.programme.feeLead}
              </p>
              {amounts.length === 0 ? (
                <p className="takepart-line" lang="en">
                  {words.programme.noFeeRecorded}
                </p>
              ) : owed.length > 0 ? (
                owed.map((amount) => (
                  <p key={amount} className="takepart-row" lang="en">
                    <span>{words.programme.outstanding}</span>
                    <b className="takepart-amount">{amount}</b>
                  </p>
                ))
              ) : (
                <p className="takepart-line" lang="en">
                  {words.programme.nothingOutstanding}
                </p>
              )}
              {ready.feeStatus && amounts.length > 0 ? (
                <details className="takepart-disclose">
                  <summary>
                    <RowSummary label={words.programme.feeAmounts} action={words.programme.read} />
                  </summary>
                  <FeeStatus status={ready.feeStatus} />
                </details>
              ) : null}
              {amounts.length > 0 ? (
                <>
                  <ParticipantFeeDispute {...who} />
                  <ParticipantPaymentDeclaration
                    {...who}
                    feeCurrencies={amounts
                      .filter((a) => BigInt(a.dueMinor) > BigInt(0))
                      .map((a) => a.currency)}
                  />
                </>
              ) : null}
            </section>
          ) : null}
          {tasks.length > 0 ? (
            <section id="tasks" className="takepart-sec" aria-labelledby="takepart-tasks">
              <h2 id="takepart-tasks" className="takepart-h2" lang="en">
                {words.programme.tasksTitle}
              </h2>
              <ul className="takepart-rows">
                {tasks.map((task, index) => (
                  <li key={index} className="takepart-row" lang="en">
                    <span>{task.title}</span>
                    {task.dueOn ? (
                      <span className="takepart-line">
                        {words.programme.taskDueOn(formatUtcDay(task.dueOn))}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {objectivesOn || flags.coordinationEnabled ? (
            <section id="objectives" className="takepart-sec" aria-labelledby="takepart-objectives">
              <h2 id="takepart-objectives" className="takepart-h2" lang="en">
                {words.programme.objectivesTitle}
              </h2>
              {objectivesOn ? (
                <Fold
                  anchor="objectives"
                  open={shareStart?.registrationId === r.id}
                  className="takepart-disclose"
                  summary={
                    <RowSummary
                      label={words.programme.objectivesRow}
                      action={words.programme.openObjectives}
                    />
                  }
                >
                  {flags.objectivePathEnabled && flags.missionSharesEnabled && (
                    <DelegatePath
                      subject={subject}
                      issuer={issuer}
                      registrationId={r.id}
                      programmeName={r.name}
                      displayLabel={r.displayLabel ?? ''}
                      draftsEnabled={flags.draftsEnabled}
                      onShare={(summary) => setShareStart({ registrationId: r.id, summary })}
                    />
                  )}
                  {flags.contextEnabled && r.programmeId && (
                    <ProgrammeContext
                      subject={subject}
                      issuer={issuer}
                      programmeId={r.programmeId}
                      registrationId={r.id}
                    />
                  )}
                  {flags.missionSharesEnabled && (
                    <ProgrammeObjectives
                      subject={subject}
                      issuer={issuer}
                      registrationId={r.id}
                      view="own"
                      start={shareStart?.registrationId === r.id ? shareStart : undefined}
                    />
                  )}
                  {flags.projectionsEnabled && (
                    <ParticipantProjectionSharing
                      subject={subject}
                      issuer={issuer}
                      registrationId={r.id}
                    />
                  )}
                </Fold>
              ) : null}
              {flags.coordinationEnabled ? (
                <Fold
                  className="takepart-disclose"
                  summary={
                    <RowSummary
                      label={words.programme.resultsRow}
                      action={words.programme.openResults}
                    />
                  }
                >
                  <ParticipantResults subject={subject} issuer={issuer} registrationId={r.id} />
                </Fold>
              ) : null}
            </section>
          ) : null}
        </div>
        <aside className="takepart-side" aria-labelledby="takepart-about">
          <section className="takepart-sec takepart-about">
            <h2 id="takepart-about" className="takepart-h3" lang="en">
              {words.programme.aboutTitle}
            </h2>
            {r.registeredOn ? (
              <p className="takepart-line" lang="en">
                {words.programme.registeredOn(r.registeredOn)}
              </p>
            ) : null}
            {r.reportingPurpose ? (
              <p className="takepart-line" dir="auto">
                {words.programme.purpose(r.reportingPurpose)}
              </p>
            ) : null}
            {r.displayLabel ? (
              <p className="takepart-line" lang="en">
                <b className="takepart-label" dir="auto">
                  {r.displayLabel}
                </b>
                {' · '}
                {r.labelChangedBy === 'organiser'
                  ? words.programme.labelChanged
                  : words.programme.labelSelf}
              </p>
            ) : null}
            {typeof r.labelVersion === 'number' && r.displayLabel ? (
              <ParticipantLabelEditor
                registrationId={r.id}
                label={r.displayLabel}
                version={r.labelVersion}
                headers={{
                  'x-corridra-customer-subject': subject,
                  'x-corridra-customer-issuer': issuer,
                }}
                mine={true}
                openWords={words.programme.changeLabel}
                onChanged={() => router.refresh()}
                onNote={setLabelNote}
                onDenied={() => setLabelDenied(true)}
              />
            ) : null}
            {labelNote && <p role="status">{labelNote}</p>}
            {labelDenied && (
              <p role="alert">
                Your account or programme access could not be confirmed. Reload the page.
              </p>
            )}
            <ParticipantWithdraw
              subject={subject}
              issuer={issuer}
              registrationId={r.id}
              onWithdrawn={() => router.replace('/account/delegation-hub?tab=taking-part')}
            />
          </section>
        </aside>
      </div>
    </div>
  );
}
