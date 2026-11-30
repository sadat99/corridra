import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

// Option D lane 3, PR 2 (S06, S07): the three Delegations server pages at the door. No database, no browser. Signed out,
// every page sends the person to sign in before anything is read; a session with no staff workspace reads nothing; a role
// that may not open the independent views gets the plain denial and the desk is never asked. The views each role sees
// and the reads behind them are proved in lane3-team-delegations-route.test.ts and lane3-staff-programme-desk.test.ts.
const web = createRequire(resolve('apps/web/package.json'));
type Element = { type: unknown; props: Record<string, unknown> };
type ReactNode = unknown;
const { isValidElement } = web('react') as { isValidElement: (node: unknown) => node is Element };
const workspace = '33333333-3333-4333-8333-333333333333';
const programme = '44444444-4444-4444-8444-444444444444';
const marker = (name: string) => {
  const component = () => null;
  Object.defineProperty(component, 'name', { value: name });
  return component;
};
let session: { token: string } | null = null;
let tenants: { id: string; name: string; role: string }[] = [];
const offered = vi.fn(async () => true);
const tenantsRead = vi.fn(async () => tenants);

beforeEach(() => {
  vi.resetModules();
  // The Inbox page exists (the team shell and desk switches), so the Applications view can link to it.
  vi.stubEnv('CORRIDRA_UX_SHELLS_V2', 'true');
  vi.stubEnv('CORRIDRA_UX_TEAM_DESK_V41', 'true');
  offered.mockClear();
  tenantsRead.mockClear();
  vi.doMock(web.resolve('next/headers'), () => ({ headers: async () => new Headers() }));
  vi.doMock(web.resolve('next/navigation'), () => ({
    notFound: () => {
      throw new Error('NOT FOUND');
    },
    redirect: (to: string) => {
      throw new Error(`REDIRECT ${to}`);
    },
  }));
  vi.doMock(web.resolve('next/link'), () => ({ default: marker('Link') }));
  vi.doMock(resolve('apps/web/lib/foundations.ts'), () => ({
    foundations: () => ({
      ready: Promise.resolve(),
      provider: { getSession: async () => session },
      access: { tenants: tenantsRead },
      staffProgrammeDesk: { offered },
    }),
  }));
  vi.doMock(resolve('apps/web/lib/programme-applications-offered.ts'), () => ({
    programmeApplicationsOffered: async () => true,
  }));
  vi.doMock(resolve('apps/web/components/ux/team-context-publisher.tsx'), () => ({
    TeamContextPublisher: marker('TeamContextPublisher'),
  }));
  vi.doMock(resolve('apps/web/app/operator/delegations/delegations-lists.tsx'), () => ({
    DelegationsLists: marker('DelegationsLists'),
  }));
  vi.doMock(resolve('apps/web/app/operator/delegations/managed-programme.tsx'), () => ({
    ManagedProgramme: marker('ManagedProgramme'),
  }));
  vi.doMock(resolve('apps/web/app/operator/delegations/independent-programme.tsx'), () => ({
    IndependentProgramme: marker('IndependentProgramme'),
  }));
  vi.doMock(resolve('apps/web/app/operator/delegations/programme-tabs.tsx'), () => ({
    ProgrammeCrumbs: marker('ProgrammeCrumbs'),
    ProgrammeTitle: marker('ProgrammeTitle'),
  }));
});
afterEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
  session = null;
  tenants = [];
});

const pages = {
  overview: 'app/operator/delegations/page',
  corridra: 'app/operator/delegations/corridra/[programmeId]/page',
  independent: 'app/operator/delegations/independent/[programmeId]/page',
} as const;
async function render(which: keyof typeof pages) {
  const { default: Page } = await import(/* @vite-ignore */ `../../apps/web/${pages[which]}`);
  return Page({
    params: Promise.resolve({ programmeId: programme }),
    searchParams: Promise.resolve({ workspace }),
  });
}
/** Every element in a rendered tree: its type name and its props. */
function walk(node: ReactNode, out: { name: string; props: Record<string, unknown> }[] = []) {
  if (Array.isArray(node)) node.forEach((child) => walk(child, out));
  else if (isValidElement(node)) {
    const props = node.props;
    const type = node.type as string | { name?: string };
    out.push({ name: typeof type === 'string' ? type : (type.name ?? ''), props });
    for (const value of Object.values(props)) walk(value as ReactNode, out);
  }
  return out;
}
const text = (node: ReactNode) =>
  walk(node)
    .flatMap(({ props }) =>
      [props.children, props.title].filter((value): value is string => typeof value === 'string'),
    )
    .join(' ');

