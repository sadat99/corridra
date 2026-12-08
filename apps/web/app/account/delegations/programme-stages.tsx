'use client';
// The organising room by stage (owner boards J16 and J17, 8 Dec 2026): the one thin six-segment line that is also the
// stage navigation, the Next Step card of the stage being viewed, the count tiles at the head of Invite, Register and
// Report, and the stage's panels. A stage is a view: only the one being viewed is shown, a stage opens the first time it
// is chosen and stays mounted, so anything typed in it is still there when the person comes back.
import { useEffect, useRef, type ReactNode } from 'react';
import { OrganisingStageLine } from '../../../components/ux/organising-stage-line';
import type { ProgrammeGlanceSource } from '../../../lib/programme-room';
import {
  checkingStages,
  roomStages,
  unreadStages,
  type ProgrammeStageLine,
  type RoomStageKey,
  type StageNext,
  type StageTile,
} from '../../../lib/programme-stages';
import { v18OrganisingWords as words } from '../../../lib/ux/account-v18-words';
import type { ParticipantScope } from './participant-client';
import { useProgrammeGlance } from './programme-projections';

/** A projection as the room heard it, with the moment it stops being valid. */
export type HeardProjection = ProgrammeGlanceSource & { expiresAt: string };

/**
 * Reads the programme projection for the stage line (the agenda's own times mark Run and Report) and hands it to the room.
 * It draws nothing. The read starts once its anchor is on screen and stops when the page is hidden, as the glance's did.
 * A read that has answered, or has had data before, is passed on, so an expired projection is dropped, never kept.
 */
export function ProjectionReader({
  scope,
  onProjection,
  onAnswered,
}: {
  scope: ParticipantScope;
  onProjection: (projection: HeardProjection | null) => void;
  onAnswered: () => void;
}) {
  const { subject, issuer, workspaceId, programmeId } = scope;
  const { host, data, notice } = useProgrammeGlance(
    { subject, issuer },
    workspaceId ?? '',
    programmeId ?? '',
  );
  const answered = data !== null || notice !== '';
  const had = useRef(false);
  useEffect(() => {
    if (data) had.current = true;
    if (answered || had.current) onProjection(data);
    if (answered) onAnswered();
  }, [answered, data, onProjection, onAnswered]);
  return <span ref={host} aria-hidden="true" />;
}

export type RoomStagesProps = {
  programmeId: string;
  name: string;
  /** The reading of where the programme stands; null while the reads are checking or did not answer. */
  line: ProgrammeStageLine | null;
  checking: boolean;
  busy: boolean;
  /** The stage being viewed; null until the room has landed on one. */
  viewed: RoomStageKey | null;
  /** The stages the person has opened: drawn, and kept mounted. */
  opened: ReadonlySet<RoomStageKey>;
  /** A stage's panels, or nothing where none of its panels is on. */
  stages: Partial<Record<RoomStageKey, ReactNode>>;
  next: StageNext;
  /** What a read that gave no counts said, with Try Again; drawn in the Next Step card. */
  failed?: ReactNode;
  tiles: StageTile[];
  onChoose: (key: RoomStageKey) => void;
  onNext: () => void;
};

export function RoomStages({
  programmeId,
  name,
  line,
  checking,
  busy,
  viewed,
  opened,
  stages,
  next,
  failed,
  tiles,
  onChoose,
  onNext,
}: RoomStagesProps) {
  const links = Object.fromEntries(
    roomStages
      .filter((stage) => stages[stage.key])
      .map((stage) => [stage.key, { view: stage.label, open: () => onChoose(stage.key) }]),
  );
  const nowLabel = line ? roomStages[line.now - 1]?.label : undefined;
  const viewing = roomStages.find((stage) => stage.key === viewed);
  // The line names the stage being viewed; where the programme is at another one, it says which.
  const text = !viewing
    ? line?.text
    : !line || viewing.number === line.now
      ? words.stageOf(viewing.number, roomStages.length, viewing.label)
      : `${words.stageOf(viewing.number, roomStages.length, viewing.label)} · ${words.stageNowIs(nowLabel ?? '')}`;
  return (
    <>
      <div className="room-stage room-stage--timeline" aria-busy={busy ? true : undefined}>
        <nav aria-label={words.stagesLabelFor(name)}>
          <OrganisingStageLine
            stages={line?.stages ?? (checking ? checkingStages : unreadStages)}
            links={links}
            viewed={viewed}
            controls={(key) => (opened.has(key) ? `${programmeId}-${key}` : undefined)}
            checking={checking}
            text={text}
          />
        </nav>
      </div>
      {viewed ? (
        <section className="room-next" aria-label={words.stageNext.eyebrow}>
          <span className="room-next-words">
            <small>{words.stageNext.eyebrow}</small>
            <b id={`${programmeId}-next-title`} tabIndex={-1}>
              {next.title}
            </b>
            <span>{next.line}</span>
            {failed}
          </span>
          {next.action ? (
            <span className="room-next-actions">
              <button type="button" className="button" onClick={onNext}>
                {next.action.label}
              </button>
            </span>
          ) : null}
        </section>
      ) : null}
      {viewed && tiles.length > 0 ? (
        <dl className="programme-tiles programme-stage-tiles">
          {tiles.map((tile) => (
            <div key={tile.key} data-known={tile.known ? undefined : 'false'}>
              <dt>{tile.label}</dt>
              <dd>{tile.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {roomStages.map((stage) =>
        opened.has(stage.key) && stages[stage.key] ? (
          <section
            key={stage.key}
            id={`${programmeId}-${stage.key}`}
            aria-label={stage.label}
            hidden={viewed !== stage.key}
          >
            <h4
              id={`${programmeId}-${stage.key}-title`}
              className="room-group-title sr-only"
              tabIndex={-1}
            >
              {stage.label}
            </h4>
            <div className="room-stage-body">{stages[stage.key]}</div>
          </section>
        ) : null,
      )}
    </>
  );
}
