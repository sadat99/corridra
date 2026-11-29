import { missionTransitions, terminalMissionStatuses } from '@corridra/domain/missions';
import type { AssignmentFlags, TodayAssignmentCounts } from './operator-assignment';

// The projection behind GET /api/team-today (Option D, Lane 2, S01). It stores nothing and reads nothing:
// the route hands it what the existing reads returned (the mission queue, the mission counts, the Team Today
// counts, meetings and the operations dashboard), each as "read" or "could not be read, and why", and it only
// orders and words that. A source that could not be read is shown as unavailable and its numbers are null,
// never 0. A list that was read only in part is flagged as capped and never presented as complete.

export type TodayView = 'my' | 'team' | 'business';
export const todayViews: readonly TodayView[] = ['my', 'team', 'business'];

export type UnavailableReason = 'role' | 'not_installed' | 'needs_code' | 'failed';
export type SourceName =
  'missions' | 'totals' | 'counts' | 'meetings' | 'operations' | 'assignment';
/** `not_read` is a source this view never asked for: it is neither ok nor failed. */
export type SourceState =
  { state: 'ok' } | { state: 'not_read' } | { state: 'unavailable'; reason: UnavailableReason };
/** What one existing read gave: its value, or the reason it could not be read. */
export type Read<T> = { ok: true; value: T } | { ok: false; reason: UnavailableReason };

export type MissionRow = {
  id: string;
  status: string;
  version: number;
  owner_id: string;
  next_action: string | null;
  due_at: string | null;
  brief?: { company?: string; objective?: string } | null;
  route_label?: string | null;
};
export type MissionRead = {
  role?: string;
  missions: MissionRow[];
  total: number;
  owners: { user_id: string; name: string; role?: string }[];
  offset: number;
};
/** MissionService.counts: exact totals for the whole queue, in one count-only read. */
export type MissionTotals = {
  actorId?: string | null;
  open: number;
  overdue: number;
  held: number;
  unassigned: number;
};
export type CountsRead = {
  acceptedQuotesNotStarted: number;
  serviceRequestsToQuote: number;
  repliesToReview: number;
  /** The exact server count of scheduled meetings in the next seven days (getTeamToday). */
  meetingsNextSevenDays?: number;
  unavailable?: string[];
};
type MeetingRow = {
  id: string;
  title: string;
  status: string;
  starts_at: string | null;
  due_at: string;
  owner_id?: string | null;
};
type FollowUpRow = {
  id: string;
  status: string;
  due_at: string;
  next_action: string;
  owner_id?: string | null;
};
/** One page of MeetingService.workspace (50 rows, ascending by time, each list with its own cursor). */
export type MeetingPage = {
  meetings: MeetingRow[];
  next?: string | null;
  followups: FollowUpRow[];
  followupsNext?: string | null;
};
/** What the view lists from meetings: only what a bounded walk found, with the walk's honest end. */
export type MeetingsRead = {
  meetings: MeetingRow[];
  followups: FollowUpRow[];
  /** True when the walk stopped before the list reached the part Today shows: more may exist. */
  capped: { meetings: boolean; followups: boolean };
};
export type OperationsRead = { summary: Record<string, number | string | null> };
/**
 * The team assignment module (ADR-094): the count-only Today counts (team view) and the flags of the missions read.
 * Each is null when the module is not installed, which is shown as "not installed", never as 0 or false.
 */
export type AssignmentRead = {
  counts: TodayAssignmentCounts | null;
  flags: AssignmentFlags[] | null;
};

