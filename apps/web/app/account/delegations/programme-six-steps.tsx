// "Your six steps" on the organising room's Overview (owner, 6 Dec 2026): the programme's six stages, each with the state
// Corridra can read from the programme's own records and one button to the view where it is done. A stage with no record
// says "Not tracked yet", never Done. A terms read that failed stays "Not measured yet". It reads nothing itself. To keep
// the Overview short it shows the step the programme is at, with See All for the other five (the way the checklist folded).
import { useId, useState } from 'react';
import {
  programmeChecklist,
  programmeRoadStates,
  programmeRoadSteps,
  type BoardingCounts,
  type ChecklistTerms,
  type ProgrammeGlanceSource,
  type ProgrammeStepKey,
  type ProgrammeStepState,
  type RoomGroupKey,
} from '../../../lib/programme-room';
import { v18OrganisingWords, v18ProgrammeRoomWords } from '../../../lib/ux/account-v18-words';

/** The view each step is done in. Setup is the programme's name, dates and page (Overview) plus its terms. */
const stepView: Record<ProgrammeStepKey, RoomGroupKey> = {
  setup: 'terms',
  invite: 'people',
  register: 'people',
  plan: 'plan',
  run: 'plan',
  report: 'results',
};

/** The step the programme is at: the one marked Now, else the first without a Done, else the last. */
function currentStep(states: Record<ProgrammeStepKey, ProgrammeStepState>): number {
  const now = programmeRoadSteps.findIndex((step) => states[step.key] === 'now');
  if (now >= 0) return now;
  const next = programmeRoadSteps.findIndex((step) => states[step.key] !== 'done');
  return next >= 0 ? next : programmeRoadSteps.length - 1;
}

export function SixSteps({
  counts,
  projection,
  terms,
  onChoose,
}: {
  counts: BoardingCounts | null;
  projection: ProgrammeGlanceSource | null;
  terms: ChecklistTerms | null;
  /** Opens a view (the room's own choose); undefined where the programme has no such view. */
  onChoose: (key: RoomGroupKey) => (() => void) | undefined;
}) {
  const words = v18ProgrammeRoomWords;
  const [all, setAll] = useState(false);
  const id = useId();
  const states = programmeRoadStates(counts, projection);
  const current = currentStep(states);
  const facts = programmeChecklist(counts, projection, terms);
  const fact = (key: string) => facts.find((row) => row.key === key);
  // Facts the records already give, shown with the step they belong to. Terms always says so, even "Not measured yet".
  const factFor: Partial<Record<ProgrammeStepKey, { label: string; value: string } | undefined>> = {
    setup: { label: words.termsFact, value: fact('terms')!.value },
    register: fact('registered')?.known
      ? { label: words.registeredFact, value: fact('registered')!.value }
      : undefined,
  };
  return (
    <section className="programme-card programme-steps" aria-labelledby={`${id}-title`}>
      <h5 id={`${id}-title`} className="programme-card-title">
        {words.stepsTitle}
      </h5>
      <p className="programme-steps-intro" hidden={!all}>
        {words.stepsIntro}
      </p>
      <ol id={`${id}-list`} className="programme-steps-list">
        {programmeRoadSteps.map((step, index) => {
          const state = states[step.key];
          const copy = words.steps[step.key];
          const open = onChoose(stepView[step.key]);
          const shown = factFor[step.key];
          return (
            <li
              key={step.key}
              data-state={state}
              aria-current={state === 'now' ? 'step' : undefined}
              hidden={!all && index !== current}
            >
              <span className="programme-steps-number" aria-hidden="true">
                {index + 1}
              </span>
              <span className="programme-steps-words">
                <b>{step.label}</b>
                <span className="programme-steps-state">
                  {v18OrganisingWords.stageStates[state]}
                </span>
                <span>{copy.hint}</span>
                {shown ? (
                  <small>
                    {shown.label}: {shown.value}
                  </small>
                ) : null}
                {state === 'notTracked' ? <small>{words.noRecord}</small> : null}
              </span>
              {open ? (
                <button
                  type="button"
                  className="button button-secondary"
                  aria-label={words.stepName(copy.action, index + 1, step.label)}
                  onClick={open}
                >
                  {copy.action}
                </button>
              ) : null}
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        className="text-link programme-checklist-more"
        aria-expanded={all}
        aria-controls={`${id}-list`}
        onClick={() => setAll(!all)}
      >
        {all ? words.showCurrentStep : words.seeAllSteps}
      </button>
    </section>
  );
}
