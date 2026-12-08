import { describe, expect, it } from 'vitest';
import {
  checking,
  nextHref,
  organisingStanding,
  summaryOf,
  type OrganisingGroup,
  type OrganisingReads,
} from '../../apps/web/app/account/delegation-hub/organising-model';
import { boardingCounts, type ProgrammeGlanceSource } from '../../apps/web/lib/programme-room';

// The Organising list groups a programme only from its own reads (owner, 6 Dec 2026). Needs you is applications
// waiting, plan overlaps, activities to review or no invitation sent yet; On track is checked and none of those;
// Finished is archived or a recorded end day before today (UTC). Nothing is claimed before the reads arrive.
const today = new Date('2026-12-06T10:00:00Z');
const counts = (invitations: ('ISSUED' | 'USED')[], registered = 0, more = false) =>
  boardingCounts({
    invitations: invitations.map((status) => ({ status })),
    registrations: Array.from({ length: registered }, () => ({ status: 'REGISTERED' as const })),
    moreInvitations: more,
    moreRegistrations: false,
  });
const projection = (over: Partial<ProgrammeGlanceSource> = {}): ProgrammeGlanceSource => ({
  readiness: { activeParticipants: 2, readyParticipants: 2 },
  meetings: { state: 'NOT_SHARED', scheduled: null, qualifiedHeld: null },
  agenda: [],
  conflicts: [],
  context: null,
  ...over,
});
const reads = (over: Partial<OrganisingReads> = {}): OrganisingReads => ({
  counts: counts(['USED', 'USED'], 2),
  projection: null,
  applications: null,
  ...over,
});

describe('organisingStanding groups', () => {
  it('claims nothing until the reads arrive', () => {
    const state = organisingStanding(null, today);
    expect(state).toEqual(checking);
    expect(state.group).toBe('unchecked');
    expect(state.next).toBeNull();
    expect(state.dots).toEqual([]);
  });

  it('needs you: applications waiting, with the answer button leading to the page view', () => {
    const state = organisingStanding(
      reads({ applications: { applications: 4, awaiting: 4 } }),
      today,
    );
    expect(state.group).toBe('needs');
    expect(state.line).toBe('4 of 4 applications are waiting for your answer');
    expect(state.next).toEqual({ button: 'Answer 4 Applications', target: 'page' });
  });

  it('needs you: a plan overlap and an activity to review lead to the plan view', () => {
    const overlap = organisingStanding(
      reads({ projection: projection({ conflicts: [{}] }) }),
      today,
    );
    expect(overlap.group).toBe('needs');
    expect(overlap.next).toEqual({ button: 'Resolve 1 Overlap', target: 'plan' });
    const review = organisingStanding(
      reads({ projection: projection({ agenda: [{ scheduled: true, needsReview: true }] }) }),
      today,
    );
    expect(review.group).toBe('needs');
    expect(review.next).toEqual({ button: 'Review 1 Activity', target: 'plan' });
  });

  it('needs you: no invitation sent yet, at stage 2 of 6', () => {
    const state = organisingStanding(reads({ counts: counts([]) }), today);
    expect(state.group).toBe('needs');
    expect(state.stage).toBe('Stage 2 of 6: Invite');
    expect(state.next).toEqual({ button: 'Invite Participants', target: 'people' });
  });

  it('a list longer than the page is not "no invitations", so it does not ask for invitations', () => {
    const state = organisingStanding(reads({ counts: counts([], 0, true) }), today);
    expect(state.group).toBe('onTrack');
  });

  it('on track: checked, and none of those; the button opens the programme as it is', () => {
    const state = organisingStanding(reads(), today);
    expect(state.group).toBe('onTrack');
    expect(state.next).toEqual({ button: 'Open', target: null });
    expect(state.line).toBe('2 registered');
  });

  it('participants who are not ready yet do not move a programme to Needs you', () => {
    const state = organisingStanding(
      reads({
        projection: projection({ readiness: { activeParticipants: 3, readyParticipants: 1 } }),
      }),
      today,
    );
    expect(state.group).toBe('onTrack');
  });

  it('finished: archived, with or without reads', () => {
    expect(organisingStanding(null, today, true)).toMatchObject({
      group: 'finished',
      line: 'Archived',
      dots: [],
    });
    expect(organisingStanding(reads(), today, true)).toMatchObject({
      group: 'finished',
      line: 'Archived',
    });
  });

  it('finished: the recorded end day is before today in UTC; the end day itself is not finished', () => {
    const ending = (endsAt: string) =>
      organisingStanding(
        reads({
          projection: projection({
            context: { startsAt: '2026-11-01T00:00:00Z', endsAt, timezone: 'UTC' },
          }),
        }),
        today,
      );
    expect(ending('2026-12-05T23:59:59Z')).toMatchObject({
      group: 'finished',
      line: 'Ended 5 Dec 2026',
      dates: '1 Nov 2026 to 5 Dec 2026',
    });
    expect(ending('2026-12-06T00:00:00Z').group).toBe('onTrack');
    expect(ending('2027-03-01T00:00:00Z').group).toBe('onTrack');
  });

  it('no dates recorded is On track, never inferred finished', () => {
    expect(
      organisingStanding(reads({ projection: projection({ context: null }) }), today).group,
    ).toBe('onTrack');
  });
});

describe('organisingStanding stages', () => {
  it('draws six dots; the stage after Register is the current one, with no record behind it', () => {
    const state = organisingStanding(reads({ counts: counts(['USED'], 1) }), today);
    expect(state.dots.map((dot) => dot.state)).toEqual([
      'done',
      'done',
      'done',
      'now',
      'later',
      'later',
    ]);
    expect(state.stage).toBe('Stage 4 of 6: Plan the days');
  });

  it('says the stage the records show as current', () => {
    const state = organisingStanding(reads({ counts: counts(['ISSUED'], 0) }), today);
    expect(state.stage).toBe('Stage 3 of 6: Register');
    expect(state.dots.map((dot) => dot.state)).toEqual([
      'done',
      'done',
      'now',
      'later',
      'later',
      'later',
    ]);
  });
});

