import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  boardingCounts,
  checklistTermsFrom,
  roomGroups,
  roomGroupsV2,
  roomViewLabels,
  roomViewLabelsV2,
} from '../../apps/web/lib/programme-room';
import { uxSwitchOn } from '../../apps/web/lib/ux-switches';
import { v18ProgrammeRoomWords } from '../../apps/web/lib/ux/account-v18-words';
import { SixSteps } from '../../apps/web/app/account/delegations/programme-six-steps';

const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (type: unknown, props?: unknown) => unknown;
const render = web('react-dom/server').renderToStaticMarkup as (element: unknown) => string;

const source = (path: string) => readFileSync(`apps/web/app/account/delegations/${path}`, 'utf8');

// The organising room (CORRIDRA_UX_ROOM_V2, owner 6 Dec 2026): five views with their names kept, each thing in one place.
describe('the organising room groups', () => {
  it('keep the five view names exactly, in both rooms', () => {
    const names = [
      'Overview',
      'Participants and eligibility',
      'Programme and meetings',
      'Terms and fees',
      'Results',
    ];
    expect(roomGroups.map((group) => group.label)).toEqual(names);
    expect(roomGroupsV2.map((group) => group.label)).toEqual(names);
  });
  it('put the public page in Overview, eligibility and companies with the people, reminders under the plan and the report in Results', () => {
    const members = (key: string) => roomGroupsV2.find((group) => group.key === key)!.members;
    expect(members('overview')).toEqual(['overview', 'page']);
    expect(members('people')).toEqual(['people', 'applications', 'eligibility', 'companies']);
    expect(members('plan')).toEqual(['plan', 'reminders', 'agenda']);
    expect(members('terms')).toEqual(['terms', 'money']);
    expect(members('results')).toEqual(['report', 'results']);
    expect(roomViewLabelsV2.page).toBe('Public page');
    expect(roomViewLabelsV2.eligibility).toBe('Who can take part and how many');
  });
  it('leave the earlier room as it was', () => {
    expect(roomGroups.find((group) => group.key === 'people')!.members).toEqual([
      'people',
      'companies',
      'page',
    ]);
    expect(roomViewLabels.page).toBe('Public page and applications');
  });
  it('every section of the earlier room is still held by exactly one group of the new room', () => {
    const before = roomGroups.flatMap((group) => group.members as readonly string[]);
    const after = roomGroupsV2.flatMap((group) => group.members as readonly string[]);
    for (const member of before)
      expect(
        after.filter((m) => m === member),
        member,
      ).toHaveLength(1);
  });
});

describe('the organising room switch', () => {
  it('is on unless the setting is exactly "false"', () => {
    expect(uxSwitchOn('CORRIDRA_UX_ROOM_V2', {})).toBe(true);
    expect(uxSwitchOn('CORRIDRA_UX_ROOM_V2', { CORRIDRA_UX_ROOM_V2: 'false' })).toBe(false);
    expect(uxSwitchOn('CORRIDRA_UX_ROOM_V2', { CORRIDRA_UX_ROOM_V2: 'FALSE' })).toBe(true);
  });
  it('reaches the room through the page, and off draws the earlier room with its Reload buttons', () => {
    expect(source('[workspaceId]/page.tsx')).toContain(
      "roomV2={v18 && uxSwitchOn('CORRIDRA_UX_ROOM_V2')}",
    );
    const list = source('customer-programmes.tsx');
    expect(list).toContain('roomV2 = false,');
    expect(list).toContain('const room2 = roomV2 && roomEnabled;');
    // Off, the Reload button of the page, the refresh of the next step and every earlier tab stay.
    expect(list).toContain("status !== 'denied' && !room2");
    expect(source('programme-room.tsx')).toContain(
      'onRefresh={reading && !roomV2 ? refresh : undefined}',
    );
    expect(source('programme-terms.tsx')).toContain('{!part && (');
  });
});

describe('the places command', () => {
  it('is sent by one form, with the payload the Capacity tab sent', () => {
    const terms = source('programme-terms.tsx');
    expect(terms.match(/<h5>Set places<\/h5>/g)).toHaveLength(1);
    const places = terms.slice(
      terms.indexOf('function savePlaces()'),
      terms.indexOf('function saveOwner'),
    );
    expect(places).toContain("'places'");
    for (const key of ['expectedVersion', 'minimum', 'maximum', 'waitlist', 'reason'])
      expect(places, key).toContain(key);
    // The room's plan part has no second form for the places.
    const coordination = source('programme-coordination.tsx');
    expect(coordination).toContain('{!part && (');
    expect(coordination).toContain('Save Capacity');
  });
});

