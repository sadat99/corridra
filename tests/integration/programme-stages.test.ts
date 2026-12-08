import { describe, expect, it } from 'vitest';
import {
  boardingCounts,
  type BoardingCounts,
  type ProgrammeGlanceSource,
} from '../../apps/web/lib/programme-room';
import {
  programmeStageLine,
  stageWord,
  type ProgrammeStageLine,
} from '../../apps/web/lib/programme-stages';

// The one six-segment line (owner, 8 Dec 2026). Run starts at the first scheduled activity and Report follows the last one;
// with no activity times the programme's own dates stand in; Report is never done; a filled stage with no record is spoken
// "Earlier stage". The time is always passed in.
const now = new Date('2026-12-06T10:00:00Z');
const counts = (invitations: ('ISSUED' | 'USED')[], registered = 0, more = false): BoardingCounts =>
  boardingCounts({
    invitations: invitations.map((status) => ({ status })),
    registrations: Array.from({ length: registered }, () => ({ status: 'REGISTERED' as const })),
    moreInvitations: more,
    moreRegistrations: false,
  });
type Activity = ProgrammeGlanceSource['agenda'][number];
const activity = (over: Partial<Activity> = {}): Activity => ({
  scheduled: true,
  needsReview: false,
  status: 'OPEN',
  startsAt: '2026-12-08T09:00:00Z',
  endsAt: '2026-12-08T17:00:00Z',
  ...over,
});
const projection = (
  agenda: Activity[] = [],
  context: ProgrammeGlanceSource['context'] = null,
): ProgrammeGlanceSource => ({
  readiness: { activeParticipants: 2, readyParticipants: 2 },
  meetings: { state: 'NOT_SHARED', scheduled: null, qualifiedHeld: null },
  agenda,
  conflicts: [],
  context,
});
const registered = counts(['USED', 'USED'], 2);
const line = (...args: Parameters<typeof programmeStageLine>): ProgrammeStageLine => {
  const result = programmeStageLine(...args);
  expect(result).not.toBeNull();
  return result!;
};
const states = (result: ProgrammeStageLine) => result.stages.map((stage) => stage.state);

describe('programmeStageLine boarding stages', () => {
  it('is null while the counts are not read: no line, no guess', () => {
    expect(programmeStageLine(null, null, now)).toBeNull();
    expect(programmeStageLine(null, projection(), now, true)).toBeNull();
  });

  it('no invitations: Invite is now, Register and the rest are later', () => {
    const result = line(counts([]), null, now);
    expect(states(result)).toEqual(['done', 'now', 'later', 'later', 'later', 'later']);
    expect(result.text).toBe('Stage 2 of 6: Invite');
  });

  it('an open invitation: Register is now', () => {
    const result = line(counts(['ISSUED', 'USED'], 1), null, now);
    expect(result.now).toBe(3);
    expect(result.text).toBe('Stage 3 of 6: Register');
    expect(states(result).slice(0, 3)).toEqual(['done', 'done', 'now']);
  });

  it('everyone registered: Plan the days is now, with no record yet that it is planned', () => {
    const result = line(registered, null, now);
    expect(result.text).toBe('Stage 4 of 6: Plan the days');
    expect(result.stages.map((stage) => stage.recorded)).toEqual([
      true,
      true,
      true,
      false,
      false,
      false,
    ]);
  });

  it('every activity scheduled and none to review: Plan the days is recorded', () => {
    const result = line(registered, projection([activity()]), now);
    expect(result.now).toBe(4);
    expect(result.stages[3]).toMatchObject({ state: 'now', recorded: true });
  });

  it('an activity is scheduled while invitations are still open: Plan the days is now, the highest stage with evidence', () => {
    const result = line(counts(['ISSUED'], 0), projection([activity()]), now);
    expect(result.text).toBe('Stage 4 of 6: Plan the days');
    expect(result.stages[2]).toMatchObject({ state: 'done', recorded: false });
  });

  it('a partial list with no open invitation does not claim Register is done', () => {
    const result = line(counts(['USED'], 1, true), null, now);
    expect(result.stages[2]).toMatchObject({ state: 'now', recorded: false });
  });
});

