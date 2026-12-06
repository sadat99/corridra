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
    expect(out).toContain('Stage 4 of 6: Plan the days. Not tracked yet');
    expect(out).toContain('deleg18-bar');
  });

  it('the next step opens the room view by its hash; Open opens the programme as it is', async () => {
    store.reads = { 'programme:p1': asking(), 'programme:p2': calm(), 'programme:p3': empty() };
    const out = await html(props([row(1), row(2), row(3)]));
    expect(out).toContain('href="/account/delegations/w1#p1-page"');
    expect(out).toContain('href="/account/delegations/w1#p3-people"');
    expect(out).toMatch(/href="\/account\/delegations\/w0"[^>]*>Open</);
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
