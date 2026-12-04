// Home's Next meeting card (customer account v18, canvas): the soonest meeting that is still to come and is confirmed (accepted
// or scheduled), in the words the Meetings page already draws. A proposed meeting is not confirmed, so it is never shown here.
// Pure: the server passes the rows it read and its own clock.
import { meetingCard, type MeetingLinkSwitches } from './cards';
import { groupMeetings } from './group';
import type { MeetingRow } from './load';

export type NextMeeting = {
  name: string;
  when: string;
  place: string;
  status: string;
  href: string;
};

const confirmed: readonly string[] = ['ACCEPTED', 'SCHEDULED'];

export function nextMeetingOf(
  rows: readonly MeetingRow[],
  nowMs: number,
  switches: MeetingLinkSwitches,
): NextMeeting | null {
  const row = groupMeetings(rows, nowMs).upcoming.find((one) =>
    confirmed.includes(one.status ?? ''),
  );
  if (!row) return null;
  const card = meetingCard(row, 0, switches);
  if (!card.details?.starts) return null;
  return {
    name: card.name,
    when: card.details.starts.text,
    place: card.details.place,
    status: card.badge.text,
    href: card.href,
  };
}
