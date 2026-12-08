import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OrganisingReads } from '../../apps/web/app/account/delegation-hub/organising-model';
import { boardingCounts } from '../../apps/web/lib/programme-room';

// The Organising list (owner, 6 Dec 2026): groups from each programme's own reads, top two per group with See All in the
// header, one next-step button, a neutral Checking group that claims nothing, and Try Again only after a failure.
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  type: unknown,
  props?: unknown,
  ...children: unknown[]
) => unknown;
const render = web('react-dom/server').renderToStaticMarkup as (element: unknown) => string;
vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    className,
    ...rest
  }: {
    children: unknown;
    href: string;
    className?: string;
  }) => createElement('a', { href, className, ...rest }, children as never),
}));
const store = vi.hoisted(() => ({
  reads: {} as Record<string, unknown>,
  failed: new Set<string>(),
  picked: [] as string[],
}));
vi.mock('../../apps/web/app/account/delegation-hub/organising-reads', () => ({
  useOrganisingReads: (
    pick: (reads: Record<string, unknown>, failed: ReadonlySet<string>) => { key: string }[],
  ) => {
    store.picked = pick(store.reads, store.failed).map((item) => item.key);
    return { reads: store.reads, failed: store.failed, retry: () => {}, readers: null };
  },
}));
afterEach(() => {
  store.reads = {};
  store.failed = new Set();
  store.picked = [];
});

const load = async () =>
  (await import('../../apps/web/app/account/delegation-hub/delegation-list')) as unknown as {
    DelegationList: unknown;
  };
const counts = (invited: boolean) =>
  boardingCounts({
    invitations: invited ? [{ status: 'USED' }] : [],
    registrations: invited ? [{ status: 'REGISTERED' }] : [],
    moreInvitations: false,
    moreRegistrations: false,
  });
const calm = (): OrganisingReads => ({
  counts: counts(true),
  projection: null,
  applications: null,
});
const asking = (): OrganisingReads => ({
  counts: counts(true),
  projection: null,
  applications: { applications: 3, awaiting: 2 },
});
const empty = (): OrganisingReads => ({
  counts: counts(false),
  projection: null,
  applications: null,
});
const row = (n: number, over: Record<string, unknown> = {}) => ({
  key: `programme:p${n}`,
  role: 'organise',
  title: `Programme ${n}`,
  line: n % 2 ? 'Acme Textiles' : 'Beta Imports',
  href: `/account/delegations/w${n % 2}`,
  workspaceId: `w${n % 2}`,
  programmeId: `p${n}`,
  archived: false,
  date: '3 Nov 2026',
  ...over,
});
const organising = {
  workspaces: [
    { id: 'w0', name: 'Beta Imports' },
    { id: 'w1', name: 'Acme Textiles' },
  ],
  archived: false,
  participantsOn: true,
  projectionsOn: false,
  pagesOn: true,
};
const props = (rows: unknown[], extra: Record<string, unknown> = {}) => ({
  rows,
  tab: 'organising',
  partial: false,
  unread: false,
  startHref: '/account/request/abc?goal=delegation',
  stepsOn: false,
  groupedOn: true,
  subject: 's',
  issuer: 'i',
  organising,
  ...extra,
});
const html = async (p: Record<string, unknown>) => {
  const { DelegationList } = await load();
  return render(createElement(DelegationList, p));
};

