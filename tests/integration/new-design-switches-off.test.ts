import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { customerTabs } from '../../apps/web/lib/ux/customer-navigation';
import { customerSearchPages, type PageEntry } from '../../apps/web/lib/ux/customer-search-pages';

// The new designs of claude/home-v44 are live by default and keep an off switch (owner, 28 Nov 2026). Each switch
// set to exactly "false" returns its surface to what main drew before; unset, the new design is drawn.
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  type: unknown,
  props?: unknown,
  ...children: unknown[]
) => unknown;
const render = web('react-dom/server').renderToStaticMarkup as (element: unknown) => string;
const read = (path: string) => readFileSync(resolve(path), 'utf8');
const load = async (path: string) => await import(/* @vite-ignore */ `../../apps/web/${path}`);

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    className,
  }: {
    children: unknown;
    href: string;
    className?: string;
  }) => createElement('a', { href, className }, children as never),
}));
vi.doMock(web.resolve('next/navigation'), () => ({
  redirect: (to: string) => {
    throw new Error('redirect:' + to);
  },
  notFound: () => {
    throw new Error('notFound');
  },
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  usePathname: () => '/',
}));
vi.mock('../../packages/config/src/index.ts', () => ({
  readNeonAuthConfig: () => ({ NEON_AUTH_BASE_URL: 'https://auth.example' }),
}));
vi.mock('../../apps/web/lib/foundations', () => ({ foundations: () => ({}) }));
vi.mock('../../apps/web/lib/neon-auth', () => ({
  neonAuth: () => ({ getSession: async () => ({ data: { user: { id: 'user-1' } } }) }),
}));
vi.mock('../../apps/web/components/workspace-shell', () => ({
  WorkspaceShell: ({ children, title }: { children: unknown; title: string }) =>
    createElement('main', { 'data-shell': 'workspace', 'data-title': title }, children),
}));
vi.mock('../../apps/web/components/customer-shell', () => ({
  CustomerShell: ({ children, title }: { children: unknown; title: string }) =>
    createElement('main', { 'data-shell': 'customer', 'data-title': title }, children),
}));

const names = [
  'CORRIDRA_UX_ACCESS_WINDOW_V11',
  'CORRIDRA_UX_WORK_SIGNIN_V12',
  'CORRIDRA_UX_PLAN_V10',
  'CORRIDRA_UX_START_V13',
];
beforeEach(() => {
  for (const key of names) delete process.env[key];
});
afterEach(() => {
  for (const key of names) delete process.env[key];
});

const labels = (pages: PageEntry[]) => pages.map((p) => p.label);
const everything = {
  companies: true,
  move: false,
  billing: true,
  notificationSettings: true,
  organisationProfiles: true,
  workspaces: [{ id: 'w1', name: 'One' }],
};

describe('customer account v18', () => {
  it('the sidebar is Home, My Work, Companies, Delegations, More, with no switch', () => {
    expect(customerTabs({ companies: true, move: false }).map((t) => t.label)).toEqual([
      'Home',
      'My Work',
      'Companies',
      'Delegations',
      'More',
    ]);
  });
  it('Search finds My Work, Meetings, Results and Delegations', () => {
    const on = labels(customerSearchPages(everything));
    expect(on).toEqual(expect.arrayContaining(['My Work', 'Meetings', 'Results', 'Delegations']));
    expect(on).not.toContain('Reports');
  });
  it('the shell always draws Acting for, and no page reads an account v18 setting', () => {
    const shell = read('apps/web/components/customer-shell.tsx');
    expect(shell).toContain('<ActingFor />');
    expect(shell).not.toContain('ACCOUNT_V18');
    expect(read('apps/web/app/account/page.tsx')).not.toContain('ACCOUNT_V18');
    expect(read('apps/web/app/account/meetings/page.tsx')).toContain(
      '<MyWorkTabs current="meetings" meetings />',
    );
  });
  it('the Delegations and My Businesses pages exist', async () => {
    const { default: hub } = await load('app/account/delegation-hub/page.tsx');
    expect(render(hub())).toContain('data-title="Delegations"');
  });
  it('Request assistance explains the three steps and says plainly that sending is not available yet', async () => {
    const { default: assist } = await load('app/account/delegations/assist/page.tsx');
    const html = render(assist());
    expect(html).toContain('data-title="Request assistance"');
    for (const step of ['You describe it', 'The team proposes', 'You accept'])
      expect(html).toContain(step);
    expect(html).toContain('is not available yet');
    expect(html).not.toContain('<button');
    const { default: hub } = await load('app/account/delegation-hub/page.tsx');
    expect(render(hub())).toContain('href="/account/delegations/assist"');
  });
  it('the request page has the seven tabs of the canvas', () => {
    const source = read('apps/web/app/account/rooms/[requestId]/room-view.tsx');
    for (const word of ['Files', 'Messages', 'Details and changes', 'Suppliers'])
      expect(source).toContain(`'${word}'`);
  });
  it('the company list has the Fit and Evidence columns', () => {
    const source = read('apps/web/app/account/companies/company-portfolio.tsx');
    expect(source).toContain('<th scope="col">Fit</th>');
    expect(source).toContain('<th scope="col">Evidence</th>');
  });
});