describe('programmeStageLine Run and Report from time', () => {
  const at = (iso: string) => new Date(iso);

  it('Run is now from the first scheduled start, at the very second', () => {
    const agenda = [activity({ startsAt: '2026-12-06T10:00:00Z', endsAt: '2026-12-08T17:00:00Z' })];
    expect(line(registered, projection(agenda), at('2026-12-06T10:00:00Z')).now).toBe(5);
    expect(line(registered, projection(agenda), at('2026-12-06T09:59:59Z')).now).toBe(4);
  });

  it('compares instants, so a start with a zone offset counts at its real moment', () => {
    const agenda = [
      activity({ startsAt: '2026-12-06T15:00:00+06:00', endsAt: '2026-12-07T15:00:00+06:00' }),
    ];
    // 15:00 at +06:00 is 09:00Z.
    expect(line(registered, projection(agenda), at('2026-12-06T09:00:00Z')).now).toBe(5);
    expect(line(registered, projection(agenda), at('2026-12-06T08:59:59Z')).now).toBe(4);
  });

  it('Report is now after the last end; Run is then done and recorded from the end times', () => {
    const agenda = [
      activity({ startsAt: '2026-12-01T09:00:00Z', endsAt: '2026-12-01T17:00:00Z' }),
      activity({ startsAt: '2026-12-05T09:00:00Z', endsAt: '2026-12-05T17:00:00Z' }),
    ];
    const result = line(registered, projection(agenda), now);
    expect(result.text).toBe('Stage 6 of 6: Report');
    expect(result.stages[4]).toMatchObject({ state: 'done', recorded: true });
    expect(line(registered, projection(agenda), at('2026-12-05T17:00:00Z')).now).toBe(5);
    expect(line(registered, projection(agenda), at('2026-12-05T17:00:01Z')).now).toBe(6);
  });

  it('stays at Run while one scheduled activity has no end time', () => {
    const agenda = [
      activity({ startsAt: '2026-12-01T09:00:00Z', endsAt: '2026-12-01T17:00:00Z' }),
      activity({ startsAt: '2026-12-02T09:00:00Z', endsAt: null }),
    ];
    expect(line(registered, projection(agenda), now).now).toBe(5);
  });

  it('ignores a cancelled activity', () => {
    const agenda = [
      activity({ startsAt: '2026-12-01T09:00:00Z', endsAt: '2026-12-01T17:00:00Z' }),
      activity({
        status: 'CANCELLED',
        startsAt: '2027-03-01T09:00:00Z',
        endsAt: '2027-03-01T17:00:00Z',
      }),
    ];
    expect(line(registered, projection(agenda), now).now).toBe(6);
    const onlyCancelled = [
      activity({
        status: 'CANCELLED',
        startsAt: '2026-12-01T09:00:00Z',
        endsAt: '2026-12-01T17:00:00Z',
      }),
    ];
    expect(line(registered, projection(onlyCancelled), now).now).toBe(4);
  });

  it('with no activity times the programme dates stand in, on the UTC day', () => {
    const untimed = [
      activity({ scheduled: false, startsAt: null, endsAt: null, needsReview: null }),
    ];
    const dates = (startsAt: string, endsAt: string) => ({ startsAt, endsAt, timezone: 'UTC' });
    const running = projection(untimed, dates('2026-12-06T00:00:00Z', '2026-12-08T00:00:00Z'));
    expect(line(registered, running, now).now).toBe(5);
    const ended = projection(untimed, dates('2026-12-01T00:00:00Z', '2026-12-05T23:59:59Z'));
    expect(line(registered, ended, now).now).toBe(6);
    const endingToday = projection(untimed, dates('2026-12-01T00:00:00Z', '2026-12-06T00:00:00Z'));
    expect(line(registered, endingToday, now).now).toBe(5);
    const future = projection([], dates('2027-01-01T00:00:00Z', '2027-01-03T00:00:00Z'));
    expect(line(registered, future, now).now).toBe(4);
    // Dates alone never record Run as done.
    expect(line(registered, ended, now).stages[4]).toMatchObject({
      state: 'done',
      recorded: false,
    });
  });

  it('an archived programme stands at Report, with or without projection', () => {
    expect(line(registered, null, now, true).now).toBe(6);
    expect(line(counts([]), projection(), now, true).now).toBe(6);
  });

  it('with the projection off or unread Run and Report are never reached', () => {
    for (const result of [line(registered, null, now), line(counts(['ISSUED']), null, now)]) {
      expect(result.now).toBeLessThanOrEqual(4);
      expect(result.stages.slice(4).every((stage) => stage.state === 'later')).toBe(true);
    }
  });
});

describe('programmeStageLine words', () => {
  it('Report is never done and is never recorded', () => {
    const agenda = [activity({ startsAt: '2026-12-01T09:00:00Z', endsAt: '2026-12-01T17:00:00Z' })];
    const report = line(registered, projection(agenda), now).stages[5]!;
    expect(report).toMatchObject({ state: 'now', recorded: false });
    expect(stageWord({ state: 'done', recorded: false })).toBe('Earlier stage');
  });

  it('speaks Done only where a record shows it, Earlier stage for a filled segment without one', () => {
    const result = line(
      registered,
      projection([activity({ scheduled: false, needsReview: null })]),
      now,
    );
    const spoken = result.stages.map(stageWord);
    expect(spoken).toEqual(['Done', 'Done', 'Done', 'Now', 'Later', 'Later']);
    const ahead = line(counts(['ISSUED'], 0), projection([activity()]), now).stages.map(stageWord);
    expect(ahead.slice(0, 4)).toEqual(['Done', 'Done', 'Earlier stage', 'Now']);
  });

  it('never says Not tracked, in any reading', () => {
    const readings = [
      line(counts([]), null, now),
      line(counts(['USED'], 1, true), projection(), now),
      line(registered, projection([activity()]), now),
      line(registered, null, now, true),
    ];
    expect(JSON.stringify(readings.map((r) => [r, r.stages.map(stageWord)]))).not.toMatch(
      /not tracked/i,
    );
  });
});
