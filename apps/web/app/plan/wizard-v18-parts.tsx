'use client';
// The parts of the six-step New Request dialog (customer account v18): the live summary, the choice cards and the six
// step bodies. They hold no state of their own; wizard-v18.tsx owns the answers and the commands.
import { useId, useSyncExternalStore, type ReactNode } from 'react';
import { countryCodes } from '@corridra/domain/countries';
import { CorridraIcon } from '../../components/corridra-icon';
import { Flag } from '../../components/ux/flag';
import {
  wizardCountries,
  wizardGoalCopy,
  wizardGoalOrder,
  wizardWords,
  type WizardGoalKey,
} from '../../lib/ux/account-v18-wizard-words';
import {
  detailsMaximum,
  summaryRows,
  wizardGoalMap,
  type WizardAnswers,
} from '../../lib/ux/wizard-v18-model';

export function WizardSummary({
  answers,
  business,
  live,
  className,
}: {
  answers: WizardAnswers;
  business: string;
  /** Polite announcements are off on the first render, so opening the dialog does not read the whole summary out. */
  live: boolean;
  className: string;
}) {
  const rows = summaryRows(answers);
  const w = wizardWords.summary;
  return (
    <div className={className} aria-live={live ? 'polite' : 'off'} lang="en">
      <p className="wiz18-eyebrow">{w.eyebrow}</p>
      <dl className="wiz18-lines">
        <div className="wiz18-line">
          <dt>{w.actingFor}</dt>
          <dd dir="auto">{business}</dd>
        </div>
        {rows.map((row) => (
          <div className="wiz18-line" key={row.key}>
            <dt>{w[row.key]}</dt>
            <dd>
              {row.key === 'details' ? (
                w.added
              ) : row.values.length > 1 ? (
                <ul className="wiz18-values">
                  {row.values.map((value) => (
                    <li key={value}>{value}</li>
                  ))}
                </ul>
              ) : (
                row.values[0]
              )}
            </dd>
          </div>
        ))}
      </dl>
      {rows.length === 0 && <p className="wiz18-empty">{w.empty}</p>}
    </div>
  );
}

function Choice({
  type,
  name,
  checked,
  onChange,
  label,
  hint,
  mark,
}: {
  type: 'radio' | 'checkbox';
  name: string;
  checked: boolean;
  onChange: () => void;
  label: string;
  hint?: string;
  mark?: ReactNode;
}) {
  return (
    <label className="wiz18-opt">
      <input type={type} name={name} checked={checked} onChange={onChange} data-wizard-field="" />
      <span className="wiz18-ring" aria-hidden="true" data-shape={type}>
        <CorridraIcon name="check" />
      </span>
      {mark}
      <span className="wiz18-opt-text">
        <b>{label}</b>
        {hint ? <span className="wiz18-opt-hint">{hint}</span> : null}
      </span>
    </label>
  );
}

/** A step's heading takes focus when the step opens, and names the dialog and its group of choices. */
function StepHead({
  id,
  title,
  hint,
  headingRef,
}: {
  id: string;
  title: string;
  hint: string;
  headingRef: (node: HTMLHeadingElement | null) => void;
}) {
  return (
    <>
      <h2 id={id} className="wiz18-title" tabIndex={-1} ref={headingRef} lang="en">
        {title}
      </h2>
      <p id={`${id}-hint`} className="wiz18-hint" lang="en">
        {hint}
      </p>
    </>
  );
}

type HeadProps = { titleId: string; headingRef: (node: HTMLHeadingElement | null) => void };

export function GoalStep({
  answers,
  onGoal,
  status,
  titleId,
  headingRef,
}: HeadProps & {
  answers: WizardAnswers;
  onGoal: (goal: WizardGoalKey) => void;
  status: string;
}) {
  return (
    <>
      <StepHead
        id={titleId}
        title={wizardWords.goalTitle}
        hint={wizardWords.goalHint}
        headingRef={headingRef}
      />
      <div
        role="radiogroup"
        aria-labelledby={titleId}
        aria-describedby={`${titleId}-hint`}
        className="wiz18-group"
      >
        {wizardGoalOrder.map((goal) => (
          <Choice
            key={goal}
            type="radio"
            name="wizard-goal"
            checked={answers.goal === goal}
            onChange={() => onGoal(goal)}
            label={wizardGoalCopy[goal].label}
            hint={wizardGoalCopy[goal].hint}
          />
        ))}
      </div>
      {status && (
        <p role="status" className="wiz18-note" lang="en">
          {status}
        </p>
      )}
    </>
  );
}

// Built in the browser only: the browser's own names for the codes may differ from the server's, so the server and
// the first render draw an empty list and the real one follows once the page is live. It is only needed once someone
// opens "Another country".
const noServerNames: string[] = [];
let browserNames: string[] | null = null;
const neverChanges = () => () => {};
function readBrowserNames(): string[] {
  if (browserNames) return browserNames;
  const display = new Intl.DisplayNames(['en'], { type: 'region' });
  const all = countryCodes.flatMap((code) => {
    const name = display.of(code);
    return name && name !== code ? [name] : [];
  });
  browserNames = [...new Set(all)].sort((a, b) => a.localeCompare(b, 'en'));
  return browserNames;
}
function useCountryNames(): string[] {
  return useSyncExternalStore(neverChanges, readBrowserNames, () => noServerNames);
}

