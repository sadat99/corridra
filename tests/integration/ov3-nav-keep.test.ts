import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { isPaletteShortcut } from '../../apps/web/lib/ux/palette';
import {
  operatorSlugs,
  reservedOperatorSegments,
  sectionForSlug,
} from '../../apps/web/lib/operator-urls';
import { operatorReturnTo, workspaceSections } from '../../apps/web/lib/workspace-navigation';
import { menuPaletteLinks } from '../../apps/web/lib/ux/team-map';

// Operator v3 (keep) cases: behaviour that must not change. Each passes on main before the staff shell change and
// after it. They use only what both versions export. The new contract is ov3-nav.test.ts.
const read = (path: string) =>
  readFileSync(new URL(`../../apps/web/${path}`, import.meta.url), 'utf8');
const roles = ['owner', 'admin', 'operator', 'reviewer', 'viewer'] as const;
const workspace = '123e4567-e89b-42d3-a456-426614174000';
const all = { supply: true, programmeApplications: true, ownerPage: true, problemReports: true };

describe('OV3-01 (keep) the command palette and the top-bar Search stay', () => {
  test('OV3-01 (keep) Ctrl K and Command K open the palette, and the header keeps its Search button', () => {
    const base = { key: 'k', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false };
    expect(isPaletteShortcut({ ...base, ctrlKey: true })).toBe(true);
    expect(isPaletteShortcut({ ...base, metaKey: true })).toBe(true);
    expect(read('components/ux/team-palette.tsx')).toContain('ux-palette-trigger');
  });
  test('OV3-01 (keep) the palette lists every section a role may open, by the word the menu shows', () => {
    for (const role of roles) {
      const links = menuPaletteLinks(role, true, workspace, all);
      const hrefs = links.map((link) => link.href);
      for (const section of workspaceSections)
        expect(
          hrefs.includes(`/operator/${operatorSlugs[section.id]}?workspace=${workspace}`),
          `${role} ${section.id}`,
        ).toBe((section.roles as readonly string[]).includes(role));
      expect(links.map((link) => link.label)).toContain('Missions');
      expect(links.map((link) => link.label)).not.toContain('All Tools');
    }
  });
});

describe('OV3-02 (keep) sign-in and "Confirm it is you" have no workspace field', () => {
  test('OV3-02 (keep) neither the sign-in form nor the authenticator check draws a workspace choice', () => {
    for (const file of [
      'app/operator/signin/signin-form.tsx',
      'app/operator/authenticator-check.tsx',
    ]) {
      const source = read(file);
      expect(source, file).not.toContain('<select');
      expect(source, file).not.toMatch(/name="workspace"|id="operator-workspace-select"/);
    }
  });
});

describe('OV3-07 (keep) every old route, # address and deep link still resolves', () => {
  test('OV3-07 (keep) each of the 18 section words and its # address still names its section', () => {
    expect(workspaceSections).toHaveLength(18);
    for (const section of workspaceSections) {
      expect(sectionForSlug(operatorSlugs[section.id]), section.id).toBe(section.id);
      expect(operatorReturnTo('/operator#' + section.id), section.id).toBe(
        '/operator#' + section.id,
      );
    }
  });
  test('OV3-07 (keep) every earlier reserved page is still reserved and still exists', () => {
    for (const word of [
      'owner',
      'setup',
      'signin',
      'forgot-password',
      'reset-password',
      'view-as',
      'business',
      'problem-reports',
      'supply',
      'invoice-issuer',
      'inbox',
      'all-tools',
      'delegations',
    ]) {
      expect([...reservedOperatorSegments], word).toContain(word);
      // View As, All Tools and the Business list stopped being pages (ADR-099); the proxy redirects their addresses.
      if (!['delegations', 'view-as', 'all-tools', 'business'].includes(word))
        expect(
          existsSync(new URL(`../../apps/web/app/operator/${word}`, import.meta.url)),
          word,
        ).toBe(true);
    }
  });
  test('OV3-07 (keep) the palette finds every place a role may open, so nothing is orphaned', () => {
    for (const role of roles) {
      const ids = new Set(menuPaletteLinks(role, true, workspace, all).map((link) => link.id));
      for (const section of workspaceSections)
        expect(ids.has(section.id), `${role} ${section.id}`).toBe(
          (section.roles as readonly string[]).includes(role),
        );
    }
  });
});