export type TodayItem = {
  kind: 'mission' | 'meeting' | 'followup' | 'queue';
  recordId: string;
  reference: string | null;
  title: string;
  status: string;
  ownerDisplay: string | null;
  dueAt: string | null;
  nextAction: string | null;
  reason: string;
  flags: {
    overdue: boolean;
    held: boolean;
    unassigned: boolean;
    /** From the assignment module (ADR-094); null while it is not installed or was not read. */
    placeholder: boolean | null;
    targetBreached: boolean | null;
    /** The customer withdrew the request behind this mission (count-only read, no detail); null when not known. */
    withdrawalRequested?: boolean | null;
  };
  /** True when this item could not be limited to the person (a team-wide queue, or an owner who is not known). */
  teamWide: boolean;
  allowedActions: string[];
  /** The mission's own address; other kinds open a section (`section`). */
  href: string | null;
  section: 'meetings' | 'delivery' | 'commercial' | null;
  version: number | null;
};
export type Count = { n: number; reason?: undefined } | { n: null; reason: UnavailableReason };
export type TodayGroups = {
  needsAction: TodayItem[];
  waiting: TodayItem[];
  upcoming: TodayItem[];
  review: TodayItem[];
};
export type TeamTodayAnswer = {
  view: TodayView;
  role: string | null;
  scope: 'mine' | 'all';
  generatedAt: string;
  sources: Record<SourceName, SourceState>;
  groups: TodayGroups;
  counts: Record<string, Count>;
  /** Lists that were read in part. A capped list is a lower bound and is never shown as "nothing here". */
  capped: { meetings: boolean; followups: boolean };
  /** The business view only: the operations summary as the dashboard gave it, with no money. */
  business: Record<string, number | string | null> | null;
  nextCursor: string | null;
  /** The eligible owners the mission read returned (owner, admin, operator), for Assign Missions. */
  owners: { user_id: string; name: string; role: string }[];
};

const manageRoles = ['owner', 'admin', 'operator'];
const WEEK = 7 * 24 * 60 * 60 * 1000;

/** The view a role opens on: owner and admin run the team, a viewer reads it, the others start with their work. */
export function defaultTodayView(role: string | null | undefined): TodayView {
  return role === 'owner' || role === 'admin' || role === 'viewer' ? 'team' : 'my';
}
export function todayViewFromSearch(value: string | null | undefined): TodayView | null {
  return todayViews.find((view) => view === value) ?? null;
}

const state = (read: Read<unknown> | null | undefined): SourceState =>
  read == null
    ? { state: 'not_read' }
    : read.ok
      ? { state: 'ok' }
      : { state: 'unavailable', reason: read.reason };
export const count = (n: number | null | undefined, reason: UnavailableReason = 'failed'): Count =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 ? { n } : { n: null, reason };

const isTerminal = (status: string) =>
  (terminalMissionStatuses as readonly string[]).includes(status);
const ownerOf = (owners: MissionRead['owners'], id: string) => owners.find((o) => o.user_id === id);
const dueTime = (item: { dueAt: string | null }) =>
  item.dueAt ? Date.parse(item.dueAt) : Number.POSITIVE_INFINITY;
const urgency = (item: TodayItem) =>
  item.flags.overdue ? 0 : item.flags.unassigned ? 1 : item.flags.held ? 3 : 2;
const quiet = {
  overdue: false,
  held: false,
  unassigned: false,
  placeholder: null,
  targetBreached: null,
};

function sortItems(items: TodayItem[]) {
  return items.sort(
    (a, b) =>
      dueTime(a) - dueTime(b) ||
      urgency(a) - urgency(b) ||
      (a.recordId < b.recordId ? -1 : a.recordId > b.recordId ? 1 : 0),
  );
}

/**
 * Meetings and follow-ups for Today, read from MeetingService.workspace in a bounded walk. Both lists are
 * ascending by time and the first page holds the oldest rows, so the first page alone says nothing about the
 * next seven days. The walk continues each list until it has passed the part Today shows (meetings: seven days
 * ahead; follow-ups: now) or `maxPages` pages were read. If it stops early the list is flagged as capped.
 */
export async function readTeamMeetings(
  workspace: (options: {
    after?: string | null;
    followupsAfter?: string | null;
  }) => Promise<MeetingPage>,
  now: number,
  maxPages = 3,
): Promise<MeetingsRead> {
  const horizon = now + WEEK;
  const meetingKey = (m: MeetingRow) => Date.parse(m.starts_at ?? m.due_at);
  const first = await workspace({});
  const meetings = [...first.meetings];
  const followups = [...first.followups];
  let meetingsNext = first.next ?? null;
  let followupsNext = first.followupsNext ?? null;
  const meetingsDone = () =>
    meetings.length > 0 && meetingKey(meetings[meetings.length - 1]!) > horizon;
  const followupsDone = () =>
    followups.length > 0 && Date.parse(followups[followups.length - 1]!.due_at) >= now;
  await Promise.all([
    (async () => {
      for (let pages = 1; meetingsNext && !meetingsDone() && pages < maxPages; pages++) {
        const page = await workspace({ after: meetingsNext });
        meetings.push(...page.meetings);
        meetingsNext = page.next ?? null;
      }
    })(),
    (async () => {
      for (let pages = 1; followupsNext && !followupsDone() && pages < maxPages; pages++) {
        const page = await workspace({ followupsAfter: followupsNext });
        followups.push(...page.followups);
        followupsNext = page.followupsNext ?? null;
      }
    })(),
  ]);
  return {
    meetings,
    followups,
    capped: {
      meetings: meetingsNext !== null && !meetingsDone(),
      followups: followupsNext !== null && !followupsDone(),
    },
  };
}

