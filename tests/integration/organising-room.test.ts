import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  roomGroups,
  roomGroupsV2,
  roomViewLabels,
  roomViewLabelsV2,
} from '../../apps/web/lib/programme-room';
import { uxSwitchOn } from '../../apps/web/lib/ux-switches';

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
