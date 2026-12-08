// What one programme's own reads say, as a group on the Organising list and as the one next step on its card (owner,
// 6 Dec 2026). Pure: it reads nothing and estimates nothing. It builds on the Programme Room's own rules
// (`programmeRoadStates`, `programmeDecisions`, `programmeNextStep`, `boardingCounts`), so a card says what the room
// would say. A programme whose reads have not arrived, or failed, is "unchecked": no group claim, no stage and no step.
// The six stages are `programmeStageLine`'s reading; a filled stage with no record is an "Earlier stage", never Done. No
// money and no participant detail is drawn.
import {
  boardingLine,
  programmeDecisions,
  type ApplicationCounts,
  type BoardingCounts,
  type DecisionTarget,
  type ProgrammeDecision,
  type ProgrammeGlanceSource,
} from '../../../lib/programme-room';
import { programmeStageLine, type StageSegment } from '../../../lib/programme-stages';
import { formatUtcDay } from '../../../lib/ux/format';
import { v18OrganisingWords as words } from '../../../lib/ux/account-v18-words';

/** The reads one programme card is built from: the participants counts, the projection where on, the page counts where on. */
export type OrganisingReads = {
  counts: BoardingCounts;
  /** Null where the projections are off for this programme. */
  projection: ProgrammeGlanceSource | null;
  /** Null where public pages are off for this programme. */
  applications: ApplicationCounts | null;
};
export type OrganisingGroup = 'needs' | 'onTrack' | 'finished' | 'unchecked';
export type Dot = StageSegment;
export type OrganisingNext = {
  /** Title Case button words. */
  button: string;
  /** The room view the button leads to, as the `#<programme id>-<view>` hash names it; null opens the programme as it is. */
  target: DecisionTarget | null;
};
export type OrganisingStanding = {
  group: OrganisingGroup;
  /** The six stages; empty where there is nothing to draw (checking, and archived with no reads). */
  dots: Dot[];
  /** "Stage 2 of 6: Invite". Null where no stage is known. */
  stage: string | null;
  /** What the records say. Null while unchecked. */
  line: string | null;
  next: OrganisingNext | null;
  /** The cause of the next step, in words, only where the decision names one. Null draws no Why line. */
  why: string | null;
  /** The programme's own dates, as "12 Jul 2027 to 16 Jul 2027", when the projection records them. */
  dates: string | null;
};

export const checking: OrganisingStanding = {
  group: 'unchecked',
  dots: [],
  stage: null,
  line: null,
  next: null,
  why: null,
  dates: null,
};

const utcDay = (value: Date | string) => new Date(value).toISOString().slice(0, 10);

function datesOf(projection: ProgrammeGlanceSource | null): string | null {
  const context = projection?.context;
  if (!context || !context.startsAt || !context.endsAt) return null;
  const from = formatUtcDay(context.startsAt);
  const to = formatUtcDay(context.endsAt);
  return from && to ? words.datesRange(from, to) : null;
}

/** Why a decision asks for the owner, from its own cause. The boarding decision asks only where no invitation is recorded. */
function causeOf(key: ProgrammeDecision['key']): string | null {
  if (key === 'applications') return words.causes.applications;
  if (key === 'overlaps') return words.causes.overlaps;
  if (key === 'review') return words.causes.review;
  if (key === 'boarding') return words.causes.noInvitations;
  return null;
}

/** A line for a programme that needs nothing: counts out of the records, never a guess. */
function calmLine(reads: OrganisingReads): string {
  const parts: string[] = [];
  if (reads.counts.complete) parts.push(words.registeredCount(reads.counts.registered));
  const agenda = reads.projection?.agenda.filter((a) => a.status !== 'CANCELLED') ?? [];
  if (agenda.length > 0)
    parts.push(
      words.activitiesScheduled(agenda.filter((a) => a.scheduled === true).length, agenda.length),
    );
  return parts.length > 0 ? parts.join(' · ') : boardingLine(reads.counts);
}

/**
 * Where one programme stands. `archived` is the programme's own flag and is enough to put it under Finished, with or
 * without reads. Otherwise Finished is a recorded end day before today (UTC); with no dates a programme is never
 * called finished.
 */