// The room's guide (owner, 6 and 7 Dec 2026): a purpose under each view name, "Your six steps" in place of the checklist,
// the planning note, and a header with nothing loose in it.
describe('the room guide', () => {
  const room = source('programme-room.tsx');
  it('says one purpose under each of the five view names, word for word, and keeps the names', () => {
    expect(v18ProgrammeRoomWords.purposes).toEqual({
      overview: 'The programme at a glance: where you are, the public page and the dates.',
      people:
        'Invite people, answer applications, and set who may take part and how many places there are.',
      plan: 'Your own plan for the days: tasks, a timed agenda and attendance.',
      terms: 'What participants agree to, and the money you record. Corridra moves no money.',
      results:
        'What came out of the programme, as reported by you and by participants who chose to share.',
    });
    expect(Object.keys(v18ProgrammeRoomWords.purposes)).toEqual(roomGroupsV2.map((g) => g.key));
    // The purpose is drawn only in the organising room, under the view's own title.
    expect(room).toMatch(
      /\{roomV2 \? \(\s+<p\s+id=\{`\$\{programmeId\}-\$\{item.key\}-purpose`\}\s+className="room-group-purpose"/,
    );
  });
  it('draws the six steps in the organising room and keeps the checklist for the earlier room', () => {
    expect(room.match(/<SixSteps /g)).toHaveLength(2);
    expect(room.match(/<Checklist rows=\{checklist\} \/>/g)).toHaveLength(2);
    expect(room.match(/inRoomV2 \? \(\n\s+<SixSteps/g)).toHaveLength(2);
  });
  it("opens a view with the room's own choose, writes #<programme id>-<view> and keeps the title focus", () => {
    expect(room).toContain('panels[key] ? () => choose(key) : undefined');
    // The organising room focuses the visible purpose line (the title is for assistive technology); the earlier room, the title.
    expect(room).toContain("`${programmeId}-${arrived}-${roomV2 ? 'purpose' : 'title'}`");
    expect(room).toContain('className="room-group-purpose"');
    expect(room).toContain('tabIndex={-1}');
    // The address follows every view choice, tabs and steps alike, in the organising room only.
    expect(room).toContain('if (!roomV2 || addressed.current === lens) return;');
    expect(room).toContain('#${programmeId}-${lens}');
  });
  it('gives the planning note under "Planning record only" in the organising room only, and keeps the sample tag', () => {
    const list = source('customer-programmes.tsx');
    expect(list).toContain("'Planning record only · Sample data'");
    expect(list).toMatch(/\{room2 && \(\s*<p className="programme-planning-note">/);
    expect(v18ProgrammeRoomWords.planningNote).toBe(
      'This page is for planning. These are your own records. Corridra does not collect, hold or send money.',
    );
  });
  it("leaves no loose New Programme or Show Archived Programmes in a chosen programme's room, and keeps the Undo flow", () => {
    const list = source('customer-programmes.tsx');
    expect(list).toContain('{!tabsBeside && !(room2 && chosenProgramme && !creating) && (');
    expect(list).toContain('{lifecycleReady && !(room2 && chosenProgramme) && (');
    expect(list).toContain('Programme archived: {archivedNotice.name}.');
    expect(list).toContain('onClick={() => void undoArchive()}');
    expect(list).toContain('was archived by someone else while you were renaming it');
    // The privacy sentence is drawn once, at the foot.
    expect(list.match(/Programme administration does not grant access/g)).toHaveLength(1);
  });
  it('reads "Delegations · Organising · For <workspace>" in the organising room and the old line without it', () => {
    const page = source('[workspaceId]/page.tsx');
    expect(page).toContain("const organisingRoom = v18 && uxSwitchOn('CORRIDRA_UX_ROOM_V2');");
    expect(page).toContain("here={business ? `Organising · For ${business}` : 'Organising'}");
    expect(page).toContain("here={business ? `Organise · For ${business}` : 'Organise'}");
    // The organising room's way back lands on the Organising tab; the earlier line goes to the hub as pinned.
    expect(page).toContain('href={`${delegationHubPath}?tab=organising`}');
    expect(page).toContain('<DelegationContext here={business ? `Organise');
  });
});

describe('the six steps', () => {
  const counts = boardingCounts({
    invitations: [{ status: 'USED' }, { status: 'ISSUED' }],
    registrations: [{ status: 'REGISTERED' }],
    moreInvitations: false,
    moreRegistrations: false,
  });
  const open = () => () => {};
  const draw = (over: Record<string, unknown> = {}) =>
    render(
      createElement(SixSteps, {
        counts,
        projection: null,
        terms: null,
        onChoose: open,
        ...over,
      }),
    );
  it('names the six stages in order, with the states Done, Now and Not tracked yet from the records', () => {
    const html = draw();
    const names = [...html.matchAll(/<b>([^<]+)<\/b>/g)].map((m) => m[1]);
    expect(names).toEqual(['Set up', 'Invite', 'Register', 'Plan the days', 'Run', 'Report']);
    expect(html).toContain('Your six steps');
    expect(html.match(/data-state="done"/g)).toHaveLength(2);
    expect(html.match(/data-state="now"/g)).toHaveLength(1);
    expect(html.match(/data-state="notTracked"/g)).toHaveLength(3);
    expect(html.match(/Corridra has no record of this stage\./g)).toHaveLength(3);
  });
  it('shows Later for the stage after Now and never calls a stage without a record Done', () => {
    const none = boardingCounts({
      invitations: [],
      registrations: [],
      moreInvitations: false,
      moreRegistrations: false,
    });
    const html = draw({ counts: none });
    expect(html).toContain('>Later<');
    expect(html.match(/data-state="done"/g)).toHaveLength(1);
    const unread = draw({ counts: null });
    expect(unread.match(/data-state="done"/g)).toHaveLength(1);
    expect(unread.match(/data-state="notTracked"/g)).toHaveLength(5);
  });
  it('has one secondary button per step, named "{label}, step {n}: {name}", and opens Terms, Participants, Programme and Results', () => {
    const asked: string[] = [];
    const html = draw({ onChoose: (key: string) => (asked.push(key), () => {}) });
    // Six step buttons and the one See All 6 Steps fold.
    expect(html.match(/<button /g)).toHaveLength(7);
    expect(html.match(/button-secondary/g)).toHaveLength(6);
    expect(html).toContain('aria-label="Open Terms and Fees, step 1: Set up"');
    expect(html).toContain('aria-label="Invite Participants, step 2: Invite"');
    expect(html).toContain('aria-label="Open Participants, step 3: Register"');
    expect(html).toContain('aria-label="Open Programme and Meetings, step 4: Plan the days"');
    expect(html).toContain('aria-label="Open Programme and Meetings, step 5: Run"');
    expect(html).toContain('aria-label="Open Results, step 6: Report"');
    expect(asked).toEqual(['terms', 'people', 'people', 'plan', 'plan', 'results']);
  });
  it('draws no button for a view the programme does not have', () => {
    const html = draw({ onChoose: () => undefined });
    expect(html.match(/<button /g)).toHaveLength(1);
    expect(html).not.toContain('button-secondary');
    expect(html).toContain('Set up');
  });
  it('says Not measured yet for terms when the terms read failed, and Set once it answered', () => {
    expect(draw({ terms: null })).toContain('Terms: Not measured yet');
    const terms = checklistTermsFrom({
      terms: { current: {} },
      places: { minimum: null, maximum: null },
    });
    expect(draw({ terms })).toContain('Terms: Set');
  });
  it('shows the step the programme is at and folds the other five behind See All 6 Steps', () => {
    const html = draw();
    // Register is Now, so it is the one shown; the other five rows carry the hidden attribute.
    const rows = [...html.matchAll(/<li ([^>]*)>/g)].map((m) => m[1]!);
    expect(rows).toHaveLength(6);
    expect(rows.filter((attrs) => !attrs.includes('hidden'))).toHaveLength(1);
    expect(rows[2]).not.toContain('hidden');
    expect(rows[2]).toContain('aria-current="step"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('See All 6 Steps');
    // Without a Now stage the first stage without a record is the one shown.
    const unread = [...draw({ counts: null }).matchAll(/<li ([^>]*)>/g)].map((m) => m[1]!);
    expect(unread[1]).not.toContain('hidden');
    expect(unread.filter((attrs) => !attrs.includes('hidden'))).toHaveLength(1);
  });
});
