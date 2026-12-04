// Home's journey cards (owner-approved mockup, 5 Nov 2026): the newest piece of work in each journey the person
// has, read from the same work-item list as the Requests page. Pure, so every rule is tested without a database.
// Nothing is invented: a journey with no work has no card, a count is "or more" when a list could not be read
// in full, and a title is the stored text or nothing.
import type { WorkFamily, WorkItem, WorkList } from '../../../lib/work-items/types';
import {
  filterWorkItems,
  incomplete,
  workDateWords,
  workStatusWords,
  type WorkFilter,
} from '../../../lib/work-items/view';

export type Journey = 'source' | 'sell' | 'organise';
export const journeyWords: Record<Journey, string> = {
  source: 'Sourcing',
  sell: 'Selling',
  organise: 'Organising',
};
const familyOf: Record<Journey, WorkFamily> = {
  source: 'SOURCE',
  sell: 'SELL',
  organise: 'ORGANISE',
};

export type JourneyCard = {
  journey: Journey;
  /** The newest item's source record id and workspace, so its numbers can be read for this card only. */
  id: string;
  workspaceId: string;
  /** How many pieces of work are in this journey, with "or more" when the list is incomplete. */
  count: string;
  title: string | null;
  kind: WorkItem['kind'];
  /** The request's own status for the stage bar; empty for anything that is not a sent request. */
  status: string;
  statusWords: string;
  dateWords: string;
  at: string;
  href: string;
  /** The Requests page filtered to this journey. */
  listHref: string;
};

export type LatestItem = { title: string | null; journey: Journey | null; statusWords: string };

const newestFirst = (a: WorkItem, b: WorkItem) => b.at.localeCompare(a.at);

export function journeysOf(list: WorkList, latestRequestId: string | null) {
  const partial = incomplete(list);
  const cards: JourneyCard[] = [];
  for (const journey of ['source', 'sell', 'organise'] as const) {
    const items = filterWorkItems(list.items, journey as WorkFilter).sort(newestFirst);
    const newest = items[0];
    if (!newest) continue;
    cards.push({
      journey,
      id: newest.id,
      workspaceId: newest.workspaceId,
      count: partial ? `${items.length} or more` : String(items.length),
      title: newest.title,
      kind: newest.kind,
      status: newest.kind === 'request' ? newest.status : '',
      statusWords: workStatusWords(newest),
      dateWords: workDateWords(newest),
      at: newest.at,
      href: newest.href,
      listHref: `/account?view=work&work=${journey}`,
    });
  }
  const match = latestRequestId
    ? list.items.find((item) => item.kind === 'request' && item.id === latestRequestId)
    : undefined;
  const latest: LatestItem | null = match
    ? {
        title: match.title,
        journey:
          (Object.keys(familyOf) as Journey[]).find((j) => familyOf[j] === match.family) ?? null,
        statusWords: workStatusWords(match),
      }
    : null;
  return { cards, latest };
}

/**
 * The journey cards with the lead first (locked AC/1 Home, revision 2): the card with the most recent activity leads,
 * and on a tie or a missing date the earlier card in the usual order (Sourcing, Selling, Organising) leads. The other
 * cards keep that order. `journeysOf` keeps its own order; this only chooses which card is drawn widest.
 */
export function leadFirst(cards: JourneyCard[]): JourneyCard[] {
  const lead = cards.reduce<JourneyCard | undefined>(
    (best, card) => (!best || card.at > best.at ? card : best),
    undefined,
  );
  return lead ? [lead, ...cards.filter((card) => card !== lead)] : cards;
}

export const journeys = ['source', 'sell', 'organise'] as const;
export function isJourney(value: unknown): value is Journey {
  return typeof value === 'string' && (journeys as readonly string[]).includes(value);
}
export const journeyOfFamily = (family: WorkFamily): Journey | null =>
  (Object.keys(familyOf) as Journey[]).find((j) => familyOf[j] === family) ?? null;

/**
 * The journey a task on Home belongs to, read from the work list: a draft or request by its own record,
 * a Move, report or reply by its request. Anything the list does not classify has no journey and shows under All only.
 */
