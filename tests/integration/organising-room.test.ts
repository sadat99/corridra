import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  boardingCounts,
  checklistTermsFrom,
  programmeGlanceCounts,
  roomGroups,
  roomGroupsV2,
  roomViewLabels,
  roomViewLabelsV2,
} from '../../apps/web/lib/programme-room';
import { uxSwitchOn } from '../../apps/web/lib/ux-switches';
import { v18ProgrammeRoomWords } from '../../apps/web/lib/ux/account-v18-words';
import { ProgrammeStageRow } from '../../apps/web/app/account/delegations/programme-stage-v18';
import { ProgrammeRoom } from '../../apps/web/app/account/delegations/programme-room';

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
    const room = source('programme-room.tsx');
    expect(room).toContain('onRefresh={reading ? refresh : undefined}');
    // The organising room is drawn by stage and has no refresh at all; the earlier room is the other branch.
    expect(room).toContain('<RoomStages');
    expect(room).not.toContain('onRetry={reading && roomV2 ? refresh : undefined}');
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

// The room's guide (owner, 6 and 7 Dec 2026): a purpose under each view name, stage links in place of "Your six steps",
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
    // The earlier room draws no purpose line; the organising room is drawn by stage (RoomStages).
    expect(room).not.toContain('room-group-purpose');
    expect(room).toContain('<RoomStages');
  });
  it('draws no "Your six steps" card and keeps the checklist for the earlier room only', () => {
    expect(room).not.toContain('SixSteps');
    expect(room.match(/<Checklist rows=\{checklist\} \/>/g)).toHaveLength(2);
    expect(room.match(/!inRoomV2 && checklist.length > 0 \? <Checklist/g)).toHaveLength(2);
  });
  it("opens a view with the room's own choose, writes #<programme id>-<view> and keeps the title focus", () => {
    const stages = source('programme-stages.tsx');
    expect(stages).toContain('.filter((stage) => stages[stage.key])');
    expect(stages).toContain('open: () => onChoose(stage.key)');
    expect(room).toContain('onChoose={choose}');
    // The organising room focuses the title of the Next Step card, which is first under the stages; the earlier room, the title.
    expect(room).toContain("roomV2 ? 'next-title' : `${arrived}-title`");
    expect(stages).toContain('id={`${programmeId}-next-title`}');
    expect(stages).toContain('tabIndex={-1}');
    // The address follows every stage choice, in the organising room only.
    expect(room).toContain('if (!roomV2 || !lens || addressed.current === lens) return;');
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

describe('the stage bar links', () => {
  const counts = boardingCounts({
    invitations: [{ status: 'USED' }, { status: 'ISSUED' }],
    registrations: [{ status: 'REGISTERED' }],
    moreInvitations: false,
    moreRegistrations: false,
  });
  const views: Record<string, string> = {
    terms: 'Terms and fees',
    people: 'Participants and eligibility',
    plan: 'Programme and meetings',
    results: 'Results',
  };
  const links = (
    asked: string[] = [],
    keys = ['setup', 'invite', 'register', 'plan', 'run', 'report'],
  ) => {
    const to: Record<string, string> = {
      setup: 'terms',
      invite: 'people',
      register: 'people',
      plan: 'plan',
      run: 'plan',
      report: 'results',
    };
    return Object.fromEntries(
      keys.map((key) => [key, { view: views[to[key]!]!, open: () => asked.push(to[key]!) }]),
    );
  };
  const draw = (over: Record<string, unknown> = {}) =>
    render(createElement(ProgrammeStageRow, { counts, projection: null, links: links(), ...over }));
  it('names each stage, its state and the view it opens, from the records', () => {
    const html = draw();
    expect(html).toContain('aria-label="Set up, Done, opens Terms and fees"');
    expect(html).toContain('aria-label="Invite, Done, opens Participants and eligibility"');
    expect(html).toContain('aria-label="Register, Now, opens Participants and eligibility"');
    expect(html).toContain(
      'aria-label="Plan the days, Not tracked yet, opens Programme and meetings"',
    );
    expect(html).toContain('aria-label="Report, Not tracked yet, opens Results"');
    expect(html.match(/<button /g)).toHaveLength(6);
    expect(html).not.toContain('Corridra has no record of this stage.');
  });
  it('leaves a stage whose view does not exist as plain text', () => {
    const html = draw({ links: links([], ['invite', 'register']) });
    expect(html.match(/<button /g)).toHaveLength(2);
    expect(html).toContain('Plan the days');
  });
  it('draws no button without links (the earlier room) and none while the room is checking', () => {
    expect(draw({ links: undefined }).match(/<button /g)).toBeNull();
    expect(draw({ checking: true }).match(/<button /g)).toBeNull();
  });
  it('words the link name from one string', () => {
    expect(v18ProgrammeRoomWords.stageLinkName('Invite', 'Done', 'Results')).toBe(
      'Invite, Done, opens Results',
    );
  });
});

describe('the Overview counts', () => {
  const read = boardingCounts({
    invitations: [{ status: 'USED' }, { status: 'ISSUED' }, { status: 'ISSUED' }],
    registrations: [{ status: 'REGISTERED' }],
    moreInvitations: false,
    moreRegistrations: false,
  });
  const terms = checklistTermsFrom({
    terms: { current: {} },
    places: { minimum: 5, maximum: 40 },
  });
  it('gives Invited, Applied, Registered and Places from the reads the room already has', () => {
    expect(programmeGlanceCounts(read, { applications: 7, awaiting: 2 }, terms)).toEqual([
      { key: 'invited', label: 'Invited', value: '3' },
      { key: 'applied', label: 'Applied', value: '7' },
      { key: 'registered', label: 'Registered', value: '1' },
      { key: 'places', label: 'Places', value: '40' },
    ]);
  });
  it('leaves out a count that is not known, never a zero, and is empty when none is known', () => {
    expect(programmeGlanceCounts(null, null, null)).toEqual([]);
    const partial = { ...read, complete: false };
    expect(programmeGlanceCounts(partial, null, null)).toEqual([]);
    const some = programmeGlanceCounts(read, null, null).map((row) => row.key);
    expect(some).toEqual(['invited', 'registered']);
    expect(
      programmeGlanceCounts(
        null,
        { applications: 0, awaiting: 0 },
        checklistTermsFrom({ terms: { current: null }, places: { minimum: null, maximum: null } }),
      ),
    ).toEqual([
      { key: 'applied', label: 'Applied', value: '0' },
      { key: 'places', label: 'Places', value: 'No limit' },
    ]);
    // Terms that are not read leave Places out; a set maximum is said as the number.
    expect(
      programmeGlanceCounts(null, { applications: 0, awaiting: 0 }, null).map((row) => row.key),
    ).toEqual(['applied']);
    expect(
      programmeGlanceCounts(
        null,
        null,
        checklistTermsFrom({ terms: { current: null }, places: { minimum: null, maximum: 20 } }),
      ),
    ).toEqual([{ key: 'places', label: 'Places', value: '20' }]);
  });
  it('are drawn in the organising room only, and the earlier tiles stay when none is known', () => {
    const room = source('programme-room.tsx');
    expect(room).toContain('inRoomV2 ? programmeGlanceCounts(counts, applications, terms) : []');
    expect(room).toContain('programme-glance-counts');
    // The earlier Registered tile goes only when the head row says Registered itself; else it stays, with its honest wording.
    expect(room).toContain(
      "tile.key === 'registered' && headCounts.some((count) => count.key === 'registered')",
    );
  });
});

describe('the public page card in the organising room', () => {
  const page = source('programme-page.tsx');
  it('keeps Copy Link and Edit the Page in view and folds the rest into one Share and More menu', () => {
    expect(page).toContain('const roomV2 = useRoomV2() !== null;');
    expect(page).toContain('label={v18ProgrammeRoomWords.shareAndMore}');
    expect(v18ProgrammeRoomWords.shareAndMore).toBe('Share and More');
    const menu = page.slice(page.indexOf('<OverflowMenu'), page.indexOf('</OverflowMenu>'));
    for (const key of ['pp.share.whatsapp', 'pp.share.facebook', 'pp.org.takeDown'])
      expect(menu).toContain(`pp('${key}')`);
    expect(menu).toContain('data-menu-close=""');
    // Copy Link and the edit button stay outside the menu.
    expect(page.slice(0, page.indexOf('<OverflowMenu'))).toContain("pp('pp.org.edit')");
    expect(menu).not.toContain("pp('pp.share.copy')");
  });
  it('keeps every action in the earlier room when the room switch is off', () => {
    expect(page).toContain('{roomV2 ? null : (');
    expect(page).toContain('{shown && !roomV2 && (');
  });
});

describe('the Organising list has one Library entry', () => {
  it('draws no Library card, and the header link stays', () => {
    const list = readFileSync('apps/web/app/account/delegation-hub/organising-list.tsx', 'utf8');
    expect(list).not.toContain('libraryCard');
    expect(list).not.toContain('deleg18-library-card');
    const hub = readFileSync('apps/web/app/account/delegation-hub/page.tsx', 'utf8');
    expect(hub).toContain('className="button button-secondary deleg18-library"');
  });
});

describe('the Participants view and the link lines (roomV2)', () => {
  const room = source('programme-room.tsx');
  const people = source('programme-participants.tsx');
  it('leads with the invitation card in the organising room, with the same form, consent box and actions', () => {
    expect(people).toContain('const leadInvite = inRoom && !!ready;');
    expect(v18ProgrammeRoomWords.inviteCard).toBe('Invite a participant');
    expect(people).toContain('v18ProgrammeRoomWords.inviteCard');
    expect(people).toContain('Create Invitation Code');
    expect(people).toContain('Email Invitation');
    expect(people).toContain('I have permission to share this code with the participant');
    expect(people).toContain("card(\n        'Invitations'");
    expect(people).toContain('Consented registrations');
    // The earlier room keeps its order: the form after the lists, inside the closed disclosure.
    expect(people).toContain('{!leadInvite && inviteForm}');
    expect(people).toContain('people-board-manage');
  });
  it('shows no code, count or list as zero when the lists are only a sample', () => {
    expect(people).toContain('!data.nextInvitationAfter &&');
    expect(people).toContain('!data.nextRegistrationAfter &&');
  });
  it('words the two link lines from the room words, and keeps the earlier sentences with the room off', () => {
    expect(v18ProgrammeRoomWords.feeSchedulesLine).toBe(
      'Fee Schedules are shared across your programmes.',
    );
    expect(v18ProgrammeRoomWords.feeSchedulesLink).toBe('Open Fee Schedules in the Library');
    expect(v18ProgrammeRoomWords.exportsLink).toBe('Open Exports in the Library');
    expect(room).toContain('v18ProgrammeRoomWords.feeSchedulesLink');
    expect(room).toContain(
      'Fee schedules, templates and series are shared across your programmes.',
    );
  });
});

describe('Programme and meetings as one task table, Terms and fees, Results and the counts (roomV2)', () => {
  const coordination = source('programme-coordination.tsx');
  const reminders = source('programme-reminders.tsx');
  const projections = source('programme-projections.tsx');
  const people = source('programme-participants.tsx');
  const economics = source('programme-economics.tsx');
  const charge = source('programme-charge.tsx');
  const context = source('programme-room-context.tsx');
  const room = source('programme-room.tsx');
  it('draws one task table whose cells the owner list, the schedule and the edit panel draw into', () => {
    expect(coordination).toContain("const grid = part === 'plan' ? room?.tasks : undefined;");
    for (const cell of ['task', 'owner', 'status', 'when', 'edit'])
      expect(coordination).toContain(`v18ProgrammeRoomWords.tasksTable.${cell}`);
    expect(coordination).toContain("grid.slotRef('owner', t.id)");
    expect(coordination).toContain("grid.slotRef('when', t.id)");
    expect(coordination).toContain("grid.slotRef('panel', t.id)");
    // The task keeps its own command and its confirmation words.
    expect(coordination).toContain("existing ? 'Task updated.' : 'Task added.'");
    expect(coordination).toContain("'Edit task ' + t.seq");
  });
  it('keeps the owner command and its words, with the owner list in the row and the rest in the edit panel', () => {
    expect(reminders).toContain("grid.slot('owner', x.id)");
    expect(reminders).toContain("grid.slot('panel', x.id)");
    expect(reminders).toContain('Show the title and due date to people with a place');
    expect(reminders).toContain('Save Owner for {x.title}');
    expect(reminders).toContain("setNotice('Task owner saved.')");
    expect(reminders).toContain('Owner of {x.title}');
  });
  it('shows the agenda as the When column, opens the schedule form from the row or from Add an Activity', () => {
    expect(projections).toContain("grid.slot('when', row.taskId)");
    expect(projections).toContain('v18ProgrammeRoomWords.tasksTable.addActivity');
    expect(projections).toContain('Save Activity Schedule');
    expect(projections).toContain('Remove Schedule');
    expect(projections).toContain("action: 'schedule'");
    expect(projections).toContain('{adding && !openId ? scheduleForm : null}');
    expect(projections).toContain('{openId && panel ? createPortal(scheduleForm, panel) : null}');
    expect(v18ProgrammeRoomWords.tasksTable.notScheduled).toBe('Not scheduled');
    expect(v18ProgrammeRoomWords.tasksTable.addActivity).toBe('Add an Activity');
  });
  it('keeps the earlier lists with the room off', () => {
    expect(coordination).toContain('<h5>Tasks</h5>');
    expect(projections).toContain("'Timed agenda'");
    expect(projections).toContain('Edit Schedule for {row.title}');
    expect(reminders).toContain('{!grid && <h5>Who does what</h5>}');
  });
  it('moves Charge Participants into the money card, titled Money you record', () => {
    expect(v18ProgrammeRoomWords.moneyCardTitle).toBe('Money you record');
    expect(economics).toContain('{room && <div ref={chargeSlot} />}');
    expect(charge).toContain('createPortal(charge, slot)');
    expect(economics).toContain("'Programme finances'");
    expect(context).toContain('setChargeSlot');
    // Each currency keeps its own table: totals are never summed or converted.
    expect(economics).toContain('<caption>{c.currency}</caption>');
  });
  it('adds Applications to answer and Places to the counts row only when they are known', () => {
    expect(v18ProgrammeRoomWords.applicationsToAnswer).toBe('Applications to answer');
    expect(v18ProgrammeRoomWords.noLimit).toBe('No limit');
    expect(people).toContain('room.known.awaiting !== null');
    expect(people).toContain('room.known.places !== null');
    expect(room).toContain('awaiting: applications ? applications.awaiting : null');
    expect(room).toContain('v18ProgrammeRoomWords.noLimit');
    expect(room).toContain('terms.maximum === null');
  });
  it('folds the note on where the meeting counts come from under one closed line in the organising room', () => {
    expect(v18ProgrammeRoomWords.meetingCountsSummary).toBe('Where These Counts Come From');
    expect(projections).toContain('{v18ProgrammeRoomWords.meetingCountsSummary}');
    expect(projections).toContain(
      'Counts come only from missions that a participant chose to share',
    );
  });
  it('leaves the readiness card out when nobody is registered, and keeps the report rows labelled', () => {
    expect(projections).toContain(
      "props.view === 'companies' && d && d.readiness.activeParticipants === 0",
    );
    expect(coordination).toContain('Satisfaction (reported by participants)');
    expect(coordination).toContain('Results (reported by participants)');
    expect(coordination).toContain('Active participants (you recorded)');
  });
  it('keeps a task the table does not show yet reachable, and reads the new words from the words file', () => {
    expect(reminders).toContain("state.tasks.some((x) => !grid.slot('owner', x.id))");
    expect(projections).toContain("d.agenda.some((row) => !grid.slot('when', row.taskId))");
    expect(v18ProgrammeRoomWords.noTasksToSchedule).toBe(
      'Add a Task on this view, then return here to schedule it.',
    );
    expect(v18ProgrammeRoomWords.ownerOf('X')).toBe('Owner of X');
    expect(v18ProgrammeRoomWords.cancelEditingTask(3)).toBe('Cancel Editing task 3');
    expect(coordination).toContain('focusPanelOnOpen.current = true;');
    expect(coordination).toContain("aria-labelledby={'task-title-' + t.id}");
    expect(coordination).toContain("aria-labelledby={'tasks-table-' + programmeId}");
    expect(room).toContain('document.getElementById(`${programmeId}-next-title`)?.focus()');
    expect(source('programme-page.tsx')).toContain('focusNotice.current = true;');
  });
});

// CORRIDRA_UX_ROOM_V2 at exactly "false" gives back the five views; on, the room is drawn by stage (owner, 8 Dec 2026).
describe('the room by stage and the five views behind the switch', () => {
  const draw = (roomV2: boolean) =>
    render(
      createElement(ProgrammeRoom, {
        programmeId: 'p1',
        name: 'Hanoi Furniture Week',
        purpose: 'A planning record',
        notes: null,
        scope: { subject: 's', issuer: 'i', workspaceId: 'w1', programmeId: 'p1' },
        participantsEnabled: false,
        panels: {
          overview: createElement('p', { children: 'Overview panel' }),
          people: createElement('p', { children: 'People panel' }),
          terms: createElement('p', { children: 'Terms panel' }),
        },
        v18: true,
        roomV2,
      }),
    );
  it('draws six stage buttons in one navigation and opens on Set up, with the Next Step card and only the stage in view', () => {
    const out = draw(true);
    expect(out).toContain('<nav aria-label="Stages of Hanoi Furniture Week">');
    for (const name of ['Set up', 'Invite', 'Register', 'Plan the days', 'Run', 'Report'])
      expect(out).toContain(`${name}</span>`);
    expect(out.match(/<button[^>]*class="mr-stage-control"/g)).toHaveLength(2);
    // Only the stages whose panels are on are buttons; the viewed one is the current page.
    expect(out).toMatch(/aria-current="page"[^>]*aria-label="Set up, Done, opens Set up"/);
    expect(out).toContain('Your next step');
    expect(out).toContain('Publish the programme');
    expect(out).toContain('Go to Invite');
    expect(out).not.toContain('Programme views');
    expect(out).toContain('Overview panel');
    expect(out).toContain('Terms panel');
    // Each panel is held once, in its stage: People is not drawn until Invite is chosen.
    expect(out).not.toContain('People panel');
  });
  it('at exactly "false" draws the five views, their buttons and no stage navigation', () => {
    const out = draw(false);
    expect(out).toContain('aria-label="Programme views"');
    expect(out).not.toContain('Stages of Hanoi Furniture Week');
    expect(out).not.toContain('Your next step');
    expect(out).toContain('Overview panel');
  });
});
