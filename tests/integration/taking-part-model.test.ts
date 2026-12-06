import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { OwnFeeStatus, OwnPlace } from '../../packages/auth/src/customer-programme-terms';
import { standing } from '../../apps/web/app/account/delegation-hub/taking-part-model';
import { participateRows } from '../../apps/web/app/account/delegation-hub/delegation-rows';
import { liveByDefaultSwitches, uxSwitchOn } from '../../apps/web/lib/ux-switches';

// Taking part list and programme page (owner prototype, 6 Dec 2026): the group and the one next step come only from the
// registration's own place and fee reads, in the order the pages already use (changed terms, confirm a place, recorded
// fee, task). Sample records; nothing here reads a database.
const id = '00000000-0000-4000-8000-000000000101';
const terms = {
  version: 2,
  included: 'Sample inclusions',
  excluded: null,
  cancellationTerms: 'Sample cancelling',
  changeTerms: 'Sample changes',
  feesApply: true,
  feeNote: null,
  reason: 'Sample first publication',
  publishedAt: '2026-11-01T00:00:00Z',
};
const place = (over: Partial<OwnPlace> = {}): OwnPlace => ({
  registrationId: id,
  programmeId: '00000000-0000-4000-8000-000000000002',
  programmeName: 'Sample programme',
  expiresAt: '2099-01-01T00:00:00Z',
  terms: { ...terms, feesApply: false },
  acceptedVersion: 2,
  termsCurrent: true,
  criteria: null,
  enrolment: { status: 'PLACED', position: null, reasons: [] },
  placesAvailable: true,
  waitlist: false,
  fees: [],
  tasks: [],
  profileChoices: [],
  sendsMessages: false,
  ...over,
});
const fees = (amounts: OwnFeeStatus['amounts']): OwnFeeStatus => ({
  registrationId: id,
  programmeId: '00000000-0000-4000-8000-000000000002',
  expiresAt: '2099-01-01T00:00:00Z',
  provenance: 'ORGANISER_RECORDED',
  verified: false,
  collectsPayments: false,
  amounts,
});
const usd = {
  currency: 'USD',
  exponent: 2,
  dueMinor: '240000',
  recordedMinor: '0',
  outstandingMinor: '240000',
};
const bdt = {
  currency: 'BDT',
  exponent: 0,
  dueMinor: '5000',
  recordedMinor: '0',
  outstandingMinor: '5000',
};
const feeTerms = { ...terms, feesApply: true };

describe('standing: the group and the next step from the records', () => {
  it('claims nothing until the reads arrive, or when the fee read is missing where fees apply', () => {
    expect(standing(null)).toMatchObject({ group: 'unchecked', way: null, next: null, line: null });
    const placed = place({ terms: feeTerms });
    expect(standing({ place: placed, fees: null })).toMatchObject({
      group: 'unchecked',
      next: null,
    });
  });

  it('changed terms come first and need the person, with Read the Terms', () => {
    const s = standing({
      place: place({ terms: feeTerms, termsCurrent: false }),
      fees: fees([usd]),
    });
    expect(s.group).toBe('needs');
    expect(s.next).toMatchObject({
      title: 'Read and accept the changed terms',
      button: 'Read the Terms',
      target: 'place',
    });
  });

  it('no place confirmed yet, with a place open: Confirm Your Place', () => {
    const s = standing({
      place: place({ enrolment: { status: 'NOT_APPLIED', position: null, reasons: [] } }),
      fees: null,
    });
    expect(s).toMatchObject({ group: 'needs', way: { step: 4 } });
    expect(s.next).toMatchObject({
      title: 'Confirm your place',
      button: 'Confirm Your Place',
      target: 'place',
    });
    expect(s.next?.line).toBe('A place is open for you in the organiser’s records.');
  });

  it('a recorded fee: Review the Fee, one amount per currency, never added', () => {
    const s = standing({
      place: place({
        terms: feeTerms,
        tasks: [{ title: 'Upload your passport copy', dueOn: '2026-12-12' }],
      }),
      fees: fees([usd, bdt]),
    });
    expect(s.group).toBe('needs');
    expect(s.way).toMatchObject({ step: 5 });
    expect(s.line).toBe('Outstanding as recorded by the organiser: 2400.00 USD, 5000 BDT');
    expect(s.next).toMatchObject({
      title: 'Review the recorded fee',
      button: 'Review the Fee',
      target: 'fee',
    });
    expect(s.next?.line).toContain('A task is also due on 12 Dec 2026.');
    expect(s.taskDue).toBe('12 Dec 2026');
  });

  it('a task alone: Open the Task, with its due day or the words that none is recorded', () => {
    const due = standing({
      place: place({ tasks: [{ title: 'Upload your passport copy', dueOn: '2026-12-12' }] }),
      fees: null,
    });
    expect(due.next).toMatchObject({
      title: 'Next task: Upload your passport copy',
      line: 'Due 12 Dec 2026.',
      button: 'Open the Task',
      target: 'tasks',
    });
    const open = standing({
      place: place({ tasks: [{ title: 'Pack', dueOn: null }] }),
      fees: null,
    });
    expect(open.next?.line).toBe('No due date is recorded.');
  });

  it('waiting list: Waiting, no button, the position in the words', () => {
    const s = standing({
      place: place({ enrolment: { status: 'WAITLISTED', position: 3, reasons: [] } }),
      fees: null,
    });
    expect(s).toMatchObject({ group: 'waiting', line: 'On the waiting list, number 3' });
    expect(s.next?.button).toBeNull();
    expect(s.next?.line).toContain('On the waiting list, number 3');
  });

  it('place confirmed, nothing outstanding, no task: Up to date at step 6', () => {
    const s = standing({ place: place(), fees: null });
    expect(s).toMatchObject({ group: 'upToDate', line: 'Place confirmed', way: { step: 6 } });
    expect(s.next).toMatchObject({ title: 'Nothing is waiting on you', button: null });
    const paid = standing({
      place: place({ terms: feeTerms }),
      fees: fees([{ ...usd, outstandingMinor: '0', recordedMinor: '240000' }]),
    });
    expect(paid.group).toBe('upToDate');
  });

  it('not eligible and gave up the place are ended, with no step', () => {
    for (const status of ['NOT_ELIGIBLE', 'CANCELLED'] as const) {
      const s = standing({
        place: place({ enrolment: { status, position: null, reasons: [] } }),
        fees: null,
      });
      expect(s).toMatchObject({ group: 'ended', way: null, next: null });
    }
  });
});