export function journeyOfTask(
  list: Pick<WorkList, 'items'>,
  task: { kind: string; id: string; requestId?: string },
): Journey | null {
  const item = workItemOfTask(list, task);
  return item ? journeyOfFamily(item.family) : null;
}

/** The work-list item a task on Home belongs to (see `journeyOfTask`), or null when the list does not hold it. */
export function workItemOfTask(
  list: Pick<WorkList, 'items'>,
  task: { kind: string; id: string; requestId?: string },
): WorkItem | null {
  // A draft card and a request row carry the work list's own key; a Move, report or reply carries its request.
  const key =
    task.kind === 'draft' || task.kind === 'request'
      ? task.id
      : task.requestId
        ? `request:${task.requestId}`
        : null;
  if (!key) return null;
  return list.items.find((entry) => entry.key === key) ?? null;
}

/** One row of Home's In progress list (customer account v18, canvas artboard 1). */
export type ProgressRow = {
  key: string;
  title: string | null;
  kind: WorkItem['kind'];
  journey: Journey | null;
  workspaceId: string;
  reference?: string;
  route?: { from: string; to: string };
  /** The request's own status for the mini stage bar; empty for anything that is not a sent request. */
  status: string;
  statusWords: string;
  dateWords: string;
  at: string;
  href: string;
};

/**
 * Home's In progress rows (customer account v18): the person's sent requests, programmes and service requests that are
 * not already a task above (`taken`, by work-list key), newest first. A saved request is never here: an unsent request
 * is a task. Nothing is invented: every word comes from the item.
 */
export function inProgressOf(list: Pick<WorkList, 'items'>, taken: ReadonlySet<string>) {
  return list.items
    .filter((item) => item.kind !== 'draft' && !taken.has(item.key))
    .sort(newestFirst)
    .map((item): ProgressRow => ({
      key: item.key,
      title: item.title,
      kind: item.kind,
      journey: journeyOfFamily(item.family),
      workspaceId: item.workspaceId,
      ...(item.reference ? { reference: item.reference } : {}),
      ...(item.route ? { route: item.route } : {}),
      status: item.kind === 'request' ? item.status : '',
      statusWords: workStatusWords(item),
      dateWords: workDateWords(item),
      at: item.at,
      href: item.href,
    }));
}

/**
 * What customer account v18's Home reads beyond the Your Move model: the business Acting for shows, each task's business
 * and reference (by task id, from the same work list), the In progress rows and the names of the person's businesses.
 * The page hands it over only with the v18 switch on; without it Home is drawn exactly as it was.
 */
export type HomeV18 = {
  business: { id: string; name: string } | null;
  taskWork: Record<string, { workspaceId: string; reference?: string }>;
  progress: ProgressRow[];
  businessNames: Record<string, string>;
  /** The next confirmed meeting from the meetings read, or null when none is confirmed or the read failed. */
  nextMeeting?: NextMeetingV18 | null;
  /** The newest events the Home model already read (a reply, a delivered report), one per event. Empty: nothing new. */
  updates?: UpdateRowV18[];
};

/** The Next meeting card of Home (canvas): the meeting's own words, as the meetings page draws them. */
export type NextMeetingV18 = {
  name: string;
  when: string;
  place: string;
  status: string;
  href: string;
};

/** One row of Recent updates: what happened, to which request and when, and where it opens. */
export type UpdateRowV18 = { key: string; title: string; line: string; href: string };

/** Which records the journey cards' numbers come from: only a sent request or a programme has any. */
export function journeyTargets(cards: JourneyCard[]) {
  const card = (journey: Journey) => cards.find((c) => c.journey === journey);
  const request = (journey: Journey) => {
    const c = card(journey);
    return c && c.kind === 'request' ? c.id : null;
  };
  const organise = card('organise');
  return {
    source: request('source'),
    sell: request('sell'),
    organise:
      organise && organise.kind === 'programme'
        ? { workspaceId: organise.workspaceId, programmeId: organise.id }
        : null,
  };
}
