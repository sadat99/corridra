import './stage-bar.css';
import './stage-bar-room.css';
import './stage-bar-row.css';
import { CorridraIcon } from '../corridra-icon';
import { fill } from '../../lib/i18n/fill';
import { mrLabels } from './labels';
import {
  roadSteps,
  roadStates,
  statusToRoadStep,
  type RoadRecords,
  type RoadStep,
  type RoadStepState,
} from './road-status';

type RoadLabels = typeof mrLabels.road;

/**
 * Where one request stands, as a slim bar of six segments. It reads the same marker as the Road (the mission
 * status a customer may already read), so the two never disagree. A stage with no record behind it is a plain
 * grey segment with no words: it never says "not tracked yet". A paused, cancelled or unknown request has no
 * current segment and says so in one line, never a guess. Shape carries the state as well as colour: the
 * current segment is taller.
 */
export function StageBar({
  status,
  records = { compare: false, decide: false },
  labels = mrLabels.road,
  name,
  named = false,
  note,
  variant,
  stepLang,
  trackedWords = false,
  skipped,
}: {
  /** The mission status a customer may read, exactly as returned (for example `MEETINGS`). */
  status: string;
  records?: RoadRecords;
  labels?: RoadLabels;
  /** What the bar is about, for assistive technology (for example the request title). */
  name?: string;
  /** Show each stage's name under its segment (Home's request card). The bar is unchanged otherwise. */
  named?: boolean;
  /** A short fact that follows the stage on the same line ("8 companies shortlisted"). */
  note?: string;
  /**
   * `room`: the Room's stage heading, a shape and a word for every stage, and "Done: ..." and "Later: ..." lines.
   * Left out, the bar is exactly as every other screen draws it.
   */
  variant?: 'room' | 'row';
  /** Language of the "Step N of M" words when they are not yet reviewed in the reader's language. */
  stepLang?: string;
  /**
   * Customer account v18 (Home's In progress rows): a stage with no record says "Not tracked yet" to assistive
   * technology, so a grey segment is never read as "nothing needed". Off by default: the bar is as every other screen
   * draws it.
   */
  trackedWords?: boolean;
  /**
   * Hook for the skipped-stage record (ADR-0097, not built): the stages a request's own record says were skipped, and
   * the word the record gives for them. Only `variant="row"` reads it, and no screen passes it today, so a stage with no
   * record stays "Not tracked yet" and never reads as skipped or not needed.
   */
  skipped?: { steps: readonly RoadStep[]; word: string };
}) {
  const marker = statusToRoadStep(status);
  const states = roadStates(marker, records);
  const aside =
    marker.kind === 'aside'
      ? marker.reason === 'unknown'
        ? `${labels.asides.unknown} ${marker.status.replaceAll('_', ' ').toLowerCase()}`
        : labels.asides[marker.reason]
      : null;
  if (variant === 'room') {
    const names = (state: RoadStepState) =>
      roadSteps
        .filter((step) => states[step] === state)
        .map((step) => labels.steps[step])
        .join(labels.join);
    const lines: { state: RoadStepState; words: string }[] = (
      ['done', 'later', 'notTracked'] as const
    )
      .map((state) => ({ state, words: names(state) }))
      .filter((line) => line.words);
    return (
      <div className="mr-stage-wrap" data-variant="room">
        {marker.kind === 'marker' ? (
          <h3 className="mr-stage-heading">
            <bdi lang={stepLang} dir={stepLang ? 'ltr' : undefined}>
              {fill(labels.stepOf, {
                n: String(roadSteps.indexOf(marker.step) + 1),
                total: String(roadSteps.length),
              })}
              :
            </bdi>{' '}
            {labels.steps[marker.step]}
          </h3>
        ) : null}
        <ol className="mr-stage" aria-label={name ?? labels.title}>
          {names('done') ? (
            <li className="mr-stage-fold" aria-hidden="true">
              {labels.states.done}: <b>{names('done')}</b>
            </li>
          ) : null}
          {roadSteps.map((step: RoadStep) => {
            const state = states[step];
            const shown = state === 'notTracked' ? 'grey' : state;
            const spoken = `, ${labels.states[state]}`;
            return (
              <li
                key={step}
                data-state={shown}
                data-shape={state}
                aria-current={state === 'now' ? 'step' : undefined}
              >
                <span className="mr-stage-shape" aria-hidden="true">
                  {state === 'done' ? <CorridraIcon name="check" /> : null}
                </span>
                <span className="mr-stage-name" aria-hidden="true">
                  {labels.steps[step]}
                </span>
                <span className="mr-stage-state" aria-hidden="true">
                  {labels.states[state]}
                </span>
                <span className="sr-only">
                  {labels.steps[step]}
                  {spoken}
                </span>
              </li>
            );
          })}
        </ol>
        <div className="mr-stage-lines" aria-hidden="true">
          {lines.map((line) => (
            <p key={line.state} data-state={line.state}>
              {labels.states[line.state]}: <b>{line.words}</b>
            </p>
          ))}
        </div>
        {aside ? <p className="mr-stage-line">{aside}</p> : null}
      </div>
    );
  }
  if (variant === 'row') {
    // Customer account v18 (the request Room; canvas artboards 3 and 25): six segments in one row at every width, each
    // with its name and its state in words under it. On a phone the six wrap to three by two so no name is cut. A stage
    // with no record says "Not tracked yet" and has a hatched segment: never Done, never Later, never skipped.
    return (
      <div className="mr-stage-wrap" data-variant="row">
        <ol className="mr-stage" aria-label={name ?? labels.title}>
          {roadSteps.map((step: RoadStep) => {
            const state = states[step];
            const skippedWord = skipped?.steps.includes(step) ? skipped.word : null;
            const word = skippedWord ?? labels.states[state];
            return (
              <li
                key={step}
                data-state={state === 'notTracked' ? 'grey' : state}
                data-shape={skippedWord ? 'skipped' : state}
                aria-current={state === 'now' ? 'step' : undefined}
              >
                <span className="mr-stage-shape" aria-hidden="true" />
                <span className="mr-stage-name" aria-hidden="true">
                  {labels.steps[step]}
                </span>
                <span className="mr-stage-state" aria-hidden="true">
                  {word}
                </span>
                <span className="sr-only">
                  {labels.steps[step]}, {word}
                </span>
              </li>
            );
          })}
        </ol>
        {aside ? <p className="mr-stage-line">{aside}</p> : null}
      </div>
    );
  }
  return (
    <div className="mr-stage-wrap" data-named={named ? 'true' : undefined}>
      <ol className="mr-stage" aria-label={name ?? labels.title}>
        {roadSteps.map((step: RoadStep) => {
          const state = states[step];
          // Only a done or current stage has words for its state; every other segment is plain grey.
          const shown =
            state === 'done' || state === 'now' ? state : state === 'later' ? 'later' : 'grey';
          return (
            <li key={step} data-state={shown} aria-current={state === 'now' ? 'step' : undefined}>
              {named ? (
                <span className="mr-stage-name" aria-hidden="true">
                  {labels.steps[step]}
                </span>
              ) : null}
              <span className="sr-only">
                {labels.steps[step]}
                {state === 'done' || state === 'now'
                  ? `, ${labels.states[state]}`
                  : trackedWords && state === 'notTracked'
                    ? `, ${labels.states.notTracked}`
                    : ''}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="mr-stage-line">
        {marker.kind === 'marker' ? (
          named ? (
            <>
              Stage {roadSteps.indexOf(marker.step) + 1} of {roadSteps.length}:{' '}
              <b>{labels.steps[marker.step]}</b>
            </>
          ) : (
            <>
              Stage: <b>{labels.steps[marker.step]}</b>
            </>
          )
        ) : (
          aside
        )}
        {note ? ` · ${note}` : null}
      </p>
    </div>
  );
}
