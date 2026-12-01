// Plain labels for stored mission codes (CQ-32, D15). The stored values never change; only what a person reads does.
import { missionTransitions } from '@corridra/domain/missions';
import type { ChipTone } from '../../../../lib/ux/customer-road';
import type { RoadRecords } from '../../../../components/mr/road-status';

const stages: Record<string, string> = {
  DRAFT: 'Received, waiting for review',
  QUALIFICATION: 'Qualifying',
  ACTIVE: 'Active',
  TARGETING: 'Finding companies',
  OUTREACH: 'Introductions',
  MEETINGS: 'Meetings',
  FOLLOW_UP: 'Follow-up',
  COMMERCIAL_PIPELINE: 'Commercial follow-through',
  ON_HOLD: 'Paused',
  CANCELLED: 'Cancelled',
  CLOSED: 'Closed',
};

export function stageLabel(status: string) {
  return stages[status] ?? plainCode(status);
}

/** Chip for a mission: closed work is done or stopped, new and paused work waits, the rest is active. */
export function stageChip(status: string, overdue = false): { label: string; tone: ChipTone } {
  const label = stageLabel(status) + (overdue ? ', overdue' : '');
  if (status === 'CLOSED') return { label, tone: 'done' };
  if (status === 'CANCELLED') return { label, tone: 'stopped' };
  if (status === 'DRAFT' || status === 'ON_HOLD' || overdue) return { label, tone: 'waiting' };
  return { label, tone: 'active' };
}

const actions: Record<string, string> = {
  assign: 'Owner and next action updated',
  qualify: 'Qualification started',
  activate: 'Mission activated',
  targeting: 'Company search started',
  outreach: 'Introductions started',
  meetings: 'Meetings started',
  followup: 'Follow-up started',
  pipeline: 'Commercial follow-through started',
  close: 'Mission closed',
  pause: 'Mission paused',
  resume: 'Mission resumed',
  cancel: 'Mission cancelled',
  bulk_assign: 'Owner changed in a team assignment',
  next_action: 'Next action changed',
  service_target: 'Commitment set',
};

export function actionLabel(action: string) {
  return actions[action] ?? plainCode(action);
}

/**
 * Trust label for where a request came from (D17 labels only). A customer's own request is
 * Self-declared until evidence is reviewed.
 */
export function sourceLabel(sourceKind: string, claimStatus: string) {
  const claim = claimStatus.toLowerCase();
  if (claim === 'verified') return 'Verified';
  if (claim === 'under_review' || claim === 'evidence_available') return 'Evidence available';
  if (sourceKind === 'self_declaration' || claim === 'self_declared') return 'Self-declared';
  return 'Self-declared';
}