describe('Organising list', () => {
  it('groups by the reads, shows two per group with See All in the header, and one button each', async () => {
    const rows = [1, 2, 3, 4, 5, 6].map((n) => row(n));
    store.reads = {
      'programme:p1': asking(),
      'programme:p2': asking(),
      'programme:p3': asking(),
      'programme:p4': calm(),
      'programme:p5': empty(),
    };
    const out = await html(props(rows));
    expect(out).toContain('Needs you · 4');
    expect(out).toContain('On track · 1');
    expect(out).toContain('Checking · 1');
    // Needs you has four: two cards and a See All in its header; On track has one, so no See All.
    expect(out.match(/aria-label="See All, Needs you"/g)).toHaveLength(1);
    expect(out).not.toContain('See All, On track');
    expect(out.match(/Programme \d<\/h3>/g)).toHaveLength(2 + 1 + 1);
    expect(out).toMatch(/Answer 2 Applications</);
    // The six dots and the stage line.
    expect(out).toContain('Stage 4 of 6: Plan the days');
    expect(out).not.toContain('Not tracked yet');
    expect(out).toContain('deleg18-bar');
  });

  it('the next step opens the room view by its hash; Open opens the programme as it is', async () => {
    store.reads = { 'programme:p1': asking(), 'programme:p2': calm(), 'programme:p3': empty() };
    const out = await html(props([row(1), row(2), row(3)]));
    expect(out).toContain('href="/account/delegations/w1#p1-page"');
    expect(out).toContain('href="/account/delegations/w1#p3-people"');
    expect(out).toMatch(/href="\/account\/delegations\/w0"[^>]*>Open</);
  });

  it('with the organising room on, the step button, Open and each segment carry the programme id and open the room at a stage', async () => {
    store.reads = { 'programme:p1': asking(), 'programme:p2': calm() };
    const out = await html(
      props([row(1), row(2)], { organising: { ...organising, roomV2: true } }),
    );
    // The step button names the stage of its next step; Open names the stage the card stands at. Both name the programme.
    expect(out).toMatch(
      /href="\/account\/delegations\/w1#p1-register"[^>]*>Answer 2 Applications</,
    );
    expect(out).toMatch(/href="\/account\/delegations\/w0#p2-[a-z]+"[^>]*>Open</);
    expect(out).not.toMatch(/href="\/account\/delegations\/w\d"/);
    expect(out).not.toContain('#p1-page');
    expect(out).not.toContain('#p1-applications');
    for (const [key, name, state] of [
      ['setup', 'Set up', 'Done'],
      ['plan', 'Plan the days', 'Now'],
      ['report', 'Report', 'Later'],
    ])
      expect(out).toContain(
        `aria-label="${name}, ${state}, opens ${name}" href="/account/delegations/w1#p1-${key}"`,
      );
    // With the room off the segments are plain.
    const off = await html(props([row(1)]));
    expect(off).not.toContain('#p1-setup');
  });

  it('names the programme in the action link, the stage group and Open, and heads an empty list with an h2', async () => {
    store.reads = { 'programme:p1': asking(), 'programme:p2': calm() };
    const out = await html(props([row(1), row(2)]));
    expect(out).toMatch(
      /aria-label="Answer 2 Applications: Programme 1"[^>]*>Answer 2 Applications</,
    );
    expect(out).toContain('aria-label="Stages of Programme 1"');
    expect(out).toContain('aria-label="Stages of Programme 2"');
    expect(out).toContain('aria-label="Open: Programme 2"');
    const none = await html(props([row(1, { archived: true })]));
    expect(none).toMatch(/<h2[^>]*>No programmes here<\/h2>/);
    expect(none).not.toMatch(/<h3[^>]*>No programmes here/);
  });

  it('a programme whose reads have not arrived sits under Checking and claims nothing', async () => {
    const out = await html(props([row(1), row(2)]));
    expect(out).toContain('Checking · 2');
    expect(out).toContain('Checking the records of this programme.');
    expect(out).not.toMatch(/Needs you|On track|Finished|Stage \d of|Try Again|registered/);
    expect(store.picked).toEqual(['programme:p1', 'programme:p2']);
  });

  it('a failed read says so and offers Try Again, and only then', async () => {
    store.failed = new Set(['programme:p2']);
    const out = await html(props([row(1), row(2)]));
    expect(out.match(/Try Again/g)).toHaveLength(1);
    expect(out).toContain('could not be read, so nothing is claimed');
    // The failed one is listed after the one still being checked.
    expect(store.picked).toEqual(['programme:p1', 'programme:p2']);
  });

  it('Finished lists archived programmes only when asked; they need no read', async () => {
    const rows = [row(1), row(2, { archived: true })];
    const hidden = await html(props(rows));
    expect(hidden).not.toContain('Programme 2');
    expect(hidden).toContain('Show Archived Programmes');
    const shown = await html(props(rows, { organising: { ...organising, archived: true } }));
    expect(shown).toContain('Finished · 1');
    expect(shown).toContain('Programme 2');
    expect(shown).toContain('Hide Archived Programmes');
    expect(shown).toContain('>Archived<');
    expect(store.picked).toEqual(['programme:p1']);
  });

  it('offers a workspace filter of the workspaces that have programmes, and filters by the address choice', async () => {
    const rows = [row(1), row(2)];
    const all = await html(props(rows));
    expect(all).toContain('All Workspaces');
    expect(all).toMatch(/<option value="w1">Acme Textiles<\/option>/);
    const one = await html(props(rows, { organising: { ...organising, workspace: 'w1' } }));
    expect(one).toContain('Programme 1');
    expect(one).not.toContain('Programme 2');
    // A workspace the address names that has no programme here shows everything.
    const unknown = await html(props(rows, { organising: { ...organising, workspace: 'nope' } }));
    expect(unknown).toContain('Programme 2');
  });

  it('draws no money, no participant detail and no em dash', async () => {
    store.reads = { 'programme:p1': asking(), 'programme:p2': calm() };
    const out = await html(props([row(1), row(2)]));
    expect(out).not.toMatch(/\b(USD|EUR|CNY|GBP)\b|fee|payment|@/i);
    expect(out).not.toMatch(/ — | – /);
  });

  it('with the switch off (no organising props) the earlier card list is drawn unchanged', async () => {
    const out = await html(props([row(1)], { organising: undefined }));
    expect(out).toContain('Your programme');
    expect(out).toContain('Review Applications');
    expect(out).not.toContain('Checking');
    expect(store.picked).toEqual([]);
  });
});