describe('what a card never says', () => {
  it('carries no money or participant detail', () => {
    const states = [
      organisingStanding(reads({ applications: { applications: 2, awaiting: 1 } }), today),
      organisingStanding(reads(), today),
      organisingStanding(reads({ counts: counts([]) }), today),
      organisingStanding(null, today, true),
    ];
    const text = JSON.stringify(states);
    expect(text).not.toMatch(/\b(USD|EUR|CNY|GBP|fee|payment|price)\b/i);
    expect(text).not.toMatch(/@|invitation code|token/i);
    expect(text).not.toMatch(/ — | – /);
  });
});

describe('nextHref', () => {
  it('uses the room hash for a view and the plain address for Open', () => {
    expect(nextHref('/account/delegations/w1', 'p1', 'people')).toBe(
      '/account/delegations/w1#p1-people',
    );
    expect(nextHref('/account/delegations/w1', 'p1', null)).toBe('/account/delegations/w1');
  });
  it('in the earlier room sends the applications decision to the public page view', () => {
    expect(nextHref('/account/delegations/w1', 'p1', 'page', false)).toBe(
      '/account/delegations/w1#p1-page',
    );
    expect(nextHref('/account/delegations/w1', 'p1', 'plan')).toBe(
      '/account/delegations/w1#p1-plan',
    );
  });
  it('in the organising room is always the plain address: the room lands on the stage that asks, so no button repeats a stage address', () => {
    for (const target of ['page', 'plan', 'people', null] as const)
      expect(nextHref('/account/delegations/w1', 'p1', target, true)).toBe(
        '/account/delegations/w1',
      );
  });
});

describe('organisingStanding why', () => {
  it('names the cause only where the decision names one', () => {
    expect(
      organisingStanding(reads({ applications: { applications: 4, awaiting: 4 } }), today).why,
    ).toBe('People applied and are waiting for your yes or no.');
    expect(organisingStanding(reads({ counts: counts([]) }), today).why).toBe(
      'No invitations are recorded yet.',
    );
    expect(
      organisingStanding(reads({ projection: projection({ conflicts: [{}] }) }), today).why,
    ).toBe('Some activities in your plan overlap.');
    expect(
      organisingStanding(
        reads({ projection: projection({ agenda: [{ scheduled: true, needsReview: true }] }) }),
        today,
      ).why,
    ).toBe('Some activities are waiting for your review.');
  });

  it('has no cause, so no Why line, for programmes that need nothing, are finished or are unchecked', () => {
    expect(organisingStanding(reads(), today).why).toBeNull();
    expect(organisingStanding(null, today).why).toBeNull();
    expect(organisingStanding(null, today, true).why).toBeNull();
    expect(organisingStanding(reads(), today, true).why).toBeNull();
  });
});

describe('organisingStanding recorded stages', () => {
  it('draws the stages before the current one filled, and marks only those with a record as recorded', () => {
    const dots = organisingStanding(reads({ counts: counts(['USED'], 1) }), today).dots;
    expect(dots.map((dot) => dot.recorded)).toEqual([true, true, true, false, false, false]);
    expect(dots.map((dot) => dot.state)).toEqual(['done', 'done', 'done', 'now', 'later', 'later']);
  });

  it('a stage that is Later because the one before is current has no record yet', () => {
    const dots = organisingStanding(reads({ counts: counts([]) }), today).dots;
    expect(dots[1]).toMatchObject({ key: 'invite', state: 'now', recorded: false });
    expect(dots[2]).toMatchObject({ key: 'register', state: 'later', recorded: false });
    expect(dots[3]).toMatchObject({ key: 'plan', state: 'later', recorded: false });
  });

  it('never says Not tracked yet', () => {
    const states = [
      organisingStanding(reads({ counts: counts(['USED'], 1) }), today),
      organisingStanding(reads({ counts: counts([], 0, true) }), today),
      organisingStanding(reads(), today, true),
    ];
    expect(JSON.stringify(states)).not.toMatch(/Not tracked/i);
  });
});

describe('summaryOf', () => {
  const groups = (n: Partial<Record<OrganisingGroup, number>>) =>
    (['needs', 'onTrack', 'finished', 'unchecked'] as const).map((group) => ({
      group,
      entries: { length: n[group] ?? 0 },
    }));

  it('counts each group, in singular and plural', () => {
    expect(summaryOf(groups({ needs: 2, onTrack: 3, finished: 1 }))).toBe(
      '2 programmes need you · 3 on track · 1 finished',
    );
    expect(summaryOf(groups({ needs: 1 }))).toBe('1 programme needs you');
  });

  it('says nothing needs the owner only when every programme has been checked', () => {
    expect(summaryOf(groups({ onTrack: 2 }))).toBe('Nothing needs you right now · 2 on track');
    expect(summaryOf(groups({ onTrack: 2, unchecked: 1 }))).toBe('2 on track · 1 being checked');
  });

  it('never counts an unchecked programme as needing nothing, and adds how many are being checked', () => {
    expect(summaryOf(groups({ needs: 1, unchecked: 2 }))).toBe(
      '1 programme needs you · 2 being checked',
    );
    expect(summaryOf(groups({ unchecked: 3 }))).toBe('3 being checked');
  });

  it('is empty with no programme', () => {
    expect(summaryOf(groups({}))).toBe('');
  });
});
