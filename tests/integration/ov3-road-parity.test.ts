import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Operator v3, OV3-19 and OV3-17: for the same mission the operator's stage bar and the customer's Road light the
// same steps. The customer side is customerRoad(); the staff side is the room's StageBar fed by roomRecords() from
// the delivery list, drawn to markup and read back, so what a person sees is what is compared.
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  type: unknown,
  props?: unknown,
  ...children: unknown[]
) => unknown;
const render = web('react-dom/server').renderToStaticMarkup as (element: unknown) => string;
const load = async (path: string) => await import(/* @vite-ignore */ `../../apps/web/${path}`);

const statuses = [
  'DRAFT',
  'QUALIFICATION',
  'ACTIVE',
  'TARGETING',
  'OUTREACH',
  'MEETINGS',
  'FOLLOW_UP',
  'COMMERCIAL_PIPELINE',
  'CLOSED',
  'ON_HOLD',
  'CANCELLED',
  'SOMETHING_NEW',
];
const missionId = '00000000-0000-4000-8000-0000000000b1';
const publicationSets: [string, { mission_id: string; revoked: boolean }[]][] = [
  ['no report', []],
  ['a reviewed report', [{ mission_id: missionId, revoked: false }]],
  ['only a withdrawn report', [{ mission_id: missionId, revoked: true }]],
  ['only another mission’s report', [{ mission_id: 'other', revoked: false }]],
];

/** The step names and states of the room bar, in the order drawn, from its own markup. */
function drawn(html: string) {
  const states = [...html.matchAll(/data-shape="(\w+)"/g)].map((m) => m[1]);
  const names = [...html.matchAll(/<span class="mr-stage-name"[^>]*>([^<]+)<\/span>/g)].map(
    (m) => m[1],
  );
  return names.map((name, i) => ({ name, state: states[i] }));
}

describe('OV3-19: the operator bar and the customer bar light the same steps', () => {
  for (const status of statuses)
    for (const [label, publications] of publicationSets)
      it(`${status} with ${label}`, async () => {
        const { StageBar } = await load('components/mr/stage-bar.tsx');
        const { customerRoad } = await load('lib/ux/customer-road.ts');
        const { roomRecords } = await load('app/operator/[section]/[missionId]/mission-labels.ts');
        const records = roomRecords(publications, missionId);
        const staff = drawn(render(createElement(StageBar, { status, variant: 'room', records })));
        const customer = customerRoad({ status, submitted: true, records }).steps.map(
          (s: { name: string; state: string }) => ({ name: s.name, state: s.state }),
        );
        expect(staff).toEqual(customer);
      });

  it('Compare lights only for a reviewed report that was not withdrawn, and Decide never lights for staff', async () => {
    const { roomRecords } = await load('app/operator/[section]/[missionId]/mission-labels.ts');
    expect(roomRecords([], missionId)).toEqual({ compare: false, decide: false });
    expect(roomRecords(undefined, missionId)).toEqual({ compare: false, decide: false });
    expect(roomRecords([{ mission_id: missionId, revoked: false }], missionId)).toEqual({
      compare: true,
      decide: false,
    });
    expect(roomRecords([{ mission_id: missionId, revoked: true }], missionId).compare).toBe(false);
    expect(roomRecords([{ mission_id: 'other', revoked: false }], missionId).compare).toBe(false);
  });
});

describe('OV3-17 (keep): status maps to a step exactly as the handoff section 5 says', () => {
  const table: [string, string][] = [
    ['DRAFT', 'define'],
    ['QUALIFICATION', 'define'],
    ['ACTIVE', 'find'],
    ['TARGETING', 'find'],
    ['OUTREACH', 'find'],
    ['MEETINGS', 'visit'],
    ['FOLLOW_UP', 'follow'],
    ['COMMERCIAL_PIPELINE', 'follow'],
    ['CLOSED', 'follow'],
  ];
  for (const [status, step] of table)
    it(`${status} is ${step}`, async () => {
      const { statusToRoadStep } = await load('components/mr/road-status.ts');
      expect(statusToRoadStep(status)).toMatchObject({ kind: 'marker', step });
    });
  it('a paused or cancelled mission has no marker', async () => {
    const { statusToRoadStep } = await load('components/mr/road-status.ts');
    expect(statusToRoadStep('ON_HOLD').kind).toBe('aside');
    expect(statusToRoadStep('CANCELLED').kind).toBe('aside');
  });
});
