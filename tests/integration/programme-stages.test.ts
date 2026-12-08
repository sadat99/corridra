import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { v18StageSectionWords } from '../../apps/web/lib/ux/account-v18-words';
import {
  boardingCounts,
  roomGroups,
  roomGroupsV2,
  roomViewLabelsV2,
  type BoardingCounts,
  type ProgrammeGlanceSource,
} from '../../apps/web/lib/programme-room';
import {
  landingStage,
  programmeStageLine,
  roomStages,
  sectionDomId,
  sectionOfAddress,
  stageNext,
  stageOfAddress,
  stageTiles,
  stageWord,
  type ProgrammeStageLine,
  type StageReads,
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

describe('roomStages', () => {
  it('lists the six stages in the order of the work, with the numbers and names of the progress line', () => {
    expect(roomStages.map((stage) => [stage.number, stage.key, stage.label])).toEqual([
      [1, 'setup', 'Set up'],
      [2, 'invite', 'Invite'],
      [3, 'register', 'Register'],
      [4, 'plan', 'Plan the days'],
      [5, 'run', 'Run'],
      [6, 'report', 'Report'],
    ]);
  });

  it('holds every section of the earlier rooms exactly once', () => {
    const held = roomStages.flatMap((stage) => stage.members as readonly string[]);
    expect(new Set(held).size).toBe(held.length);
    for (const group of [...roomGroups, ...roomGroupsV2])
      for (const member of group.members) expect(held, member).toContain(member);
    for (const member of Object.keys(roomViewLabelsV2)) expect(held, member).toContain(member);
  });

  it('opens an old address on the stage that now holds its section', () => {
    const lands: Record<string, string> = {
      overview: 'setup',
      eligibility: 'setup',
      terms: 'setup',
      page: 'setup',
      people: 'invite',
      applications: 'register',
      companies: 'register',
      plan: 'plan',
      agenda: 'plan',
      reminders: 'plan',
      money: 'run',
      report: 'report',
      results: 'report',
    };
    for (const [old, stage] of Object.entries(lands)) expect(stageOfAddress(old), old).toBe(stage);
    // A stage key names itself, and anything else names nothing.
    for (const stage of roomStages) expect(stageOfAddress(stage.key)).toBe(stage.key);
    expect(stageOfAddress('nonsense')).toBeNull();
    expect(stageOfAddress('')).toBeNull();
  });
});

describe('the sections of each stage', () => {
  it('holds the sections of the J16 table, in the order the work is done', () => {
    expect(
      roomStages.map((stage) => [stage.key, stage.sections.map((section) => section.key)]),
    ).toEqual([
      ['setup', ['overview', 'eligibility', 'terms', 'page']],
      ['invite', ['invitations', 'share']],
      ['register', ['applications', 'registered', 'companies']],
      ['plan', ['tasks', 'agenda', 'reminders', 'charges']],
      ['run', ['attendance', 'payments', 'open']],
      ['report', ['totals', 'report', 'results', 'actions']],
    ]);
  });

  it('holds each section once, under one id, and each draws its own title and one why line', () => {
    const keys = roomStages.flatMap((stage) => stage.sections.map((section) => section.key));
    expect(new Set(keys).size).toBe(keys.length);
    const ids = keys.map((key) => sectionDomId('p1', key));
    expect(new Set(ids).size).toBe(ids.length);
    // No section id repeats a stage id (`p1-report` is the stage, `p1-programme-report` the programme report).
    for (const stage of roomStages) expect(ids).not.toContain(`p1-${stage.key}`);
    for (const stage of roomStages)
      for (const section of stage.sections) {
        if (section.key === 'actions') continue;
        const text = v18StageSectionWords[section.key];
        expect(text.title.length, section.key).toBeGreaterThan(0);
        expect(text.why.length, section.key).toBeGreaterThan(0);
        expect(text.why, section.key).not.toMatch(/\u2014|\u2013|Synthetic/);
      }
  });

  it('opens an address on the stage and the section that hold the old thing', () => {
    const lands: Record<string, string | null> = {
      people: 'invitations',
      plan: null,
      money: 'payments',
      terms: 'terms',
      results: 'results',
      applications: 'applications',
      share: 'share',
      setup: null,
      report: null,
      nonsense: null,
    };
    for (const [old, section] of Object.entries(lands))
      expect(sectionOfAddress(old), old).toBe(section);
    for (const stage of roomStages)
      for (const section of stage.sections) expect(stageOfAddress(section.key)).toBe(stage.key);
  });

  it('is drawn by the room: every section has a panel in the builder, and no panel is left without a place', () => {
    const builder = readFileSync(
      'apps/web/app/account/delegations/customer-programmes.tsx',
      'utf8',
    );
    const stageBlock = builder.slice(builder.indexOf('    return {\n      overview,'));
    for (const stage of roomStages)
      for (const section of stage.sections) {
        if (section.key === 'actions') continue;
        expect(stageBlock, section.key).toMatch(new RegExp(`\\b${section.key}\\b`));
      }
  });
});

describe('where the room opens and what each stage says', () => {
  const reads = (over: Partial<StageReads> = {}): StageReads => ({
    counts: registered,
    projection: null,
    applications: null,
    terms: null,
    ...over,
  });

  it('an archived programme lands on Report whatever else asks, and an unarchived one does not', () => {
    expect(landingStage(reads({ counts: null }), now, true)).toBe('report');
    expect(landingStage(reads({ counts: counts([]) }), now, true)).toBe('report');
    expect(landingStage(reads({ counts: counts([]) }), now, false)).toBe('invite');
  });

  it('opens on Set up without counts', () => {
    expect(landingStage(reads({ counts: null }), now)).toBe('setup');
  });

  it('opens on the stage of the first thing that asks the owner', () => {
    expect(landingStage(reads({ counts: counts([]) }), now)).toBe('invite');
    expect(landingStage(reads({ applications: { applications: 3, awaiting: 2 } }), now)).toBe(
      'register',
    );
    const overlapping = projection([activity()]);
    expect(landingStage(reads({ projection: { ...overlapping, conflicts: [{}] } }), now)).toBe(
      'plan',
    );
    // Applications come before a plan that needs review.
    expect(
      landingStage(
        reads({
          applications: { applications: 1, awaiting: 1 },
          projection: { ...overlapping, conflicts: [{}] },
        }),
        now,
      ),
    ).toBe('register');
  });

  it('opens on the stage the programme is at when nothing asks the owner', () => {
    expect(landingStage(reads(), now)).toBe('plan');
    expect(landingStage(reads({ counts: counts(['ISSUED'], 0) }), now)).toBe('register');
    const done = projection([
      activity({ startsAt: '2026-12-01T09:00:00Z', endsAt: '2026-12-01T17:00:00Z' }),
    ]);
    expect(landingStage(reads({ projection: done }), now)).toBe('report');
  });

  it('gives each stage one Next Step with a button to the stage after it, and none at Report', () => {
    const to = roomStages.map((stage) => stageNext(stage.key, reads()).action);
    expect(to.map((action) => action && action.kind === 'stage' && action.to)).toEqual([
      'invite',
      'register',
      'plan',
      'run',
      'report',
      null,
    ]);
    expect(stageNext('invite', reads()).action).toMatchObject({ label: 'Go to Register' });
    expect(stageNext('register', reads()).action).toMatchObject({ label: 'Go to Plan the Days' });
  });

  it('turns the Register step into answering the applications while some wait, and says how many', () => {
    const waiting = stageNext(
      'register',
      reads({ applications: { applications: 3, awaiting: 2 } }),
    );
    expect(waiting.line).toBe('2 applications are waiting for your answer.');
    expect(waiting.action).toEqual({ kind: 'answer', label: 'Answer 2 Applications' });
    expect(
      stageNext('register', reads({ applications: { applications: 1, awaiting: 1 } })).line,
    ).toBe('1 application is waiting for your answer.');
    const none = stageNext('register', reads({ applications: { applications: 1, awaiting: 0 } }));
    expect(none.line).toBe('No applications are waiting for your answer.');
    expect(none.action).toMatchObject({ kind: 'stage', to: 'plan' });
  });

  it('draws tiles only at Invite, Register and Report, and says "Not measured yet" for a count it has not read, never zero', () => {
    for (const stage of ['setup', 'plan', 'run'] as const)
      expect(stageTiles(stage, reads())).toEqual([]);
    const invite = stageTiles(
      'invite',
      reads({
        applications: { applications: 3, awaiting: 2 },
        terms: { termsSet: true, minimum: 8, maximum: 20 },
      }),
    );
    expect(invite.map((tile) => [tile.label, tile.value])).toEqual([
      ['Invitations', '2'],
      ['Applications to answer', '2'],
      ['Registered', '2'],
      ['Places', '20'],
    ]);
    const unread = stageTiles('invite', reads({ counts: null }));
    expect(unread.map((tile) => [tile.value, tile.known])).toEqual([
      ['Not measured yet', false],
      ['Not measured yet', false],
      ['Not measured yet', false],
      ['Not measured yet', false],
    ]);
    const partial = stageTiles('register', reads({ counts: counts(['USED'], 1, true) }));
    expect(partial.find((tile) => tile.key === 'registered')).toMatchObject({ known: false });
    const register = stageTiles(
      'register',
      reads({ terms: { termsSet: true, minimum: null, maximum: 20 } }),
    );
    expect(register.find((tile) => tile.key === 'placesTaken')).toMatchObject({ value: '2 of 20' });
    expect(stageTiles('report', reads()).map((tile) => tile.label)).toEqual(['Registered']);
    expect(
      stageTiles('invite', reads({ terms: { termsSet: false, minimum: null, maximum: null } })).at(
        -1,
      ),
    ).toMatchObject({ value: 'No limit' });
  });
});
