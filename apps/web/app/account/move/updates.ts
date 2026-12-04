// Home's Recent updates (customer account v18, canvas): the newest events Home already read, one per event, each opening its
// request. An event is a reply from the Corridra team or a report that was delivered. Nothing is invented: no event, no row.
// Pure, so every rule is tested without a database.
import { formatDate } from '../../../lib/ux/format';
import type { WorkList } from '../../../lib/work-items/types';
import type { UpdateRowV18 } from './journeys';

export type UpdateEvent = {
  key: string;
  /** ISO time of the event. */
  at: string;
  title: string;
  requestId: string;
  href: string;
};

/** How many updates Home shows (canvas). */
export const updatesShown = 3;

const untitled = 'Your request';

export function recentUpdatesOf(
  events: readonly UpdateEvent[],
  list: Pick<WorkList, 'items'>,
  business: { id: string } | null,
): UpdateRowV18[] {
  return events
    .map((event) => ({
      event,
      request: list.items.find((item) => item.kind === 'request' && item.id === event.requestId),
    }))
    .filter(({ request }) => !business || request?.workspaceId === business.id)
    .sort((a, b) => b.event.at.localeCompare(a.event.at))
    .slice(0, updatesShown)
    .map(({ event, request }) => ({
      key: event.key,
      title: event.title,
      line: [request?.title ?? untitled, formatDate(event.at)].filter(Boolean).join(' · '),
      href: event.href,
    }));
}
