// Where a programme stands, as the one six-segment line (owner, 8 Dec 2026). Pure: it reads nothing, never reads the
// clock (the caller passes `now`) and estimates nothing. Set up, Invite, Register and Plan the days come from the
// programme room's own reading (`programmeRoadStates`). Run starts at the first scheduled activity and Report after the
// last one ends; with no activity times the programme's own recorded dates stand in, on the UTC day, as the Finished
// group does. Report is never "done": nothing records that a report was finished. A stage drawn filled before the current
// one is spoken "Done" only where a record shows it; otherwise "Earlier stage". "Not tracked yet" is never said here.
import {
  planIsDone,
  programmeDecisions,
  programmeRoadStates,
  programmeRoadSteps,
  type ApplicationCounts,
  type BoardingCounts,
  type ChecklistTerms,
  type DecisionTarget,
  type ProgrammeGlanceSource,
  type ProgrammeStepKey,
  type RoomMemberKey,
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

/**
 * Where each thing of the room is, by stage (owner board J16, 8 Dec 2026): the single table of what is where. Each stage holds
 * sections, drawn from the panels the room already holds (the old members keep their address). A section's id is `<programme id>-<key>`. Moving a thing is
 * editing one row; a stage is a view of the room, drawn one at a time.
 */
export type RoomStageKey = ProgrammeStepKey;
/** A section of a stage: one card, in the order the work is done. The key names its panel (`RoomPanels`) and its words. */
export type RoomSectionKey =
  | 'overview'
  | 'eligibility'
  | 'terms'
  | 'page'
  | 'invitations'
  | 'share'
  | 'applications'
  | 'registered'
  | 'companies'
  | 'tasks'
  | 'agenda'
  | 'reminders'
  | 'charges'
  | 'attendance'
  | 'payments'
  | 'open'
  | 'totals'
  | 'report'
  | 'results'
  | 'actions';
/** `bare`: the panel draws its own cards (title and why line), so the room adds none. */
export type RoomSection = { key: RoomSectionKey; bare?: boolean };
export const roomStages: readonly {
  key: RoomStageKey;
  number: number;
  label: string;
  members: readonly RoomMemberKey[];
  sections: readonly RoomSection[];
}[] = [
  {
    key: 'setup',
    number: 1,
    label: 'Set up',
    members: ['overview', 'eligibility', 'terms', 'page'],
    sections: [{ key: 'overview' }, { key: 'eligibility' }, { key: 'terms' }, { key: 'page' }],
  },
  {
    key: 'invite',
    number: 2,
    label: 'Invite',
    members: ['people'],
    sections: [{ key: 'invitations', bare: true }, { key: 'share' }],
  },
  {
    key: 'register',
    number: 3,
    label: 'Register',
    members: ['applications', 'companies'],
    sections: [{ key: 'applications' }, { key: 'registered', bare: true }, { key: 'companies' }],
  },
  {
    key: 'plan',
    number: 4,
    label: 'Plan the days',
    members: ['plan', 'reminders', 'agenda'],
    sections: [{ key: 'tasks' }, { key: 'agenda' }, { key: 'reminders' }, { key: 'charges' }],
  },
  {
    key: 'run',
    number: 5,
    label: 'Run',
    members: ['money'],
    sections: [{ key: 'attendance' }, { key: 'payments' }, { key: 'open' }],
  },
  {
    key: 'report',
    number: 6,
    label: 'Report',
    members: ['report', 'results'],
    sections: [
      { key: 'totals' },
      { key: 'report' },
      { key: 'results' },
      { key: 'actions', bare: true },
    ],
  },
];

/** The id of a section in the page. The programme report is `programme-report`, since `report` names the stage. */
export const sectionDomId = (programmeId: string, key: RoomSectionKey) =>
  `${programmeId}-${key === 'report' ? 'programme-report' : key}`;

/**
 * The stage an address names. A stage key names itself; every earlier view key (the five views and the sections inside
 * them) names the stage that now holds it, so an old `#<programme id>-<key>` link still lands where its thing is. `plan` and
 * `report` are both a stage and an old key, and name the same place. Null for anything else.
 */
export function stageOfAddress(view: string): RoomStageKey | null {
  return (
    roomStages.find(
      (item) =>
        item.key === view ||
        item.members.some((member) => member === view) ||
        item.sections.some((section) => section.key === view),
    )?.key ?? null
  );
}

/** Where an old member key now lives, as a section: the one an address is scrolled to. Null for a stage key or anything else. */
const sectionOfOld: Record<string, RoomSectionKey> = {
  people: 'invitations',
  money: 'payments',
};
export function sectionOfAddress(view: string): RoomSectionKey | null {
  if (roomStages.some((stage) => stage.key === view)) return null;
  if (sectionOfOld[view]) return sectionOfOld[view]!;
  for (const stage of roomStages)
    for (const section of stage.sections) if (section.key === view) return section.key;
  return null;
}

/** What the stage views read: the same reads the room already makes, each null where it is not read. */
export type StageReads = {
  counts: BoardingCounts | null;
  projection: ProgrammeGlanceSource | null;
  applications: ApplicationCounts | null;
  terms: ChecklistTerms | null;
};

/**
 * The stage the room opens on when the address names none: the stage of the first thing that asks the owner (applications
 * to answer, plan overlaps or activities to review, no invitation yet), else the stage the programme is at. Without counts
 * it is Set up.
 */
export function landingStage(reads: StageReads, now: Date, archived = false): RoomStageKey {
  // An archived programme stands at Report whatever else is open (its own flag records it).
  if (archived) return 'report';
  if (!reads.counts) return 'setup';
  const asking = programmeDecisions(reads.counts, reads.projection, reads.applications).find(
    (decision) =>
      decision.key === 'applications' ||
      decision.key === 'overlaps' ||
      decision.key === 'review' ||
      (decision.key === 'boarding' && reads.counts!.complete && reads.counts!.invitations === 0),
  );
  if (asking) {
    const to: Record<DecisionTarget, RoomStageKey> = {
      page: 'register',
      people: 'invite',
      plan: 'plan',
    };
    return asking.key === 'boarding' ? 'invite' : to[asking.target];
  }
  const line = programmeStageLine(reads.counts, reads.projection, now, archived);
  return line ? programmeRoadSteps[line.now - 1]!.key : 'setup';
}

/** The one Next Step card for the stage being viewed. `action` is where its button goes; none at Report. */
export type StageNext = {
  title: string;
  line: string;
  action:
    { kind: 'stage'; to: RoomStageKey; label: string } | { kind: 'answer'; label: string } | null;
};
const afterStage: Partial<Record<RoomStageKey, RoomStageKey>> = {
  setup: 'invite',
  invite: 'register',
  register: 'plan',
  plan: 'run',
  run: 'report',
};
export function stageNext(stage: RoomStageKey, reads: StageReads): StageNext {
  const card = words.stageNext[stage];
  const to = afterStage[stage];
  const goTo: StageNext['action'] =
    to && 'button' in card ? { kind: 'stage', to, label: card.button } : null;
  const waiting = reads.applications?.awaiting ?? null;
  if (stage !== 'register' || waiting === null)
    return { title: card.title, line: card.line, action: goTo };
  const answer = programmeDecisions(reads.counts, null, reads.applications).find(
    (decision) => decision.key === 'applications',
  );
  return {
    title: card.title,
    line: words.stageNext.waitingLine(waiting),
    action: answer ? { kind: 'answer', label: answer.action } : goTo,
  };
}

/** One count at the head of a stage. An unread figure says so (`known` false), never zero. */
export type StageTile = { key: string; label: string; value: string; known: boolean };
export function stageTiles(stage: RoomStageKey, reads: StageReads): StageTile[] {
  if (stage !== 'invite' && stage !== 'register' && stage !== 'report') return [];
  const t = words.tiles;
  const count = (key: string, label: string, value: number | null): StageTile =>
    value === null
      ? { key, label, value: t.notMeasured, known: false }
      : { key, label, value: String(value), known: true };
  const whole = reads.counts?.complete ? reads.counts : null;
  const toAnswer = count('toAnswer', t.toAnswer, reads.applications?.awaiting ?? null);
  const registered = count('registered', t.registered, whole ? whole.registered : null);
  const maximum = reads.terms ? reads.terms.maximum : undefined;
  if (stage === 'report') return [registered];
  if (stage === 'invite')
    return [
      count('invitations', t.invitations, whole ? whole.invitations : null),
      toAnswer,
      registered,
      maximum === undefined
        ? { key: 'places', label: t.places, value: t.notMeasured, known: false }
        : {
            key: 'places',
            label: t.places,
            value: maximum === null ? t.noLimit : String(maximum),
            known: true,
          },
    ];
  return [
    toAnswer,
    registered,
    maximum === undefined || maximum === null || !whole
      ? { key: 'placesTaken', label: t.placesTaken, value: t.notMeasured, known: false }
      : {
          key: 'placesTaken',
          label: t.placesTaken,
          value: `${whole.registered} of ${maximum}`,
          known: true,
        },
  ];
}
