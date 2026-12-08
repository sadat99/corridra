// The one thin six-segment line of a programme's stages (owner, 8 Dec 2026): on the Organising list card and in the
// programme room. It draws the Programme Room's own markup and classes (stage-bar-row.css) and nothing new in look; the
// organising overrides sit in organising-stage-line.css. A segment is a shape and a word: the state is spoken for every
// segment ("Invite, Now"), never by colour alone, and "Earlier stage" stands where a filled segment has no record.
import Link from 'next/link';
import type { ProgrammeStepKey } from '../../lib/programme-room';
import { stageWord, type StageSegment } from '../../lib/programme-stages';
import { v18ProgrammeRoomWords } from '../../lib/ux/account-v18-words';
import '../mr/stage-bar-row.css';
import './organising-stage-line.css';

/** Where a segment leads: in the room a button that opens the stage, on a list card a link to the room at that stage. */
export type StageLineLink = { view: string } & ({ open: () => void } | { href: string });

export function OrganisingStageLine({
  stages,
  label,
  className = '',
  compact = false,
  checking = false,
  presentational = false,
  links,
  viewed,
  controls,
  text,
}: {
  /** The six segments from `programmeStageLine`. */
  stages: readonly StageSegment[];
  /** The group's accessible name, e.g. "Stages of Programme 1". Left out where a navigation names the stages. */
  label?: string;
  className?: string;
  /** Segments only, no names (a finished programme's card). */
  compact?: boolean;
  /** Before the first read answers: six grey segments, said once as checking. Names no state. */
  checking?: boolean;
  /** Six plain stages in a group, not six list items: the cards are the list there. */
  presentational?: boolean;
  /** The room: each stage that has a view is a button. */
  links?: Partial<Record<ProgrammeStepKey, StageLineLink>>;
  /** The stage being viewed: its button is the current page, whichever stage the programme is at. */
  viewed?: ProgrammeStepKey | null;
  /** The ids of the section a stage's button controls, once it is drawn. */
  controls?: (key: ProgrammeStepKey) => string | undefined;
  /** The line "Stage 2 of 6: Invite", shown under 48rem where the names are not. */
  text?: string;
}) {
  return (
    <div
      className={`mr-stage-wrap org-stage-line ${className}`.trim()}
      data-variant="row"
      data-compact={compact ? 'true' : 'false'}
    >
      <ol
        className="mr-stage"
        aria-label={label}
        aria-hidden={checking ? true : undefined}
        role={presentational ? 'group' : undefined}
      >
        {stages.map((stage) => {
          const state = checking ? 'later' : stage.state;
          const word = stageWord({ state, recorded: stage.recorded });
          const link = checking ? undefined : links?.[stage.key];
          const shape = <i className="mr-stage-shape" aria-hidden="true" />;
          return (
            <li
              key={stage.key}
              data-shape={state}
              role={presentational ? 'presentation' : undefined}
              aria-current={
                !presentational && viewed === undefined && state === 'now' ? 'step' : undefined
              }
            >
              {link ? (
                'href' in link ? (
                  <Link
                    prefetch={false}
                    className="mr-stage-control"
                    href={link.href}
                    aria-label={v18ProgrammeRoomWords.stageLinkName(stage.label, word, link.view)}
                  >
                    {shape}
                    <span className="mr-stage-name" aria-hidden="true">
                      {stage.label}
                    </span>
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="mr-stage-control"
                    onClick={link.open}
                    aria-current={viewed === stage.key ? 'page' : undefined}
                    aria-controls={controls?.(stage.key)}
                    aria-label={v18ProgrammeRoomWords.stageLinkName(stage.label, word, link.view)}
                  >
                    {shape}
                    <span className="mr-stage-name" aria-hidden="true">
                      {stage.label}
                    </span>
                  </button>
                )
              ) : (
                <>
                  {shape}
                  <span className="mr-stage-name" aria-hidden="true">
                    {stage.label}
                  </span>
                  <span className="sr-only">
                    {stage.label}, {word}
                  </span>
                </>
              )}
            </li>
          );
        })}
      </ol>
      {checking ? (
        <p className="mr-stage-line">
          <span role="status">{v18ProgrammeRoomWords.stageChecking}</span>
        </p>
      ) : text ? (
        <p className="mr-stage-line org-stage-text" lang="en">
          {text}
        </p>
      ) : null}
    </div>
  );
}