/** One mission as an item. The flags are independent: late, held and no eligible owner can each be true alone. */
export function missionItem(
  row: MissionRow,
  read: Pick<MissionRead, 'owners'>,
  tenant: string,
  role: string | null,
  now: number,
): TodayItem {
  const owner = ownerOf(read.owners, row.owner_id);
  const due = row.due_at ? Date.parse(row.due_at) : NaN;
  const overdue = !Number.isNaN(due) && due < now && !isTerminal(row.status);
  const held = row.status === 'ON_HOLD';
  const unassigned = !owner;
  const company = row.brief?.company?.trim() || 'Mission';
  return {
    kind: 'mission',
    recordId: row.id,
    reference: null,
    title: company,
    status: row.status,
    ownerDisplay: owner?.name ?? null,
    dueAt: row.due_at,
    nextAction: row.next_action?.trim() || null,
    reason: overdue
      ? 'overdue'
      : held
        ? 'held'
        : unassigned
          ? 'unassigned'
          : row.status === 'DRAFT'
            ? 'new'
            : 'open',
    flags: { overdue, held, unassigned, placeholder: null, targetBreached: null },
    teamWide: false,
    allowedActions:
      role && manageRoles.includes(role) && !isTerminal(row.status)
        ? ['assign', ...(missionTransitions[row.status] ?? [])]
        : [],
    href: `/operator/missions/${row.id}?workspace=${encodeURIComponent(tenant)}`,
    section: null,
    version: row.version,
  };
}

export type BuildInput = {
  view: TodayView;
  role: string | null;
  tenant: string;
  now: Date;
  /** "mine" limits what can be limited to the person; the rest is labelled team-wide. */
  scope?: 'mine' | 'all';
  /** The person's own principal id, to limit meetings and follow-ups; null when it is not known. */
  actorId?: string | null;
  /** The mission list the view reads (the person's own, or everyone's); null when the view does not read it. */
  missions: Read<MissionRead> | null;
  /** Team view only: exact totals for the whole queue from one count-only read. */
  totals?: Read<MissionTotals> | null;
  counts: Read<CountsRead> | null;
  meetings: Read<MeetingsRead> | null;
  operations: Read<OperationsRead> | null;
  /** The assignment module's reads (ADR-094); null when the view does not read them. */
  assignment?: Read<AssignmentRead> | null;
};

/** The reason a count the Team Today read lists as unavailable cannot be read: the role, or not known. */
const countReason = (key: string, role: string | null): UnavailableReason =>
  (key === 'serviceRequestsToQuote' || key === 'acceptedQuotesNotStarted') &&
  role !== 'owner' &&
  role !== 'admin'
    ? 'role'
    : 'failed';

