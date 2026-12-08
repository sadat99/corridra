// Where a programme stands, as the one six-segment line (owner, 8 Dec 2026). Pure: it reads nothing, never reads the
// clock (the caller passes `now`) and estimates nothing. Set up, Invite, Register and Plan the days come from the
// programme room's own reading (`programmeRoadStates`). Run starts at the first scheduled activity and Report after the
// last one ends; with no activity times the programme's own recorded dates stand in, on the UTC day, as the Finished
// group does. Report is never "done": nothing records that a report was finished. A stage drawn filled before the current
// one is spoken "Done" only where a record shows it; otherwise "Earlier stage". "Not tracked yet" is never said here.
import {
  planIsDone,
  programmeRoadStates,
  programmeRoadSteps,
  type BoardingCounts,
  type ProgrammeGlanceSource,
  type ProgrammeStepKey,
} from './programme-room';
import { v18OrganisingWords as words } from './ux/account-v18-words';

export type StageState = 'done' | 'now' | 'later';
export type StageSegment = {
  key: ProgrammeStepKey;
  label: string;
  state: StageState;
  /** True where a record shows the stage happened. A filled segment without one is spoken "Earlier stage". */
  recorded: boolean;
};
export type ProgrammeStageLine = {
  stages: StageSegment[];
  /** The current stage, 1 to 6. */
  now: number;
  /** "Stage 4 of 6: Plan the days". */
  text: string;
};

const total = programmeRoadSteps.length;
const utcDay = (value: Date | string) => new Date(value).toISOString().slice(0, 10);
const instant = (value: string | null | undefined) => {
  const at = value ? Date.parse(value) : Number.NaN;
  return Number.isFinite(at) ? at : null;
};

/** The word a segment is spoken with: Done only where recorded, Earlier stage where filled without a record. */
export function stageWord(segment: Pick<StageSegment, 'state' | 'recorded'>): string {
  if (segment.state === 'now') return words.stageStates.now;
  if (segment.state === 'later') return words.stageStates.later;
  return segment.recorded ? words.stageStates.done : words.stageStates.earlier;
}

type Timing = { started: boolean; ended: boolean; endedOnActivities: boolean };

/** Run and Report from the activities' own times, else from the programme's recorded dates (UTC day). */
function timingOf(projection: ProgrammeGlanceSource, now: Date): Timing {
  const scheduled = projection.agenda.filter(
    (a) => a.status !== 'CANCELLED' && a.scheduled === true,
  );
  const starts = scheduled
    .map((a) => instant(a.startsAt))
    .filter((at): at is number => at !== null);
  const ends = scheduled.map((a) => instant(a.endsAt));
  if (starts.length > 0 || ends.some((at) => at !== null)) {
    const allEnded = ends.every((at) => at !== null);
    const lastEnd = allEnded ? Math.max(...(ends as number[])) : null;
    const endedOnActivities = lastEnd !== null && lastEnd < now.getTime();
    return {
      started: starts.length > 0 && Math.min(...starts) <= now.getTime(),
      ended: endedOnActivities,
      endedOnActivities,
    };
  }
  const context = projection.context;
  const start = instant(context?.startsAt);
  const end = instant(context?.endsAt);
  return {
    started: start !== null && utcDay(new Date(start)) <= utcDay(now),
    ended: end !== null && utcDay(new Date(end)) < utcDay(now),
    endedOnActivities: false,
  };
}

/**
 * The six segments and the current stage, or null while the counts are not read (the caller draws "checking", never a
 * guess). `projection` is null where the projections are off or unread: Run and Report are then never reached from
 * nothing. An archived programme stands at Report, which its own flag records.
 */
export function programmeStageLine(
  counts: BoardingCounts | null,
  projection: ProgrammeGlanceSource | null,
  now: Date,
  archived = false,
): ProgrammeStageLine | null {
  if (!counts) return null;
  const road = programmeRoadStates(counts, projection);
  const timing = projection ? timingOf(projection, now) : null;
  const liveScheduled = projection
    ? projection.agenda.filter((a) => a.status !== 'CANCELLED' && a.scheduled === true).length
    : 0;
  const planned = projection ? planIsDone(projection.agenda) : false;
  let at: number;
  if (archived || timing?.ended) at = 5;
  else if (timing?.started) at = 4;
  else if (liveScheduled > 0) at = 3;
  else {
    const boarding = programmeRoadSteps.findIndex(
      (step, index) => index >= 1 && index <= 2 && road[step.key] !== 'done',
    );
    at = boarding >= 0 ? boarding : 3;
  }
  const recorded: Record<ProgrammeStepKey, boolean> = {
    setup: true,
    invite: road.invite === 'done',
    register: road.register === 'done',
    plan: planned,
    run: timing?.endedOnActivities === true,
    report: false,
  };
  const stages = programmeRoadSteps.map<StageSegment>((step, index) => ({
    key: step.key,
    label: step.label,
    state: index < at ? 'done' : index === at ? 'now' : 'later',
    recorded: recorded[step.key],
  }));
  return { stages, now: at + 1, text: words.stageOf(at + 1, total, stages[at]!.label) };
}

/** The six segments before any read has answered: all grey, nothing recorded, nothing claimed. */
export const checkingStages: readonly StageSegment[] = programmeRoadSteps.map((step) => ({
  key: step.key,
  label: step.label,
  state: 'later',
  recorded: false,
}));

/** The programme exists but its reads did not answer: Set up is the one stage the programme itself shows, and no stage is current. */
export const unreadStages: readonly StageSegment[] = checkingStages.map((stage) =>
  stage.key === 'setup' ? { ...stage, state: 'done', recorded: true } : stage,
);