describe('Organising list summary, stages, Next and Why', () => {
  it('says in one line what needs the owner, and how many are still being checked', async () => {
    store.reads = {
      'programme:p1': asking(),
      'programme:p2': asking(),
      'programme:p3': calm(),
    };
    const out = await html(props([row(1), row(2), row(3), row(4)]));
    expect(out).toContain('2 programmes need you · 1 on track · 1 being checked');
    store.reads = { 'programme:p1': asking() };
    expect(await html(props([row(1)]))).toContain('1 programme needs you');
  });

  it('claims no count while the reads are off', async () => {
    const out = await html(
      props([row(1)], { organising: { ...organising, participantsOn: false } }),
    );
    expect(out).not.toMatch(/being checked|needs you|on track/);
  });

  it('draws the six named stages with their states on a card that needs the owner, and a plain bar on the others', async () => {
    store.reads = { 'programme:p1': asking(), 'programme:p2': calm() };
    const out = await html(props([row(1), row(2)]));
    for (const name of ['Set up', 'Invite', 'Register', 'Plan the days', 'Run', 'Report'])
      expect(out).toContain(`>${name}</span>`);
    expect(out).toContain('mr-stage-wrap');
    expect(out).toContain('data-compact="false"');
    expect(out).toContain('data-compact="true"');
    // The current stage is said Now, a stage after it Later, and nothing is ever Not tracked yet.
    expect(out).not.toMatch(/notTracked|Not tracked yet|mr-stage-state/);
    expect(out).toContain('Plan the days, Now');
    expect(out).toContain('Run, Later');
    expect(out).toContain('Set up, Done');
  });

  it('shows Next and Why on a card that needs the owner, and neither on a calm one', async () => {
    store.reads = { 'programme:p1': asking(), 'programme:p2': calm() };
    const out = await html(props([row(1), row(2)]));
    expect(out).toContain('Next: Answer 2 Applications');
    expect(out).toContain('Why: People applied and are waiting for your yes or no.');
    expect(out.match(/Next: /g)).toHaveLength(1);
    expect(out.match(/Why: /g)).toHaveLength(1);
  });

  it('offers a How It Works disclosure that starts closed', async () => {
    const out = await html(props([row(1)]));
    expect(out).toContain('See How It Works');
    expect(out).toMatch(/aria-expanded="false"/);
    expect(out).toContain('How organising works');
    expect(out).toContain('Corridra keeps your records and moves no money.');
    expect(out).toMatch(/class="[^"]*deleg18-how-body[^"]*" hidden/);
  });

  it('has no Library card in the list: the Library is reached from the header button only', async () => {
    store.reads = { 'programme:p1': calm() };
    for (const given of [organising, { ...organising, workspace: 'w1' }]) {
      const out = await html(props([row(1), row(2)], { organising: given }));
      expect(out).not.toContain('Reuse across programmes');
      expect(out).not.toContain('Open the Library');
      expect(out).not.toContain('deleg18-library-card');
    }
  });

  it('with the switch off (no organising props) there is no summary, bar or disclosure', async () => {
    const out = await html(props([row(1)], { organising: undefined }));
    expect(out).not.toMatch(/How It Works|Reuse across|mr-stage|being checked|Next: |Why: /);
  });

  it('adds help to the empty Organising tab only while the list is on', async () => {
    const on = await html(props([], { organising }));
    expect(on).toContain(
      'Start one to invite people and keep your plan, terms and records together.',
    );
    const off = await html(props([], { organising: undefined }));
    expect(off).not.toContain('Start one to invite');
  });
});
