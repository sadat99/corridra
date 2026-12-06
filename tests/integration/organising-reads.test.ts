import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

// The reads behind the Organising list: at most three programmes at a time, only the ones the list draws, never one
// that failed (until Try Again), and nothing while the list is not allowed to read.
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  type: unknown,
  props?: unknown,
  ...children: unknown[]
) => unknown;
const render = web('react-dom/server').renderToStaticMarkup as (element: unknown) => string;
const seen = vi.hoisted(() => ({ people: [] as string[] }));
vi.mock('../../apps/web/app/account/delegations/participant-client', () => ({
  useParticipantView: (scope: { programmeId: string }) => {
    seen.people.push(scope.programmeId);
    return { status: 'loading', data: null, validUntil: null };
  },
}));
vi.mock('../../apps/web/app/account/delegations/programme-projections', () => ({
  useProgrammeGlance: () => ({ data: null, notice: '', host: () => {} }),
}));
vi.mock('../../apps/web/app/account/delegations/programme-page-client', () => ({
  useApplicationRead: () => ({ counts: null, settled: false }),
}));

const items = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    key: `programme:p${i}`,
    workspaceId: 'w',
    programmeId: `p${i}`,
  }));
async function readers(shown: ReturnType<typeof items>, enabled = true) {
  const { useOrganisingReads } =
    await import('../../apps/web/app/account/delegation-hub/organising-reads');
  seen.people = [];
  const flags = { projectionsOn: false, pagesOn: false };
  function Probe() {
    const result = useOrganisingReads(() => shown, enabled, 's', 'i', flags);
    return createElement('div', null, result.readers as never);
  }
  render(createElement(Probe));
  return seen.people;
}

describe('useOrganisingReads', () => {
  it('reads at most three programmes at a time, in the order they are drawn', async () => {
    expect(await readers(items(8))).toEqual(['p0', 'p1', 'p2']);
  });
  it('reads fewer when fewer are drawn, and none when it is not allowed to read', async () => {
    expect(await readers(items(2))).toEqual(['p0', 'p1']);
    expect(await readers(items(5), false)).toEqual([]);
    expect(await readers([])).toEqual([]);
  });
});
