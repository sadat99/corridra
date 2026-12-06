// What one registration's own reads say, as a group on the Taking part list and as the one next step on its programme
// page (owner prototype, 6 Dec 2026). Pure: it reads nothing and estimates nothing. The order is the one the pages use
// today (`homeLines` in participant-home-model.ts): changed terms, then confirm a place, then a recorded fee, then a task.
// A registration whose reads have not arrived, or failed, is "unchecked": no step, no money and no claim of urgency.
import type { OwnFeeStatus, OwnPlace } from '@corridra/auth/customer-programme-terms';
import { formatUtcDay } from '../../../lib/ux/format';
import { v18TakingPartWords as words } from '../../../lib/ux/account-v18-words';
import {
  homeLines,
  outstandingAmounts,
  placeWords,
  wayIn,
  type WayIn,
} from '../delegations/participant-home-model';

export type Reads = { place: OwnPlace; fees: OwnFeeStatus | null };
export type TakingPartGroup = 'needs' | 'waiting' | 'upToDate' | 'ended' | 'unchecked';
/** The part of the programme page the next step's button leads to. */
export type NextTarget = 'place' | 'fee' | 'tasks';
export type NextStep = {
  title: string;
  line: string;
  /** Title Case button words; null where the records ask nothing of the person. */
  button: string | null;
  target: NextTarget | null;
};
export type Standing = {
  group: TakingPartGroup;
  way: WayIn | null;
  /** What the records say, for a list card. Null when the reads have not said. */
  line: string | null;
  next: NextStep | null;
  /** The first open task's due day, in words, while the place is confirmed. */
  taskDue: string | null;
};

export const unchecked: Standing = {
  group: 'unchecked',
  way: null,
  line: null,
  next: null,
  taskDue: null,
};

/** Which of the four steps `homeLines` chose, from its own words. */
function nextKind(text: string | undefined): 'terms' | 'place' | 'fee' | 'task' | null {
  if (!text) return null;
  if (text === 'Read and accept the changed terms') return 'terms';
  if (text === 'Confirm your place') return 'place';
  if (text === 'Review the recorded fee') return 'fee';
  return text.startsWith('Next task: ') ? 'task' : null;
}

export function standing(reads: Reads | null): Standing {
  if (!reads) return unchecked;
  const { place, fees } = reads;
  const status = place.enrolment.status;
  if (status === 'NOT_ELIGIBLE' || status === 'CANCELLED')
    return { group: 'ended', way: null, line: placeWords(place), next: null, taskDue: null };
  const way = wayIn(place, fees);
  // A step is claimed only when the reads say it; a missing fee read leaves the registration unchecked.
  if (!way) return unchecked;
  const lines = homeLines({ registrationId: place.registrationId, place, fees });
  const kind = nextKind(lines.next?.text);
  const task = status === 'PLACED' ? place.tasks[0] : undefined;
  const taskDue = task?.dueOn ? formatUtcDay(task.dueOn) : null;
  const owed = place.terms?.feesApply ? outstandingAmounts(fees) : [];
  const base = { way, taskDue };
  if (kind === 'terms')
    return {
      ...base,
      group: 'needs',
      line: words.next.termsLine,
      next: {
        title: words.next.termsTitle,
        line: words.next.termsLine,
        button: words.next.termsButton,
        target: 'place',
      },
    };
  if (kind === 'place') {
    const line = place.placesAvailable ? words.next.placeOpenLine : words.next.placeWaitlistLine;
    return {
      ...base,
      group: 'needs',
      line,
      next: { title: words.next.placeTitle, line, button: words.next.placeButton, target: 'place' },
    };
  }
  if (kind === 'fee') {
    const line = 'Outstanding as recorded by the organiser: ' + owed.join(', ');
    return {
      ...base,
      group: 'needs',
      line,
      next: {
        title: words.next.feeTitle,
        line: [line + '.', task ? words.taskAlso(taskDue) : null].filter(Boolean).join(' '),
        button: words.next.feeButton,
        target: 'fee',
      },
    };
  }
  if (kind === 'task' && task) {
    const title = 'Next task: ' + task.title;
    return {
      ...base,
      group: 'needs',
      line: title,
      next: {
        title,
        line: taskDue ? words.taskDueLine(taskDue) : words.next.taskNoDue,
        button: words.next.taskButton,
        target: 'tasks',
      },
    };
  }
  if (status === 'WAITLISTED' || status === 'NOT_APPLIED') {
    const where = placeWords(place);
    return {
      ...base,
      group: 'waiting',
      line: where,
      next: {
        title: words.next.waitingTitle,
        line: status === 'WAITLISTED' ? `${words.next.waitingLine} ${where}.` : words.next.fullLine,
        button: null,
        target: null,
      },
    };
  }
  return {
    ...base,
    group: 'upToDate',
    line: placeWords(place),
    next: { title: words.next.doneTitle, line: words.next.doneLine, button: null, target: null },
  };
}
