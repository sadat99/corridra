'use client';
// The Organise wizard of customer account v18 (canvas artboards 13, 16, 17 and 18; owner, 29 Nov 2026, relayed via
// G77): the four labelled progress bars with the step words beside them and the review checklist. They draw what the first run and the existing reads already hold and add no command, field or payload. The
// words are English constants: the programme pages are shown in English until each language has a native review.
import { useId } from 'react';
import { CorridraIcon } from '../../../components/corridra-icon';
import './organise-v18.css';

export const organiseSteps = [
  'Name and place',
  'Who can join',
  'Terms and fees',
  'Review and publish',
] as const;
export const organiseHeadings = [
  'Set up a delegation.',
  'Who can join.',
  'Terms and fees.',
  'Review and publish.',
] as const;
export const organiseLeads = [
  'Nothing is public until you publish. Your answers are kept as you go.',
  'Decide who may apply, how many, and how they get in.',
  'What participants agree to, and what they pay you. Corridra does not collect the money.',
  'Check everything. Publishing makes the page public and opens applications.',
] as const;
/** The honest line for what the first run does not ask: terms, more prices and the private plan live in the room. */
export const organiseAfterPublishing =
  'You add terms, more prices and your own plan in the organiser room after publishing.';
export const organiseEligibilityHelper =
  'Eligibility helps you assess applicants. You still decide each place.';
export const organisePublish = 'Publish Programme';

/** Four bars with their names, and the words "Step N of 4: Name · Next: Name". The words are the meaning. */
export function OrganiseSteps({ step }: { step: number }) {
  const next = organiseSteps[step + 1];
  return (
    <div className="org18-steps">
      <ol className="org18-bars" aria-label="Steps of setting up a delegation">
        {organiseSteps.map((name, index) => (
          <li
            key={name}
            data-state={index < step ? 'done' : index === step ? 'now' : 'later'}
            aria-current={index === step ? 'step' : undefined}
          >
            <span className="org18-bar" aria-hidden="true" />
            <span className="org18-bar-name">
              {index + 1} {name}
              {index < step ? <span className="sr-only">, done</span> : null}
            </span>
          </li>
        ))}
      </ol>
      <p className="org18-stepline">
        Step {step + 1} of {organiseSteps.length}: {organiseSteps[step]}
        {next ? <> · Next: {next}</> : null}
      </p>
    </div>
  );
}

export type ReviewItem = {
  key: string;
  label: string;
  /** What was typed, shown quietly under the label; empty when nothing was. */
  value: string;
  done: boolean;
  step: number;
};

/** The review as a checklist: a tick shape and the word Done or Not set for each, never colour alone. */
export function ReviewChecklist({
  items,
  locked,
  onEdit,
}: {
  items: ReviewItem[];
  locked: boolean;
  onEdit: (step: number) => void;
}) {
  const id = useId();
  return (
    <section className="org18-checks" aria-labelledby={id}>
      <h2 id={id} className="org18-label">
        Checks
      </h2>
      <ul>
        {items.map((item) => (
          <li key={item.key} data-done={item.done ? 'true' : 'false'}>
            <span className="org18-tick" aria-hidden="true">
              {item.done ? <CorridraIcon name="check" /> : null}
            </span>
            <span className="org18-check-words">
              <span className="org18-check-label">
                {item.label}
                <span className="org18-check-state">: {item.done ? 'Done' : 'Not set'}</span>
              </span>
              {item.value ? <span className="org18-check-value">{item.value}</span> : null}
            </span>
            <button
              type="button"
              className="text-link"
              disabled={locked}
              aria-label={`Edit ${item.label}`}
              onClick={() => onEdit(item.step)}
            >
              Edit
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