export function buildTeamToday(input: BuildInput): TeamTodayAnswer {
  const now = input.now.getTime();
  const scope = input.scope ?? 'all';
  const groups: TodayGroups = { needsAction: [], waiting: [], upcoming: [], review: [] };
  const counts: Record<string, Count> = {};
  const read = input.missions?.ok ? input.missions.value : null;
  if (read) {
    for (const row of read.missions) {
      if (isTerminal(row.status)) continue;
      const item = missionItem(row, read, input.tenant, input.role, now);
      const due = item.dueAt ? Date.parse(item.dueAt) : NaN;
      if (item.flags.held) groups.waiting.push(item);
      else if (item.flags.overdue || item.flags.unassigned || row.status === 'DRAFT')
        groups.needsAction.push(item);
      else if (!Number.isNaN(due) && due <= now + WEEK) groups.upcoming.push(item);
      else groups.waiting.push(item);
    }
  }
  const assignment = input.assignment?.ok ? input.assignment.value : null;
  if (assignment?.flags) {
    const byId = new Map(assignment.flags.map((flag) => [flag.missionId, flag]));
    const withdrawn = assignment.counts?.withdrawalSignals.ids
      ? new Set(assignment.counts.withdrawalSignals.ids)
      : null;
    // An operator's signals cover only the missions they own (Guardian G76, Q7). On anyone else's mission the answer is
    // not known, so it is null and no chip is drawn, never "not withdrawn".
    const lead = input.role === 'owner' || input.role === 'admin';
    const ownerOfMission = new Map((read?.missions ?? []).map((row) => [row.id, row.owner_id]));
    const knows = (missionId: string) =>
      lead || (!!input.actorId && ownerOfMission.get(missionId) === input.actorId);
    for (const group of Object.values(groups))
      for (const item of group) {
        const flag = item.kind === 'mission' ? byId.get(item.recordId) : undefined;
        if (!flag) continue;
        item.flags = {
          ...item.flags,
          // No eligible owner (the list's own test) or the intake placeholder: both are assignment exceptions.
          unassigned: item.flags.unassigned || !flag.eligibleOwner,
          placeholder: flag.intakePlaceholder,
          targetBreached: flag.targetBreached,
          withdrawalRequested:
            withdrawn && knows(item.recordId) ? withdrawn.has(item.recordId) : null,
        };
      }
  }
  const meetings = input.meetings?.ok ? input.meetings.value : null;
  // "Mine" limits meetings and follow-ups to the ones the person owns. Where the person is not known, nothing can
  // be limited, so the items stay in and are labelled team-wide.
  const mineOnly = scope === 'mine' && input.view === 'my';
  const owned = (ownerId: string | null | undefined) =>
    !mineOnly || !input.actorId || !ownerId || ownerId === input.actorId;
  const unscoped = mineOnly && !input.actorId;
  if (meetings) {
    for (const m of meetings.meetings) {
      if (!owned(m.owner_id)) continue;
      const at = m.starts_at ? Date.parse(m.starts_at) : NaN;
      const base = {
        kind: 'meeting' as const,
        recordId: m.id,
        reference: null,
        title: m.title,
        ownerDisplay: null,
        nextAction: null,
        flags: quiet,
        teamWide: unscoped,
        allowedActions: [],
        href: null,
        section: 'meetings' as const,
        version: null,
      };
      if (m.status === 'SCHEDULED' && !Number.isNaN(at) && at >= now && at <= now + WEEK)
        groups.upcoming.push({ ...base, status: m.status, dueAt: m.starts_at, reason: 'meeting' });
      else if (m.status === 'RESCHEDULE_REQUIRED' || m.status === 'NO_SHOW')
        groups.needsAction.push({
          ...base,
          status: m.status,
          dueAt: m.due_at,
          reason: 'reschedule',
        });
    }
    for (const f of meetings.followups) {
      if (f.status !== 'OPEN' || Date.parse(f.due_at) >= now || !owned(f.owner_id)) continue;
      groups.needsAction.push({
        kind: 'followup',
        recordId: f.id,
        reference: null,
        title: f.next_action,
        status: f.status,
        ownerDisplay: null,
        dueAt: f.due_at,
        nextAction: f.next_action,
        reason: 'followup',
        flags: { ...quiet, overdue: true },
        teamWide: unscoped,
        allowedActions: [],
        href: null,
        section: 'meetings',
        version: null,
      });
    }
  }
  // The meetings tile is the exact server count, never the length of a list that may have been read in part.
  const team = input.counts?.ok ? input.counts.value : null;
  const down = new Set(team?.unavailable ?? []);
  if (team) {
    counts.meetingsNextSevenDays =
      down.has('meetingsNextSevenDays') || typeof team.meetingsNextSevenDays !== 'number'
        ? { n: null, reason: countReason('meetingsNextSevenDays', input.role) }
        : count(team.meetingsNextSevenDays);
  } else if (input.counts && !input.counts.ok) {
    counts.meetingsNextSevenDays = { n: null, reason: input.counts.reason };
  }
  if (team) {
    const queue = (key: keyof CountsRead, title: string, section: TodayItem['section']) => {
      const value = team[key] as number;
      counts[key] = down.has(key)
        ? { n: null, reason: countReason(key, input.role) }
        : count(value);
      // The review queues are counted for the whole team: they cannot be limited to one person.
      if (!down.has(key) && value > 0)
        groups.review.push({
          kind: 'queue',
          recordId: key,
          reference: null,
          title: `${value} ${title}`,
          status: 'OPEN',
          ownerDisplay: null,
          dueAt: null,
          nextAction: null,
          reason: 'review',
          flags: quiet,
          teamWide: true,
          allowedActions: [],
          href: null,
          section,
          version: null,
        });
    };
    queue(
      'repliesToReview',
      value1('reply to review', 'replies to review', team.repliesToReview),
      'delivery',
    );
    queue(
      'serviceRequestsToQuote',
      value1(
        'paid-service request to quote',
        'paid-service requests to quote',
        team.serviceRequestsToQuote,
      ),
      'delivery',
    );
    queue(
      'acceptedQuotesNotStarted',
      value1(
        'accepted quote not started',
        'accepted quotes not started',
        team.acceptedQuotesNotStarted,
      ),
      'commercial',
    );
  } else if (input.counts && !input.counts.ok) {
    for (const key of ['repliesToReview', 'serviceRequestsToQuote', 'acceptedQuotesNotStarted'])
      counts[key] = { n: null, reason: input.counts.reason };
  }
  if (input.totals) {
    const names = {
      open: 'openMissions',
      overdue: 'overdueMissions',
      held: 'heldMissions',
      unassigned: 'unassignedMissions',
    } as const;
    for (const [key, name] of Object.entries(names) as [keyof typeof names, string][])
      counts[name] = input.totals.ok
        ? count(input.totals.value[key])
        : { n: null, reason: input.totals.reason };
  }
  if (input.assignment) {
    const names = [
      'placeholderMissions',
      'targetBreaches',
      'erasureOpen',
      'problemReportsOpen',
    ] as const;
    const read = input.assignment;
    for (const name of names) {
      if (!read.ok) counts[name] = { n: null, reason: read.reason };
      // Counts asked for only in the team view: no counts with flags means they were not asked for.
      else if (!read.value.counts && read.value.flags) continue;
      else if (!read.value.counts) counts[name] = { n: null, reason: 'not_installed' };
      else {
        const value = read.value.counts[name];
        counts[name] =
          value.n === null ? { n: null, reason: reasonOf(value.reason) } : count(value.n);
      }
    }
  }
  for (const key of Object.keys(groups) as (keyof TodayGroups)[]) sortItems(groups[key]);
  const operations = input.operations?.ok ? input.operations.value : null;
  const total = read?.total ?? 0;
  const shown = (read?.offset ?? 0) + (read?.missions.length ?? 0);
  return {
    view: input.view,
    role: input.role,
    scope,
    generatedAt: input.now.toISOString(),
    sources: {
      missions: state(input.missions),
      totals: state(input.totals),
      counts: state(input.counts),
      meetings: state(input.meetings),
      operations: state(input.operations),
      assignment:
        input.assignment?.ok && !input.assignment.value.flags && !input.assignment.value.counts
          ? { state: 'unavailable', reason: 'not_installed' }
          : state(input.assignment),
    },
    groups,
    counts,
    capped: {
      meetings: meetings?.capped.meetings ?? false,
      followups: meetings?.capped.followups ?? false,
    },
    business: operations ? pickSummary(operations.summary) : null,
    nextCursor: read && shown < total ? String(shown) : null,
    owners: (read?.owners ?? []).map((o) => ({
      user_id: o.user_id,
      name: o.name,
      role: o.role ?? '',
    })),
  };
}

const reasons: readonly UnavailableReason[] = ['role', 'not_installed', 'needs_code', 'failed'];
const reasonOf = (value: string): UnavailableReason =>
  reasons.find((reason) => reason === value) ?? 'failed';

function value1(singular: string, plural: string, n: number) {
  return n === 1 ? singular : plural;
}

/** The dashboard's own counts as they are: no money, no ratio the dashboard did not compute. */
const summaryKeys = [
  'submitted',
  'qualified',
  'accepted',
  'completed',
  'cancelled',
  'blocked',
  'delayed',
  'route_unknown',
  'customer_unknown',
] as const;
function pickSummary(summary: Record<string, number | string | null>) {
  return Object.fromEntries(summaryKeys.map((key) => [key, summary[key] ?? null]));
}