export function WhereStep({
  answers,
  onCountry,
  titleId,
  headingRef,
}: HeadProps & { answers: WizardAnswers; onCountry: (country: string) => void }) {
  const goal = answers.goal ?? 'source';
  const names = useCountryNames();
  const selectId = useId();
  const cardNames = wizardCountries.map((country) => country.name);
  const isCard = cardNames.includes(answers.country);
  const others = names.filter((name) => !cardNames.includes(name));
  // A saved country that is not in the list (an older draft) stays selectable, so reopening never drops it.
  if (answers.country && !isCard && !others.includes(answers.country))
    others.unshift(answers.country);
  return (
    <>
      <StepHead
        id={titleId}
        title={wizardGoalCopy[goal].whereTitle}
        hint={wizardWords.whereHint}
        headingRef={headingRef}
      />
      <div
        role="radiogroup"
        aria-labelledby={titleId}
        aria-describedby={`${titleId}-hint`}
        className="wiz18-group wiz18-group-grid"
      >
        {wizardCountries.map(({ name, mark }) => (
          <Choice
            key={name}
            type="radio"
            name="wizard-country"
            checked={answers.country === name}
            onChange={() => onCountry(name)}
            label={name}
            mark={mark ? <Flag code={mark} /> : undefined}
          />
        ))}
      </div>
      <div className="wiz18-other">
        <label htmlFor={selectId} lang="en">
          {wizardWords.anotherCountry}
        </label>
        <select
          id={selectId}
          className="wiz18-select"
          value={isCard ? '' : answers.country}
          onChange={(event) => onCountry(event.target.value)}
          data-wizard-field=""
        >
          <option value="">{wizardWords.chooseCountry}</option>
          {others.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}

export function TypeStep({
  answers,
  onType,
  titleId,
  headingRef,
}: HeadProps & { answers: WizardAnswers; onType: (key: string) => void }) {
  const goal = answers.goal ?? 'source';
  const copy = wizardGoalCopy[goal];
  return (
    <>
      <StepHead
        id={titleId}
        title={copy.typeTitle}
        hint={wizardWords.typeHint}
        headingRef={headingRef}
      />
      <div
        role="radiogroup"
        aria-labelledby={titleId}
        aria-describedby={`${titleId}-hint`}
        className="wiz18-group"
      >
        {wizardGoalMap[goal].types.map(({ key }) => (
          <Choice
            key={key}
            type="radio"
            name="wizard-type"
            checked={answers.type === key}
            onChange={() => onType(key)}
            label={copy.types[key]!.label}
            hint={copy.types[key]!.hint}
          />
        ))}
      </div>
    </>
  );
}

export function OutcomesStep({
  answers,
  onOutcome,
  titleId,
  headingRef,
}: HeadProps & { answers: WizardAnswers; onOutcome: (key: string) => void }) {
  const goal = answers.goal ?? 'source';
  const copy = wizardGoalCopy[goal];
  return (
    <>
      <StepHead
        id={titleId}
        title={wizardWords.outcomesTitle}
        hint={wizardWords.outcomesHint}
        headingRef={headingRef}
      />
      <div
        role="group"
        aria-labelledby={titleId}
        aria-describedby={`${titleId}-hint`}
        className="wiz18-group"
      >
        {wizardGoalMap[goal].outcomes.map(({ key }) => (
          <Choice
            key={key}
            type="checkbox"
            name="wizard-outcome"
            checked={answers.outcomes.includes(key)}
            onChange={() => onOutcome(key)}
            label={copy.outcomes[key]!}
          />
        ))}
      </div>
    </>
  );
}

export function DetailsStep({
  answers,
  onDetails,
  describedBy,
  titleId,
  headingRef,
}: HeadProps & {
  answers: WizardAnswers;
  onDetails: (text: string) => void;
  describedBy: string;
}) {
  const goal = answers.goal ?? 'source';
  const fieldId = useId();
  return (
    <>
      <StepHead
        id={titleId}
        title={wizardGoalCopy[goal].detailsTitle}
        hint={wizardWords.detailsHint}
        headingRef={headingRef}
      />
      <label htmlFor={fieldId} className="sr-only" lang="en">
        {wizardGoalCopy[goal].detailsTitle}
      </label>
      <textarea
        id={fieldId}
        className="wiz18-textarea"
        rows={5}
        maxLength={detailsMaximum}
        value={answers.details}
        placeholder={wizardWords.detailsPlaceholder}
        aria-describedby={`${titleId}-hint ${describedBy}`}
        onChange={(event) => onDetails(event.target.value)}
        dir="auto"
        data-wizard-field=""
      />
    </>
  );
}

export function ReviewStep({
  answers,
  business,
  person,
  onConsent,
  titleId,
  headingRef,
}: HeadProps & {
  answers: WizardAnswers;
  business: string;
  person: { name: string; email: string };
  onConsent: () => void;
}) {
  const shown = person.name.trim() || person.email;
  return (
    <>
      <StepHead
        id={titleId}
        title={wizardWords.reviewTitle}
        hint={wizardWords.reviewHint}
        headingRef={headingRef}
      />
      {/* Under 640 px the side summary is not drawn, so the review carries it (the stylesheet shows this one only there). */}
      <WizardSummary
        answers={answers}
        business={business}
        live={false}
        className="wiz18-summary wiz18-summary-inline"
      />
      <div className="wiz18-who" lang="en">
        <span className="wiz18-avatar" aria-hidden="true">
          {shown.slice(0, 1).toUpperCase()}
        </span>
        <div>
          <b dir="auto">{shown}</b>
          <span dir="auto">
            {person.email} · {wizardWords.fromAccount(business)}
          </span>
        </div>
      </div>
      <label className="wiz18-consent" lang="en">
        <input
          type="checkbox"
          checked={answers.consent}
          onChange={onConsent}
          data-wizard-field=""
        />
        <span className="wiz18-ring" aria-hidden="true" data-shape="checkbox">
          <CorridraIcon name="check" />
        </span>
        <span>{wizardWords.consent}</span>
      </label>
    </>
  );
}
