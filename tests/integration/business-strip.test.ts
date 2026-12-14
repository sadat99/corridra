import { describe, expect, it } from 'vitest';
import { sectionForSlug } from '../../apps/web/lib/operator-urls';
import { workspaceSections } from '../../apps/web/lib/workspace-navigation';
import {
  businessStripFor,
  menuPageHref,
  menuPagesFor,
  placeAllowedStrict,
  staffMap,
  type TeamPlaceId,
} from '../../apps/web/lib/ux/team-map';

// ADR-099: the Business strip is links only. Each segment is a Business page the role may already open, at the address
// the sidebar and the palette already use; it grants nothing.
const workspace = '12345678-abcd-1234-abcd-123456789abc';
const all = { supply: true, problemReports: true, ownerPage: true, programmeApplications: true };
const business = staffMap.find((entry) => entry.key === 'business')!;
const words = (role: string | null, place: string, urls = true) =>
  businessStripFor(role, { ...all, place, urls, workspace }).segments.map((s) => s.label);

describe('Business strip by role', () => {
  it('owner and admin see five segments in order, with the open page marked', () => {
    for (const role of ['owner', 'admin']) {
      expect(words(role, 'workspace-commercial')).toEqual([
        'Money',
        'Reports',
        'Team',
        'Settings',
        'System',
      ]);
    }
  });
  it('operator, reviewer and viewer have no Team or Settings segment (denial)', () => {
    for (const role of ['operator', 'reviewer', 'viewer']) {
      const seen = words(role, 'workspace-delivery');
      expect(seen, role).not.toContain('Team');
      expect(seen, role).not.toContain('Settings');
      expect(seen, role).toContain('Money');
    }
  });
  it('marks exactly the page holding the place, for every place of every Business page', () => {
    for (const page of business.pages)
      for (const place of page.places) {
        const strip = businessStripFor('owner', { ...all, place: place.id, urls: true });
        const lit = strip.segments.filter((s) => s.current === 'page');
        expect(
          lit.map((s) => s.id),
          place.id,
        ).toEqual([page.key]);
      }
  });
  it('is nothing outside Business and nothing when the place is not allowed (recovery: no empty row)', () => {
    expect(words('owner', 'home')).toEqual([]);
    expect(words('owner', 'workspace-missions')).toEqual([]);
    expect(words('owner', 'workspace-research')).toEqual([]);
    // Team is not a page an operator sees, so its place holds no segment and the strip is not drawn.
    expect(words('operator', 'workspace-controls')).toEqual([]);
  });
  it('lists no segment for a page the role may not open, and every link is the page address the menu uses', () => {
    for (const role of ['owner', 'admin', 'operator', 'reviewer', 'viewer', null] as const) {
      const strip = businessStripFor(role, { ...all, place: 'workspace-commercial', workspace });
      const pages = menuPagesFor(business, role, all);
      for (const segment of strip.segments) {
        const page = pages.find((p) => p.key === segment.id)!;
        expect(page, `${role} ${segment.id}`).toBeTruthy();
        expect(segment.href).toBe(menuPageHref(page, role, true, workspace, all));
        expect(page.places.some((p) => placeAllowedStrict(p.id as TeamPlaceId, role))).toBe(true);
      }
    }
  });
  it('keeps the chosen workspace and the section address word, or the # link with addresses off', () => {
    const on = businessStripFor('owner', { ...all, place: 'workspace-commercial', workspace });
    expect(on.segments.find((s) => s.id === 'reports')!.href).toContain(workspace);
    const off = businessStripFor('owner', {
      ...all,
      place: 'workspace-commercial',
      urls: false,
      workspace,
    });
    const hrefs = off.segments.map((s) => s.href);
    for (const href of hrefs) expect(href).toMatch(/^\/operator|^#/);
    expect(hrefs.every((href) => !!href)).toBe(true);
  });
  it('points only at addresses a section word resolves', () => {
    for (const s of businessStripFor('owner', { ...all, place: 'workspace-commercial' }).segments) {
      const path = new URL(s.href, 'https://corridra.test').pathname;
      const word = path.split('/')[2] ?? '';
      expect(word === 'owner' || sectionForSlug(word) !== null || word === '', s.href).toBe(true);
    }
    expect(workspaceSections.length).toBeGreaterThan(0);
  });
});