describe('signed out', () => {
  for (const which of Object.keys(pages) as (keyof typeof pages)[])
    test(`the ${which} page sends the person to sign in and reads nothing`, async () => {
      const error = await render(which).then(
        () => new Error('no redirect'),
        (e: Error) => e,
      );
      expect(error.message).toMatch(/^REDIRECT \/operator\/signin\?next=/);
      expect(tenantsRead).not.toHaveBeenCalled();
      expect(offered).not.toHaveBeenCalled();
    });
});

describe('a session with no staff workspace (a customer or a helper)', () => {
  for (const which of Object.keys(pages) as (keyof typeof pages)[])
    test(`the ${which} page says access is unavailable and draws no view`, async () => {
      session = { token: 'customer' };
      const tree = await render(which);
      const names = walk(tree).map(({ name }) => name);
      expect(text(tree)).toContain('Workspace access is unavailable.');
      for (const body of ['DelegationsLists', 'ManagedProgramme', 'IndependentProgramme'])
        expect(names).not.toContain(body);
      expect(offered).not.toHaveBeenCalled();
    });
});

describe('roles', () => {
  test('the overview hands each role its own views and asks the desk only for owners and admins', async () => {
    session = { token: 'staff' };
    for (const [role, views, asked] of [
      ['owner', ['corridra', 'independent', 'applications'], true],
      ['admin', ['corridra', 'independent', 'applications'], true],
      ['operator', ['corridra'], false],
      ['reviewer', ['corridra'], false],
      ['viewer', ['corridra'], false],
      ['contributor', [], false],
    ] as const) {
      offered.mockClear();
      tenants = [{ id: workspace, name: 'Synthetic staff', role }];
      const lists = walk(await render('overview')).find(({ name }) => name === 'DelegationsLists')!;
      expect(lists.props.views, role).toEqual(views);
      expect(offered.mock.calls.length > 0, role).toBe(asked);
      expect(lists.props.applicationsHref, role).toBe(
        asked ? `/operator/inbox?workspace=${workspace}&tab=applications` : null,
      );
    }
  });

  test('an operator, reviewer or viewer opening an independent programme gets the denial and the desk is never asked', async () => {
    session = { token: 'staff' };
    for (const role of ['operator', 'reviewer', 'viewer', 'contributor']) {
      offered.mockClear();
      tenants = [{ id: workspace, name: 'Synthetic staff', role }];
      const tree = await render('independent');
      const names = walk(tree).map(({ name }) => name);
      expect(names, role).not.toContain('IndependentProgramme');
      expect(text(tree), role).toContain(
        'Only owners and admins can open an independent programme. Corridra-managed programmes stay open to you.',
      );
      expect(offered, role).not.toHaveBeenCalled();
    }
  });

  test('an owner opens an independent programme only while the desk module is installed', async () => {
    session = { token: 'staff' };
    tenants = [{ id: workspace, name: 'Synthetic staff', role: 'owner' }];
    expect(walk(await render('independent')).map(({ name }) => name)).toContain(
      'IndependentProgramme',
    );
    offered.mockResolvedValueOnce(false);
    const missing = await render('independent');
    expect(walk(missing).map(({ name }) => name)).not.toContain('IndependentProgramme');
    expect(text(missing)).toContain(
      'Independent programmes are unavailable until the desk module is installed.',
    );
  });

  test('an address that is not a programme id is not found', async () => {
    session = { token: 'staff' };
    tenants = [{ id: workspace, name: 'Synthetic staff', role: 'owner' }];
    for (const which of ['corridra', 'independent'] as const) {
      const { default: Page } = await import(/* @vite-ignore */ `../../apps/web/${pages[which]}`);
      await expect(
        Page({
          params: Promise.resolve({ programmeId: 'not-an-id' }),
          searchParams: Promise.resolve({ workspace }),
        }),
      ).rejects.toThrow('NOT FOUND');
    }
  });
});