describe('sign-up window switch', () => {
  it('off, /signup is the earlier account page; unset, the window', async () => {
    const { SignupAccess } = await load('app/signup/signup-access.tsx');
    expect(render(createElement(SignupAccess))).toMatch(/class="operator-page aw[ "]/);
    process.env.CORRIDRA_UX_ACCESS_WINDOW_V11 = 'false';
    const before = render(createElement(SignupAccess));
    expect(before).toContain('data-shell="workspace"');
    expect(before).toContain('data-title="Create your account."');
    expect(before).toContain(
      '<section class="ux-account-access" aria-label="Customer account access">',
    );
    expect(before).not.toContain('operator-page aw');
  });
});

describe('work sign-in window switch', () => {
  it('off, /contributor/signin is the earlier workspace page; unset, the window', async () => {
    const { default: page } = await load('app/contributor/signin/page.tsx');
    const on = render(await page({ searchParams: Promise.resolve({}) }));
    expect(on).toMatch(/class="operator-page aw[ "]/);
    expect(on).toContain('Helper sign-in.');
    process.env.CORRIDRA_UX_WORK_SIGNIN_V12 = 'false';
    const before = render(await page({ searchParams: Promise.resolve({}) }));
    expect(before).toContain('data-title="Sign in to your assigned tasks."');
    expect(before).toContain('href="/operator/forgot-password?for=helper"');
    expect(before).not.toContain('operator-page aw');
  });
  it('off, /operator/signin and /access/team draw the earlier pages', () => {
    const operator = read('apps/web/app/operator/signin/page.tsx');
    expect(operator).toContain("if (uxSwitchOn('CORRIDRA_UX_WORK_SIGNIN_V12'))");
    expect(operator).toContain('title="Sign in to your workspace."');
    const team = read('apps/web/app/access/team/page.tsx');
    expect(team).toMatch(
      /if \(!uxSwitchOn\('CORRIDRA_UX_WORK_SIGNIN_V12'\)\)\s+return <TeamDoorBefore offerInterest=\{offerInterest\} \/>;/,
    );
    expect(team).toContain('<AccessPage id="team"');
  });
});

describe('request window switch', () => {
  it('is passed to the form by /plan and the private request page', () => {
    expect(read('apps/web/app/plan/page.tsx')).toContain(
      "windowDesign={uxSwitchOn('CORRIDRA_UX_PLAN_V10')}",
    );
    expect(read('apps/web/app/account/request/[workspaceId]/page.tsx')).toContain(
      "windowDesign={uxSwitchOn('CORRIDRA_UX_PLAN_V10')}",
    );
  });
  it('off, the form has no window panes and keeps the earlier side summary', () => {
    const intake = read('apps/web/app/plan/intake.tsx');
    expect(intake).toContain(
      "className={windowDesign ? 'guide-plan-body pv-window' : 'guide-plan-body'}",
    );
    expect(intake).toContain('{!windowDesign && !finished && (');
    expect(intake).toContain('className="ux-brief-summary"');
    expect(intake).toContain('<h2 id="pending-request-title">{say(\'form.pending.title\')}</h2>');
  });
  it('scopes every window rule, so the stylesheet changes nothing while off', () => {
    const css = read('apps/web/app/plan/plan-v10.css').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const match of css.matchAll(/([^{}]+)\{/g)) {
      const selector = match[1]!.trim();
      if (selector.startsWith('@') || /^(from|to|\d+%)$/.test(selector)) continue;
      for (const part of selector.split(','))
        expect(part, part).toMatch(/\.pv-|\[data-plan-v10\]|\.hv7/);
    }
  });
});

describe('start page switch', () => {
  it('unset, /start offers the three choices; off, it does not exist', async () => {
    const { default: page } = await load('app/start/page.tsx');
    const html = render(page());
    expect(html).toContain('How would you like to continue?');
    expect(html).toContain('href="/plan"');
    process.env.CORRIDRA_UX_START_V13 = 'false';
    expect(() => page()).toThrow('notFound');
  });
  it('off, the sign-in window sends No account yet to /plan', () => {
    expect(read('apps/web/components/account-access.tsx')).toContain(
      "href={uxSwitchOn('CORRIDRA_UX_START_V13') ? '/start' : '/plan'}",
    );
  });
});

describe('request page withdrawal', () => {
  it('offers Withdraw request only through the withdrawal command, with a reason of 10 to 500 characters', () => {
    const source = read('apps/web/app/account/rooms/[requestId]/room-withdraw.tsx');
    expect(source).toContain('/api/customer-request-withdrawals');
    expect(source).toContain("action: 'withdraw'");
    expect(source).toContain('if (!open) return null');
    expect(source).toContain('minReason = 10');
    expect(source).toContain('maxReason = 500');
    expect(read('apps/web/app/account/rooms/[requestId]/room-view.tsx')).toContain('<RoomWithdraw');
  });
});
