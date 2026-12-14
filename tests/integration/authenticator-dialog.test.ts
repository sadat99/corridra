import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, test, vi } from 'vitest';
import {
  closeAuthenticatorDialog,
  openAuthenticatorDialog,
  readAuthenticatorDialog,
  readServerAuthenticatorDialog,
  subscribeAuthenticatorDialog,
} from '../../apps/web/lib/ux/authenticator-dialog';
import { authenticatorReturnTarget } from '../../apps/web/lib/authenticator-check';
import { teamAccountLinks } from '../../apps/web/lib/ux/team-map';

// ADR-099: the Authenticator is a pop-up (the shared Dialog) over the page in view. The check itself, the code call, the
// five-minute window and the step-up dialog are unchanged (ADR-020); the browser side is tests/operator/zz-authenticator-result.spec.ts.
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  t: unknown,
  p?: unknown,
  ...c: unknown[]
) => unknown;
const renderToStaticMarkup = web('react-dom/server').renderToStaticMarkup as (e: unknown) => string;
const read = (path: string) =>
  readFileSync(new URL(`../../apps/web/${path}`, import.meta.url), 'utf8');

describe('the pop-up store', () => {
  test('opens and closes, tells every listener once per change, and is closed on the server', () => {
    const seen: boolean[] = [];
    const stop = subscribeAuthenticatorDialog(() => seen.push(readAuthenticatorDialog()));
    expect(readAuthenticatorDialog()).toBe(false);
    openAuthenticatorDialog();
    openAuthenticatorDialog();
    expect(readAuthenticatorDialog()).toBe(true);
    closeAuthenticatorDialog();
    closeAuthenticatorDialog();
    expect(readAuthenticatorDialog()).toBe(false);
    stop();
    openAuthenticatorDialog();
    closeAuthenticatorDialog();
    expect(seen).toEqual([true, false]);
    expect(readServerAuthenticatorDialog()).toBe(false);
  });
});

describe('the account menu opens the pop-up on a workspace page and links to it elsewhere', () => {
  async function menu(pathname: string, role: string | null, workspaceOnPage = true) {
    vi.resetModules();
    vi.stubGlobal('window', { location: { hash: '', search: '' } });
    vi.doMock(web.resolve('react'), async (original) => {
      const react = await original<Record<string, unknown>>();
      return {
        ...react,
        useSyncExternalStore: (_s: unknown, get: () => unknown, server: () => unknown) => {
          const value = get();
          return typeof value === 'string' || typeof value === 'boolean' ? value : server();
        },
      };
    });
    vi.doMock(web.resolve('next/navigation'), () => ({ usePathname: () => pathname }));
    vi.doMock(web.resolve('next/link'), () => ({
      default: ({ children, href, ...rest }: { children: unknown; href: string }) =>
        createElement('a', { href, ...rest }, children as never),
    }));
    vi.doMock('../../apps/web/lib/ux/team-context', async (original) => {
      const real = await original<Record<string, unknown>>();
      const context = { tenant: '', role };
      return { ...real, readTeamContext: () => context, readServerTeamContext: () => context };
    });
    vi.doMock('../../apps/web/lib/ux/team-flags', () => ({
      publishTeamFlags: () => undefined,
      subscribeTeamFlags: () => () => undefined,
      readTeamFlags: () => ({ urls: true, problemReports: true }),
      readServerTeamFlags: () => ({ urls: true, problemReports: true }),
    }));
    vi.doMock('../../apps/web/components/language-provider', () => ({
      useLanguage: () => ({ locale: 'en', offered: [{ code: 'en' }], t: (key: string) => key }),
    }));
    // The real menu keeps its panel empty until it is opened; the rows are what is under test here.
    vi.doMock('../../apps/web/components/ux/overflow-menu', () => ({
      OverflowMenu: ({ children }: { children: unknown }) =>
        createElement('div', null, children as never),
      MenuButton: ({ children, ...rest }: { children: unknown }) =>
        createElement('button', { role: 'menuitem', ...rest }, children as never),
    }));
    const { TeamAccountMenu } = await import(
      /* @vite-ignore */ '../../apps/web/components/ux/team-utility-menus'
    );
    if (workspaceOnPage)
      (
        await import(/* @vite-ignore */ '../../apps/web/lib/ux/authenticator-dialog')
      ).hostAuthenticatorDialog();
    const html = renderToStaticMarkup(createElement(TeamAccountMenu));
    vi.unstubAllGlobals();
    return html;
  }
  test.each(['owner', 'operator', 'viewer'])(
    '%s on Today: Authenticator is a button that closes the menu, not a link',
    async (role) => {
      for (const path of ['/operator', '/operator/missions']) {
        const html = await menu(path, role);
        expect(html).toMatch(/<button[^>]*data-menu-close[^>]*>Authenticator<\/button>/);
        expect(html).not.toContain('href="/operator/authenticator"');
        expect(html).toContain('Your access:');
        expect(html).toContain('Your Problem Reports');
        expect(html).toContain('Sign Out');
      }
    },
  );
  test('where the workspace is not on the page (a mission room) the row stays a link to the address', async () => {
    const html = await menu('/operator/missions/abc', 'owner', false);
    expect(html).toContain('href="/operator/authenticator"');
    expect(html).toContain('>Authenticator</a>');
  });
  test('the model still lists the Authenticator for every role, the unknown role included', () => {
    for (const role of ['owner', 'admin', 'operator', 'reviewer', 'viewer', null])
      expect(teamAccountLinks(role, true).map((link) => link.id)).toContain(
        'workspace-authenticator',
      );
  });
});