/** "COMMERCIAL_PIPELINE" reads "Commercial pipeline". */
export function plainCode(code: string) {
  const words = code.replaceAll('_', ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function isOverdue(dueAt: string | null | undefined, status: string) {
  return (
    !!dueAt && new Date(dueAt).getTime() < Date.now() && !['CANCELLED', 'CLOSED'].includes(status)
  );
}

/** Days without any recorded change before an open mission is called stale. */
export const staleAfterDays = 7;

/**
 * An open mission nobody has touched for `staleAfterDays`. `updatedAt` is the mission row's own change
 * stamp, which every command moves. A paused mission waits on purpose, so it is never stale.
 */
export function isStale(updatedAt: string | null | undefined, status: string, now = Date.now()) {
  if (!updatedAt || ['CANCELLED', 'CLOSED', 'ON_HOLD'].includes(status)) return false;
  const time = new Date(updatedAt).getTime();
  return !Number.isNaN(time) && now - time >= staleAfterDays * 86_400_000;
}

/** Whole days since the last change. */
export function quietDays(updatedAt: string, now = Date.now()) {
  return Math.max(0, Math.floor((now - new Date(updatedAt).getTime()) / 86_400_000));
}

/**
 * "Last changed 37 days ago": how long the mission has been quiet. It is read from the last change, not the due
 * date, so it never reads as a second count of days late beside Today's "N days late".
 */
export function quietLabel(updatedAt: string, now = Date.now()) {
  const days = quietDays(updatedAt, now);
  return `Last changed ${days} ${days === 1 ? 'day' : 'days'} ago`;
}

type HandoverSource = {
  reason: string;
  created_at: string;
  actor_id?: string;
  action?: string;
  details: { ownerId?: string; previousOwnerId?: string };
};

/**
 * The latest change of owner, read from the append-only command history (newest first). The reason the
 * person gave for that command is the hand-over note. Returns null while the owner never changed.
 * Rows that name no owner (a commitment or a next-action change, ADR-094) are passed over, and a bulk
 * assignment names the owner before it, so it is a hand-over even as the mission's first recorded command.
 */
export function latestHandover<T extends HandoverSource>(history: T[]) {
  const owned = history.filter((h) => h.details?.ownerId);
  for (let i = 0; i < owned.length; i += 1) {
    const next = owned[i];
    const toOwnerId = next.details.ownerId!;
    const fromOwnerId =
      next.action === 'bulk_assign' ? next.details.previousOwnerId : owned[i + 1]?.details.ownerId;
    if (fromOwnerId && fromOwnerId !== toOwnerId) return { entry: next, fromOwnerId, toOwnerId };
  }
  return null;
}

/** Address of the mission page; the workspace is kept so a person with several workspaces lands in the right one. */
export function missionHref(missionId: string, tenant: string) {
  return `/operator/missions/${missionId}?workspace=${encodeURIComponent(tenant)}`;
}

// Team desk v4.1, units D6 and D7 (behind CORRIDRA_UX_TEAM_DESK_V41). The one step a stage offers next, the
// fields each mission action asks for, and one line saying what the change does and what the customer will
// then read. The commands, their names and their payloads are the ones the server already accepts.
export type MissionStep = { action: string; label: string; lead: string };

const steps: Record<string, MissionStep> = {
  DRAFT: {
    action: 'qualify',
    label: 'Begin Qualification',
    lead: 'Read the request, then begin qualification.',
  },
  QUALIFICATION: {
    action: 'activate',
    label: 'Activate Mission',
    lead: 'When the requirement is checked, activate the mission.',
  },
  ACTIVE: {
    action: 'targeting',
    label: 'Begin Finding Companies',
    lead: 'Start choosing which companies to approach.',
  },
  TARGETING: {
    action: 'outreach',
    label: 'Begin Introductions',
    lead: 'When the shortlist is ready, begin introductions.',
  },
  OUTREACH: {
    action: 'meetings',
    label: 'Begin Meetings',
    lead: 'When a company agrees to talk, begin meetings.',
  },
  MEETINGS: {
    action: 'followup',
    label: 'Begin Follow-Up',
    lead: 'When the meetings are held, begin follow-up.',
  },
  FOLLOW_UP: {
    action: 'pipeline',
    label: 'Begin Commercial Follow-Through',
    lead: 'When a commercial step opens, begin commercial follow-through.',
  },
  COMMERCIAL_PIPELINE: {
    action: 'close',
    label: 'Close Mission',
    lead: 'When the work is resolved, close the mission.',
  },
  ON_HOLD: {
    action: 'resume',
    label: 'Resume Mission',
    lead: 'This mission is paused. Resume it when work can continue.',
  },
};

/** The one step this stage offers next, or null when the mission is closed or cancelled. */
export function nextStep(status: string): MissionStep | null {
  return steps[status] ?? null;
}

/** What the Next step card says when the person's role cannot change the mission. */
export const readOnlyReason =
  'Your role can read this mission. An owner, admin or operator makes changes.';

const stageKeeping = ['pause', 'resume', 'cancel'];

export type NextSteps = {
  /** The ordinary next step of this stage, or null when the mission is closed or cancelled. */
  primary: MissionStep | null;
  /** Other commands this stage allows, from the domain transition map (never forced, never invented). */
  alternatives: { action: string; label: string }[];
  /** Why the primary step cannot be used now, or null when it can. */
  disabledReason: string | null;
};

/**
 * One primary next step plus the alternatives the same stage allows, both read from `missionTransitions`
 * (the map `MissionService.command` is tested against). `disabledReason` is words, not a hidden control.
 */
export function nextSteps(status: string, facts: { canManage: boolean }): NextSteps {
  const allowed = missionTransitions[status] ?? [];
  const primary = steps[status] && allowed.includes(steps[status].action) ? steps[status] : null;
  return {
    primary,
    // Only the commands that leave the stage where it is (pause, resume, cancel) are offered beside the step. The
    // other stage commands are in the map because the service accepts them, but the database adds its own rules
    // (an approved introduction, commercial authority and a qualified opportunity), and the room does not know
    // those facts. Offering them would lead to a refusal, so the room keeps to the one ordinary next step.
    alternatives: allowed
      .filter((action) => action !== primary?.action && stageKeeping.includes(action))
      .map((action) => ({ action, label: actionTitle(action) })),
    disabledReason: primary && !facts.canManage ? readOnlyReason : null,
  };
}

/** What the Next step card says when no step is waiting. */
export function restingLine(status: string) {
  return status === 'CANCELLED'
    ? 'This mission was cancelled. No step is waiting.'
    : status === 'CLOSED'
      ? 'This mission is closed. No step is waiting.'
      : 'No step is recorded for this stage.';
}

const pausable = [
  'QUALIFICATION',
  'ACTIVE',
  'TARGETING',
  'OUTREACH',
  'MEETINGS',
  'FOLLOW_UP',
  'COMMERCIAL_PIPELINE',
];
export const canPause = (status: string) => pausable.includes(status);

/**
 * The records the room's stage bar reads for Compare and Decide (operator v3, OV3-18). Compare is lit only when a
 * reviewed report that was not withdrawn exists for this mission, read from the delivery list the Delivery tab uses.
 * Decide is never lit here: no decision record is readable by staff yet, so it reads "Not tracked yet" (owner, 30 Nov
 * 2026). The bar itself is the one the customer's Road uses, so the same status and records light the same steps.
 */
export function roomRecords(
  publications: { mission_id: string; revoked: boolean }[] | null | undefined,
  missionId: string,
): RoadRecords {
  return {
    compare: !!publications?.some((p) => p.mission_id === missionId && !p.revoked),
    decide: false,
  };
}

const actionTitles: Record<string, string> = {
  assign: 'Update Mission Details',
  pause: 'Pause Mission',
  cancel: 'Cancel Mission',
};

/** The words on the button that opens an action and on its dialog. */
export function actionTitle(action: string) {
  return (
    actionTitles[action] ??
    Object.values(steps).find((step) => step.action === action)?.label ??
    plainCode(action)
  );
}

export const missionFields = [
  'owner',
  'nextAction',
  'dueAt',
  'marketCode',
  'targetProfile',
] as const;
export type MissionField = (typeof missionFields)[number];

const askedFor: Record<string, readonly MissionField[]> = {
  assign: missionFields,
  qualify: ['marketCode', 'targetProfile'],
  pause: [],
  cancel: [],
  close: [],
};

/**
 * The fields one action asks for. Every command still carries all of them: a field that is not asked for is
 * sent with the value the mission already holds. A value the server would refuse as too short (no next
 * action, no target profile yet) is always asked for, so no action can be sent with a gap nobody can see.
 */
export function stepFields(
  action: string,
  m: { next_action?: string | null; target_profile?: string | null },
): MissionField[] {
  const asked = new Set<MissionField>(askedFor[action] ?? ['nextAction', 'dueAt']);
  if ((m.next_action ?? '').trim().length < 3) asked.add('nextAction');
  if ((m.target_profile ?? '').trim().length < 3) asked.add('targetProfile');
  return missionFields.filter((field) => asked.has(field));
}

const resultingStage: Record<string, string> = {
  qualify: 'QUALIFICATION',
  activate: 'ACTIVE',
  targeting: 'TARGETING',
  outreach: 'OUTREACH',
  meetings: 'MEETINGS',
  followup: 'FOLLOW_UP',
  pipeline: 'COMMERCIAL_PIPELINE',
  close: 'CLOSED',
  pause: 'ON_HOLD',
  cancel: 'CANCELLED',
};

/** What a customer reads for one stage: the Road step and its line, in the words their own page uses. */
export type CustomerView = { step: string | null; words: string };

/**
 * One line for an action: what changes on the mission, and what the customer will then read. `customer` turns a
 * stage into the customer's own words (the Road), so this never states something their page does not say.
 */
export function stepStatement(
  action: string,
  status: string,
  customer: (stage: string) => CustomerView,
): { changes: string; customer: string } {
  if (action === 'assign')
    return {
      changes:
        'This updates the owner, next action, due date, market and target profile on the team record.',
      customer: 'The stage the customer sees stays the same.',
    };
  if (action === 'resume')
    return {
      changes: 'The mission returns to the stage it was paused from.',
      customer: 'The customer sees that stage again in place of the paused note.',
    };
  const stage = resultingStage[action];
  if (!stage)
    return {
      changes: 'This records a change on the mission.',
      customer: 'The stage the customer sees stays the same.',
    };
  const view = customer(stage);
  return {
    changes: `Stage now: ${stageLabel(status)}. After this: ${stageLabel(stage)}.`,
    customer: `The customer will see: ${view.step ? `${view.step}. ` : ''}${view.words}`,
  };
}

/** Decision 3: the route is shown in every action, and beginning qualification never needs one. */
export function routeLine(routeLabel: string | null | undefined, action: string) {
  const state = routeLabel ? `Route: ${routeLabel}.` : 'Route: not assigned yet.';
  return action === 'qualify' && !routeLabel
    ? `${state} You can begin qualification without a route.`
    : state;
}

/**
 * The two places of a stored route label ("BD to CN", as the mission read writes it), or null when the label is
 * not two codes. The codes are returned as stored; the page turns each into its name and mark.
 */
export function routePlaces(routeLabel: string | null | undefined): [string, string] | null {
  const match = /^\s*([A-Za-z]{2})\s+to\s+([A-Za-z]{2})\s*$/.exec(routeLabel ?? '');
  return match ? [match[1]!.toUpperCase(), match[2]!.toUpperCase()] : null;
}
