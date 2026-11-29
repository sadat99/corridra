import { missionTransitions, terminalMissionStatuses } from '@corridra/domain/missions';

// The projection behind GET /api/team-today (Option D, Lane 2, S01). It stores nothing and reads nothing:
// the route hands it what the existing reads returned (the mission queue, the Team Today counts, meetings and
// the operations dashboard), each as "read" or "could not be read, and why", and it only orders and words that.
// A source that could not be read is shown as unavailable and its numbers are null, never 0.

export type TodayView = 'my' | 'team' | 'business';
export const todayViews: readonly TodayView[] = ['my', 'team', 'business'];

export type UnavailableReason = 'role' | 'not_installed' | 'needs_code' | 'failed';
export type SourceName = 'missions' | 'counts' | 'meetings' | 'operations';
export type SourceState = { state: 'ok' } | { state: 'unavailable'; reason: UnavailableReason };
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
export type CountsRead = {
  acceptedQuotesNotStarted: number;
  serviceRequestsToQuote: number;
  repliesToReview: number;
  unavailable?: string[];
};
export type MeetingsRead = {
  meetings: {
    id: string;
    title: string;
    status: string;
    starts_at: string | null;
    due_at: string;
  }[];
  followups: { id: string; status: string; due_at: string; next_action: string }[];
  next?: string | null;
  followupsNext?: string | null;
};
export type OperationsRead = { summary: Record<string, number | string | null> };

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
    /** Filled by the assignment module (a later change); null until it is installed. */
    placeholder: boolean | null;
    targetBreached: boolean | null;
  };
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
  generatedAt: string;
  sources: Record<SourceName, SourceState>;
  groups: TodayGroups;
  counts: Record<string, Count>;
  /** The business view only: the operations summary as the dashboard gave it, with no money. */
  business: Record<string, number | string | null> | null;
  nextCursor: string | null;
};

const manageRoles = ['owner', 'admin', 'operator'];
const WEEK = 7 * 24 * 60 * 60 * 1000;

/** The view a role opens on: owner and admin run the team, everyone else starts with their own work. */
export function defaultTodayView(role: string | null | undefined): TodayView {
  return role === 'owner' || role === 'admin' || role === 'viewer' ? 'team' : 'my';
}
export function todayViewFromSearch(value: string | null | undefined): TodayView | null {
  return todayViews.find((view) => view === value) ?? null;
}

const state = (read: Read<unknown> | null): SourceState =>
  read === null || read.ok ? { state: 'ok' } : { state: 'unavailable', reason: read.reason };
export const count = (n: number | null | undefined, reason: UnavailableReason = 'failed'): Count =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 ? { n } : { n: null, reason };

const isTerminal = (status: string) =>
  (terminalMissionStatuses as readonly string[]).includes(status);
const ownerOf = (owners: MissionRead['owners'], id: string) => owners.find((o) => o.user_id === id);
const dueTime = (item: { dueAt: string | null }) =>
  item.dueAt ? Date.parse(item.dueAt) : Number.POSITIVE_INFINITY;
const urgency = (item: TodayItem) =>
  item.flags.overdue ? 0 : item.flags.unassigned ? 1 : item.flags.held ? 3 : 2;

function sortItems(items: TodayItem[]) {
  return items.sort(
    (a, b) =>
      dueTime(a) - dueTime(b) ||
      urgency(a) - urgency(b) ||
      (a.recordId < b.recordId ? -1 : a.recordId > b.recordId ? 1 : 0),
  );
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
  /** The mission list the view reads (the person's own, or everyone's), plus the page cursor it used. */
  missions: Read<MissionRead>;
  /** Team view only: server totals for the same queue under one filter each. */
  totals?: {
    open: Read<number>;
    overdue: Read<number>;
    held: Read<number>;
    unassigned: Read<number>;
  };
  counts: Read<CountsRead> | null;
  meetings: Read<MeetingsRead> | null;
  operations: Read<OperationsRead> | null;
};

