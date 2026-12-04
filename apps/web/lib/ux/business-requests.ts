// What My businesses says about each business's requests (customer account v18, canvas 3 Dec 2026). Pure, from the work list
// the account already reads: a request is open until it is cancelled or closed, and a saved request that was never sent
// counts as a request of the business but is not active. A business is only said to have "No requests yet" when the whole
// list was read; when a source failed or the list was cut short, nothing is claimed.
import { isClosedWork, incomplete } from '../work-items/view';
import type { WorkList } from '../work-items/types';
import { v18BusinessWords as words } from './account-v18-words';

export type RequestCount = { active: number; total: number };

/** Requests and saved requests per business id, or null when the list may be incomplete. */
export function countRequests(list: WorkList): Record<string, RequestCount> | null {
  if (incomplete(list)) return null;
  const counts: Record<string, RequestCount> = {};
  for (const item of list.items) {
    if (item.kind !== 'request' && item.kind !== 'draft') continue;
    const count = (counts[item.workspaceId] ??= { active: 0, total: 0 });
    count.total += 1;
    if (item.kind === 'request' && !isClosedWork(item)) count.active += 1;
  }
  return counts;
}

/** The second line of a row: the active count, "No requests yet" for none at all, "No active requests" when all are over. */
export function requestLine(count: RequestCount | null): string | null {
  if (!count) return null;
  if (count.active > 0) return words.activeRequests(count.active);
  return count.total === 0 ? words.noRequests : words.noActiveRequests;
}

/** A business the list has no entry for has no request in it. */
export const countFor = (
  counts: Record<string, RequestCount> | null,
  id: string,
): RequestCount | null => (counts ? (counts[id] ?? { active: 0, total: 0 }) : null);
