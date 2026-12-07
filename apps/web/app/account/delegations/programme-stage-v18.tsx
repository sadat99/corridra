// The Programme Room's stage bar in customer account v18 (canvas artboards 20 and 7; owner, 29 Nov 2026, relayed via G77:
// the horizontal six-segment bar). It is the request Room's `variant="row"` look (the same classes and the same
// stylesheet), drawn with the programme's own six stages and its own reading of them: a stage with no record says "Not
// tracked yet" in words, never Done, Later or skipped. The stage names are the programme's own and do not change.
import { v18ProgrammeRoomWords } from '../../../lib/ux/account-v18-words';
import { mrLabels } from '../../../components/mr/labels';
import '../../../components/mr/stage-bar-row.css';
import './programme-room-v18.css';
import {
  programmeRoadStates,
  programmeRoadSteps,
  type BoardingCounts,
  type ProgrammeGlanceSource,
  type ProgrammeStepKey,
} from '../../../lib/programme-room';

export function ProgrammeStageRow({
  counts,
  projection,
  onInvite,
  links,
  checking = false,
}: {
  counts: BoardingCounts | null;
  projection?: ProgrammeGlanceSource | null;
  /** The Invite stage opens the Participants view, where invitations are created (CQ-85). */
  onInvite?: () => void;
  /** The organising room: each stage with a view opens it (the room's own choose). A stage without one stays plain text. */
  links?: Partial<Record<ProgrammeStepKey, { view: string; open: () => void }>>;
  /** Before the first read answers: the stages stand without a state, and the line says the room is checking. */
  checking?: boolean;
}) {
  const labels = mrLabels.road;
  const states = checking ? null : programmeRoadStates(counts, projection);
  return (
    <div className="mr-stage-wrap" data-variant="row">
      <ol className="mr-stage" aria-label="Where this programme stands">
        {programmeRoadSteps.map((step) => {
          const state = states ? states[step.key] : null;
          const word = state ? labels.states[state] : '';
          const link = links && !checking ? links[step.key] : undefined;
          return (
            <li
              key={step.key}
              data-state={state === 'done' || state === 'now' ? state : 'grey'}
              data-shape={state ?? 'later'}
              aria-current={state === 'now' ? 'step' : undefined}
            >
              <span className="mr-stage-shape" aria-hidden="true" />
              {link ? (
                <button
                  type="button"
                  className="mr-stage-name text-link"
                  onClick={link.open}
                  aria-label={v18ProgrammeRoomWords.stageLinkName(step.label, word, link.view)}
                >
                  {step.label}
                </button>
              ) : step.key === 'invite' && onInvite && !checking ? (
                <>
                  <span className="sr-only">
                    {step.label}, {word}
                  </span>
                  <button
                    type="button"
                    className="mr-stage-name text-link"
                    onClick={onInvite}
                    aria-label={`${step.label}: Open Participants`}
                  >
                    {step.label}
                  </button>
                </>
              ) : (
                <>
                  <span className="mr-stage-name" aria-hidden="true">
                    {step.label}
                  </span>
                  <span className="sr-only">
                    {step.label}
                    {word ? `, ${word}` : ''}
                  </span>
                </>
              )}
              <span className="mr-stage-state" aria-hidden="true">
                {word}
              </span>
            </li>
          );
        })}
      </ol>
      {checking ? (
        <p className="mr-stage-line">
          <span role="status">Checking where this programme stands…</span>
        </p>
      ) : null}
    </div>
  );
}