export function buildTeamToday(input: BuildInput): TeamTodayAnswer {
  const now = input.now.getTime();
  const groups: TodayGroups = { needsAction: [], waiting: [], upcoming: [], review: [] };
  const counts: Record<string, Count> = {};
  const read = input.missions.ok ? input.missions.value : null;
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
  const meetings = input.meetings?.ok ? input.meetings.value : null;
  if (meetings) {
    for (const m of meetings.meetings) {
      const at = m.starts_at ? Date.parse(m.starts_at) : NaN;
      const base = {
        kind: 'meeting' as const,
        recordId: m.id,
        reference: null,
        title: m.title,
        ownerDisplay: null,
        nextAction: null,
        allowedActions: [],
        href: null,
        section: 'meetings' as const,
        version: null,
      };
      if (m.status === 'SCHEDULED' && !Number.isNaN(at) && at >= now && at <= now + WEEK)
        groups.upcoming.push({
          ...base,
          status: m.status,
          dueAt: m.starts_at,
          reason: 'meeting',
          flags: {
            overdue: false,
            held: false,
            unassigned: false,
            placeholder: null,
            targetBreached: null,
          },
        });
      else if (m.status === 'RESCHEDULE_REQUIRED' || m.status === 'NO_SHOW')
        groups.needsAction.push({
          ...base,
          status: m.status,
          dueAt: m.due_at,
          reason: 'reschedule',
          flags: {
            overdue: false,
            held: false,
            unassigned: false,
            placeholder: null,
            targetBreached: null,
          },
        });
    }
    for (const f of meetings.followups) {
      if (f.status !== 'OPEN' || Date.parse(f.due_at) >= now) continue;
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
        // A follow-up with a due date in the past is late; one without a date never gets a late claim.
        flags: {
          overdue: true,
          held: false,
          unassigned: false,
          placeholder: null,
          targetBreached: null,
        },
        allowedActions: [],
        href: null,
        section: 'meetings',
        version: null,
      });
    }
    counts.meetingsNextSevenDays = count(
      groups.upcoming.filter((i) => i.kind === 'meeting').length,
    );
    if (meetings.next || meetings.followupsNext) counts.meetingsPartial = { n: 1 };
  } else if (input.meetings && !input.meetings.ok) {
    counts.meetingsNextSevenDays = { n: null, reason: input.meetings.reason };
  }
  const team = input.counts?.ok ? input.counts.value : null;
  if (team) {
    const down = new Set(team.unavailable ?? []);
    const queue = (key: keyof CountsRead, title: string, section: TodayItem['section']) => {
      const value = team[key] as number;
      counts[key] = down.has(key) ? { n: null, reason: 'failed' } : count(value);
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
          flags: {
            overdue: false,
            held: false,
            unassigned: false,
            placeholder: null,
            targetBreached: null,
          },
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
    const t = input.totals;
    for (const [key, source] of Object.entries(t) as [string, Read<number>][])
      counts[key === 'open' ? 'openMissions' : key + 'Missions'] = source.ok
        ? count(source.value)
        : { n: null, reason: source.reason };
  }
  for (const key of Object.keys(groups) as (keyof TodayGroups)[]) sortItems(groups[key]);
  const operations = input.operations?.ok ? input.operations.value : null;
  const total = read?.total ?? 0;
  const shown = (read?.offset ?? 0) + (read?.missions.length ?? 0);
  return {
    view: input.view,
    role: input.role,
    generatedAt: input.now.toISOString(),
    sources: {
      missions: state(input.missions),
      counts: state(input.counts),
      meetings: state(input.meetings),
      operations: state(input.operations),
    },
    groups,
    counts,
    business: operations ? pickSummary(operations.summary) : null,
    nextCursor: read && shown < total ? String(shown) : null,
  };
}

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