describe('rows and the switch', () => {
  const registration = {
    id,
    name: 'Sample programme',
    status: 'REGISTERED',
    consentedAt: '2026-10-19T09:00:00Z',
  };
  it('a registration opens its own page when the switch is on, the old list address when off', () => {
    expect(participateRows([registration], true)[0]?.href).toBe(`/account/delegation-hub/${id}`);
    expect(participateRows([registration])[0]?.href).toBe(
      `/account/delegations#registration-${id}`,
    );
  });

  it('is live by default and off only at exactly "false"', () => {
    expect(liveByDefaultSwitches.has('CORRIDRA_UX_TAKING_PART_V2')).toBe(true);
    expect(uxSwitchOn('CORRIDRA_UX_TAKING_PART_V2', {})).toBe(true);
    expect(uxSwitchOn('CORRIDRA_UX_TAKING_PART_V2', { CORRIDRA_UX_TAKING_PART_V2: 'false' })).toBe(
      false,
    );
    expect(uxSwitchOn('CORRIDRA_UX_TAKING_PART_V2', { CORRIDRA_UX_TAKING_PART_V2: 'FALSE' })).toBe(
      true,
    );
  });
});

describe('the old address and the pages stay behind the switch', () => {
  const read = (path: string) => readFileSync(resolve(path), 'utf8');
  it('/account/delegations sends plain, objective and registration links on and keeps join and apply', () => {
    const page = read('apps/web/app/account/delegations/page.tsx');
    expect(page).toContain("redirect('/account/delegation-hub?tab=taking-part')");
    expect(page).toContain('if (query.join === undefined && query.apply === undefined)');
    expect(page).toContain('redirect(`/account/delegation-hub/${objective}#objectives`)');
    expect(page).toContain("uxSwitchOn('CORRIDRA_UX_TAKING_PART_V2')");
    const hash = read('apps/web/app/account/delegation-hub/registration-hash-redirect.tsx');
    expect(hash).toContain('#registration-');
    expect(hash).toContain('router.replace(`/account/delegation-hub/${match[1]}`)');
  });
  it('the programme page needs sign-in and a verified email, and is a 404 with either switch off', () => {
    const page = read('apps/web/app/account/delegation-hub/[registrationId]/page.tsx');
    expect(page).toContain("redirect('/verify-email')");
    expect(page).toContain('redirect(`/signin?next=');
    expect(page).toMatch(
      /!uxSwitchOn\('CORRIDRA_UX_ACCOUNT_V18'\) \|\| !uxSwitchOn\('CORRIDRA_UX_TAKING_PART_V2'\)/,
    );
  });
  it('the hub draws the earlier list and tabs unchanged when the switch is off', () => {
    const page = read('apps/web/app/account/delegation-hub/page.tsx');
    expect(page).toContain("const takingPartV2 = uxSwitchOn('CORRIDRA_UX_TAKING_PART_V2');");
    expect(page).toContain('{takingPartV2 ? null : <DelegationTabs tab={tab} />}');
    expect(page).toContain('groupedOn={takingPartV2}');
    const list = read('apps/web/app/account/delegation-hub/delegation-list.tsx');
    expect(list).toContain("groupedOn && tab === 'taking-part'");
    expect(list).toContain('joinHref && !groupedOn');
  });
});