export function organisingStanding(
  reads: OrganisingReads | null,
  today: Date,
  archived = false,
): OrganisingStanding {
  if (!reads) {
    return archived
      ? {
          group: 'finished',
          dots: [],
          stage: null,
          line: words.archived,
          next: { button: words.open, target: null },
          why: null,
          dates: null,
        }
      : checking;
  }
  const dates = datesOf(reads.projection);
  const end = reads.projection?.context?.endsAt;
  const ended = !!end && Number.isFinite(Date.parse(end)) && utcDay(end) < utcDay(today);
  const line = programmeStageLine(reads.counts, reads.projection, today, archived || ended);
  const dots = line?.stages ?? [];
  const stage = line?.text ?? null;
  if (archived || ended) {
    return {
      group: 'finished',
      dots,
      stage,
      line: archived ? words.archived : words.endedOn(formatUtcDay(end!)),
      next: { button: words.open, target: null },
      why: null,
      dates,
    };
  }
  const decisions = programmeDecisions(reads.counts, reads.projection, reads.applications);
  const noInvitations = reads.counts.complete && reads.counts.invitations === 0;
  // Needs you: applications waiting, plan overlaps, activities to review, or no invitation sent yet. The boarding
  // decision alone (waiting for people to register) and readiness are not something the programme asks of the organiser.
  const asks = decisions.filter(
    (decision) =>
      decision.key === 'applications' ||
      decision.key === 'overlaps' ||
      decision.key === 'review' ||
      (decision.key === 'boarding' && noInvitations),
  );
  const first = asks[0];
  if (first)
    return {
      group: 'needs',
      dots,
      stage,
      line: first.title,
      next: { button: first.action, target: first.target },
      why: causeOf(first.key),
      dates,
    };
  return {
    group: 'onTrack',
    dots,
    stage,
    line: calmLine(reads),
    next: { button: words.open, target: null },
    why: null,
    dates,
  };
}

/**
 * Where a next step leads. The earlier room names the view by its own `#<programme id>-<view>` hash. The organising room
 * opens on the stage of the first thing that asks the owner by itself (lib/programme-stages.ts `landingStage`), so its
 * button leads to the plain programme address and never repeats the address of a stage segment.
 */
export function nextHref(
  href: string,
  programmeId: string,
  target: DecisionTarget | null,
  roomV2 = false,
  /** The stage the card stands at, for the organising room's address where the step names no view of its own. */
  current: string | null = null,
): string {
  if (roomV2 && programmeId) {
    // The organising room opens exactly this programme (its id leads the hash) at the stage of the next step, else at the
    // stage the card stands at. A step toward applications or invitations names the stage that holds them.
    const stage = target ? stageOfDecision[target] : current;
    return `${href}#${programmeId}${stage ? `-${stage}` : ''}`;
  }
  if (!target || roomV2) return href;
  return `${href}#${programmeId}-${target}`;
}
/** The organising room's stage that holds what a decision asks for. */
const stageOfDecision: Record<DecisionTarget, string> = {
  page: 'register',
  people: 'invite',
  plan: 'plan',
};

/**
 * The one line over the groups: how many programmes need the owner, are on track and have finished, and how many are
 * still being checked. Programmes not checked are counted only as being checked, never as needing nothing; where some are
 * unchecked and none is known to need the owner, the line does not say that nothing does. Empty with no programme.
 */
export function summaryOf(
  groups: readonly { group: OrganisingGroup; entries: { length: number } }[],
): string {
  const count = (group: OrganisingGroup) =>
    groups.find((g) => g.group === group)?.entries.length ?? 0;
  const [needs, onTrack, finished, unchecked] = [
    count('needs'),
    count('onTrack'),
    count('finished'),
    count('unchecked'),
  ];
  if (needs + onTrack + finished + unchecked === 0) return '';
  const parts: string[] = [];
  if (needs > 0) parts.push(words.summary.needs(needs));
  else if (unchecked === 0) parts.push(words.summary.nothingNeeds);
  if (onTrack > 0) parts.push(words.summary.onTrack(onTrack));
  if (finished > 0) parts.push(words.summary.finished(finished));
  if (unchecked > 0) parts.push(words.summary.beingChecked(unchecked));
  return parts.join(' · ');
}