describe('the pop-up holds the one check, unchanged', () => {
  test('the workspace draws it in the shared Dialog, with the same section id, over the page in view', () => {
    const source = read('app/operator/workspace.tsx');
    expect(source).toContain('<Dialog');
    expect(source).toContain('title="Authenticator"');
    expect(source).toContain('id="workspace-authenticator"');
    expect(source).toContain('<AuthenticatorCheck');
    expect(source).toContain('returnTo={authenticatorReturnTarget(');
    // Opened by its address it sits over Today; opened from the menu it keeps the section in view.
    expect(source).toContain(
      "const view = sectionAllowed && !authenticatorByAddress ? panelFor(sectionId) : 'overview';",
    );
    expect(source).not.toContain("hidden={view !== 'workspace-authenticator'}");
    // The pop-up stays mounted so its address target exists, but it cannot be closed while a code is being checked, and
    // the form starts fresh each time it opens or closes, so an old "accepted at" line never outlives its five minutes.
    expect(source).toMatch(
      /title="Authenticator"\s+keepMounted\s+locked=\{authenticatorChecking \|\| busy\}/,
    );
    expect(source).toContain("key={authenticatorOpen ? 'open' : 'closed'}");
    expect(source).toContain('onChecking={setAuthenticatorChecking}');
  });
  test('closing goes back to the section the person came from, or to Today', () => {
    expect(authenticatorReturnTarget('workspace-missions', 'operator')).toMatchObject({
      href: '#workspace-missions',
    });
    expect(authenticatorReturnTarget('', 'operator')).toBeNull();
    expect(authenticatorReturnTarget('workspace-authenticator', 'operator')).toBeNull();
    expect(read('app/operator/workspace.tsx')).toContain(
      "router.push('/operator' + workspaceQuery(tenant))",
    );
  });
  async function check(heading?: boolean) {
    vi.resetModules();
    vi.doMock('../../apps/web/app/operator/operator-flags', () => ({
      useOperatorFlags: () => ({ teamDeskV41: true }),
    }));
    const { AuthenticatorCheck } = await import(
      /* @vite-ignore */ '../../apps/web/app/operator/authenticator-check'
    );
    return renderToStaticMarkup(
      createElement(AuthenticatorCheck, {
        busy: false,
        act: async () => true,
        returnTo: null,
        tenant: '',
        ...(heading === undefined ? {} : { heading }),
      }),
    );
  }
  test('the form keeps its code field, its name and its button inside the pop-up', async () => {
    const html = await check(false);
    expect(html).toContain('name="code"');
    expect(html).toContain('one-time-code');
    expect(html).toContain('Verify Again');
    expect(html).toContain('Stay signed in while you verify.');
  });
  test('the pop-up has its own title, so the check draws no second heading; the panel form still does', async () => {
    const inDialog = await check(false);
    expect(inDialog).not.toContain('<h2');
    expect(inDialog).toContain('Use a fresh code from your authenticator app');
    const panel = await check();
    expect(panel).toContain('<h2>Confirm a sensitive action</h2>');
  });
});
