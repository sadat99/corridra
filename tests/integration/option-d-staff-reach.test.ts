import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sectionForSlug } from '../../apps/web/lib/operator-urls';
import { workspaceSections } from '../../apps/web/lib/workspace-navigation';
import {
  deskSegmentsFor,
  pageDrawsOwnStrip,
  type DeskPlaceId,
} from '../../apps/web/lib/ux/page-pattern';
import * as teamMapModule from '../../apps/web/lib/ux/team-map';
import { canOpenInbox } from '../../apps/web/lib/ux/team-inbox';

// Operator OS Option D, Phase 1: the per-role reach baseline. Navigation may regroup, rename and move
// links; it may not remove or widen what a role can reach. This file computes, for each role and each
// combination of the server options, the set of places reachable through the sidebar, the page segments,
// the All Tools index (once it exists) and the account menu, plus the fixed in-page links of the page
// bodies (the same before and after). Operator v3 (OV3-07) draws the menu as five rows, so the walk takes each row and
// every page under it (the family rows and the Business landing list); the set must still equal the frozen one. The set was generated once on menu v3 (main 878f889, with
// CORRIDRA_UX_SHELLS_V2, CORRIDRA_UX_TEAM_DESK_V41 and CORRIDRA_UX_OPERATOR_URLS on) and is frozen in
// fixtures/option-d-reach-before.json. The same test runs on the new shell and must equal it.
//
// Rewrite the fixture only for a deliberate product decision:
//   OPTION_D_REACH_WRITE=1 pnpm vitest run tests/integration/option-d-staff-reach.test.ts
// Navigation grants nothing: the server still decides every action.

const roles = ['owner', 'admin', 'operator', 'reviewer', 'viewer', null] as const;
type Role = (typeof roles)[number];
const optionNames = [
  'supply',
  'problemReports',
  'ownerPage',
  'programmeApplications',
  'invoiceIssuer',
] as const;
type Options = Record<(typeof optionNames)[number], boolean> & { inboxPage?: boolean };

const combos: Options[] = Array.from({ length: 1 << optionNames.length }, (_, bits) => {
  const options = {} as Options;
  optionNames.forEach((name, index) => {
    options[name] = (bits & (1 << index)) !== 0;
  });
  return options;
});
const comboName = (options: Options) =>
  optionNames.map((name) => (options[name] ? name : '-' + name)).join(' ');

const fixturePath = join(__dirname, 'fixtures/option-d-reach-before.json');
const workspace = '12345678-abcd-1234-abcd-123456789abc';
const sectionIds = new Set<string>(workspaceSections.map((section) => section.id));

/** An address of the staff shell, as a place key. A closed table: an address that is none of these fails the test. */
function keysOfHref(href: string): string[] {
  const url = new URL(href, 'https://corridra.test');
  const path = url.pathname;
  const hash = url.hash.replace(/^#/, '');
  const tab = url.searchParams.get('tab') ?? '';
  if (path === '/operator') {
    if (!hash) return ['home'];
    if (sectionIds.has(hash)) return [hash];
    throw new Error('unknown fragment ' + href);
  }
  const first = /^\/operator\/([^/]+)/.exec(path)?.[1] ?? '';
  const section = sectionForSlug(first);
  if (section) {
    if (tab === 'settings-applications') return [section, 'inbox:applications'];
    if (tab === 'settings-reports') return [section, 'inbox:reports'];
    if (tab === 'settings-erasure') return [section, 'inbox:erasure'];
    return [section];
  }
  if (first === 'owner') return ['owner'];
  if (first === 'inbox') return tab ? ['inbox:' + tab] : ['inbox'];
  if (first === 'supply') return ['supply'];
  if (first === 'invoice-issuer') return ['invoice-issuer'];
  if (first === 'problem-reports') return ['problem-reports'];
  if (first === 'all-tools') return ['all-tools'];
  if (first === 'business') return ['business'];
  // The Delegations overview (the Programmes row since Guardian G78, option B). The one place on it that menu v3
  // reached is the applications list its Applications view links to; the overview and programme pages themselves are
  // new work (inventory rows S06-01 and S07-01, still counted as missing), so they add no place to this baseline.
  if (path === '/operator/delegations') return ['inbox:applications'];
  throw new Error('unclassified address ' + href);
}

type TeamMapApi = typeof teamMapModule & {
  allToolsFor?: (role: Role, options: Record<string, unknown>) => { items: { href: string }[] }[];
};
const api = teamMapModule as TeamMapApi;

/**
 * The addresses the shell offers for one role: the five menu rows, the page under each (a tab of a family row or a row
 * of the Business landing), then the account menu, then All Tools if it exists.
 */
function shellHrefs(role: Role, options: Options, urls: boolean): string[] {
  const menuOptions: Parameters<typeof api.menuEntriesFor>[1] & Options = options;
  const hrefs: string[] = [];
  for (const entry of api.menuEntriesFor(role, menuOptions)) {
    hrefs.push(api.menuEntryHref(entry, role, urls, workspace, menuOptions));
    for (const page of entry.pages)
      hrefs.push(api.menuPageHref(page, role, urls, workspace, menuOptions));
  }
  for (const link of api.teamAccountLinks(
    role,
    urls,
    workspace,
    '',
    options.problemReports ? { current: false } : undefined,
  ))
    hrefs.push(link.href);
  if (api.allToolsFor)
    for (const section of api.allToolsFor(role, { ...options, urls, workspace }))
      for (const row of section.items) hrefs.push(row.href);
  return hrefs;
}

/** Links inside the page bodies, which this phase does not touch: the same before and after. */
function inPage(place: string, role: Role, options: Options): string[] {
  switch (place) {
    case 'workspace-missions':
      return ['mission-page'];
    case 'workspace-network':
      return ['network-tasks'];
    case 'supply':
      return ['supply-dnc', 'supply-mission', 'supply-candidate'];
    case 'inbox':
      return [
        'inbox:erasure',
        'inbox:helpers',
        ...(options.problemReports ? ['inbox:reports'] : []),
        ...(options.programmeApplications ? ['inbox:applications'] : []),
      ];
    case 'owner':
      return role === 'owner' && options.invoiceIssuer ? ['invoice-issuer'] : [];
    default:
      return [];
  }
}

/** Every place a role reaches: the shell, the segments of each reached page, and the links inside the pages. */
function reach(role: Role, options: Options, urls = true): string[] {
  const found = new Set<string>(['home']);
  for (const href of shellHrefs(role, options, urls))
    for (const key of keysOfHref(href)) found.add(key);
  const queue = [...found];
  while (queue.length > 0) {
    const place = queue.pop()!;
    const more: string[] = inPage(place, role, options);
    if (sectionIds.has(place) || place === 'owner' || place === 'home') {
      const strip = deskSegmentsFor(place as DeskPlaceId, role, {
        urls,
        ownerPage: options.ownerPage,
        workspace,
      });
      for (const segment of strip.segments) more.push(...keysOfHref(segment.href));
    }
    for (const key of more)
      if (!found.has(key)) {
        found.add(key);
        queue.push(key);
      }
  }
  // The index page and the Business landing are ways in, not places a role needed before; they are never counted.
  found.delete('all-tools');
  found.delete('business');
  return [...found].sort();
}

const caseKey = (role: Role, options: Options) => `${role ?? 'unknown'} | ${comboName(options)}`;

const writing = process.env.OPTION_D_REACH_WRITE === '1';
if (writing) {
  const table: Record<string, string[]> = {};
  for (const role of roles)
    for (const options of combos) table[caseKey(role, options)] = reach(role, options);
  writeFileSync(fixturePath, JSON.stringify(table, null, 2) + '\n');
}
const before: Record<string, string[]> = JSON.parse(readFileSync(fixturePath, 'utf8'));

describe('every role reaches exactly the places it reached on menu v3', () => {
  it('has a baseline for every role and option combination', () => {
    expect(Object.keys(before)).toHaveLength(roles.length * combos.length);
    expect(combos).toHaveLength(32);
  });
  for (const role of roles)
    for (const options of combos)
      it(`${caseKey(role, options)}: the reachable places equal the baseline`, () => {
        expect(reach(role, options)).toEqual(before[caseKey(role, options)]);
      });
  it('does not depend on the address form (section words or # links)', () => {
    for (const role of roles)
      for (const options of combos)
        expect(reach(role, options, false), caseKey(role, options)).toEqual(
          reach(role, options, true),
        );
  });
});

describe('navigation reaches nothing a role may not open', () => {
  const sectionRoles = (id: string) =>
    (workspaceSections.find((section) => section.id === id)?.roles ?? []) as readonly string[];
  for (const role of roles)
    for (const options of combos)
      it(`${caseKey(role, options)}: no place beyond the role's own gates`, () => {
        for (const key of reach(role, options)) {
          if (sectionIds.has(key)) expect(sectionRoles(key), key).toContain(role ?? 'viewer');
          if (key === 'owner') {
            expect(options.ownerPage).toBe(true);
            expect(['owner', 'admin']).toContain(role);
          }
          if (key === 'inbox' || key.startsWith('inbox:')) {
            // The lists exist for the roles that triage, and only for them.
            expect(canOpenInbox(role), key).toBe(true);
          }
          if (key.startsWith('supply')) {
            expect(options.supply, key).toBe(true);
            expect(role, key).not.toBeNull();
          }
          if (key === 'invoice-issuer') {
            expect(role).toBe('owner');
            expect(options.invoiceIssuer).toBe(true);
          }
        }
      });
  it('with the role unknown (server render) nothing appears that a viewer may not open', () => {
    for (const options of combos) {
      const viewer = new Set(reach('viewer', options));
      for (const key of reach(null, options)) expect(viewer.has(key), key).toBe(true);
    }
  });
});

// The Option D action inventory (docs/revamp/specs/operator-os-option-d/INVENTORY.csv, 142 rows). Every row is
// classified by its address: a place the navigation reaches, or a named reason it is not reached by navigation.
const excluded = {
  signin: 'sign-in, setup and recovery pages stay on the plain frame',
  viewAs: 'staff customer preview (view-as) keeps its own frame',
  contributor: 'the helper side is its own shell',
  api: 'staff API only: no page',
  publicDelivery: 'public delivery links',
  helpMenu: 'header Help menu',
  all: 'applies to every page, not to one place',
  teamMenu: 'the team menu itself',
  drawer: 'the drawer opener (#workspace-navigation)',
  missing: 'not in source: new work (Phase 3), reported MISSING',
} as const;
const classification: Record<string, { place: string } | { excluded: keyof typeof excluded }> = {
  '/operator (workspace home)': { place: 'home' },
  '/operator#workspace-missions': { place: 'workspace-missions' },
  '/operator#workspace-meetings': { place: 'workspace-meetings' },
  '/operator/inbox?tab=reports': { place: 'inbox:reports' },
  '/operator/inbox?tab=erasure': { place: 'inbox:erasure' },
  '/operator/inbox?tab=applications': { place: 'inbox:applications' },
  '/operator/inbox?tab=helpers': { place: 'inbox:helpers' },
  // These keys are the INVENTORY.csv addresses, kept until the records PR; the billing hub now lives on Money (COVERAGE S13a).
  '/operator#workspace-delivery (billing-services)': { place: 'workspace-commercial' },
  '/operator#workspace-delivery (billing-plans)': { place: 'workspace-commercial' },
  '/operator#workspace-delivery (billing-invoices)': { place: 'workspace-commercial' },
  '/operator#workspace-delivery (billing-sample-invoices)': { place: 'workspace-commercial' },
  '/operator#workspace-delivery (billing-payments)': { place: 'workspace-commercial' },
  '/operator#workspace-delivery (billing-services, billing-plans)': {
    place: 'workspace-commercial',
  },
  '/operator#workspace-delivery': { place: 'workspace-delivery' },
  '/operator#workspace-research': { place: 'workspace-research' },
  '/operator#workspace-sources': { place: 'workspace-sources' },
  '/operator#workspace-evidence': { place: 'workspace-evidence' },
  '/operator/supply': { place: 'supply' },
  '/operator/supply (sources view)': { place: 'supply' },
  '/operator/supply/missions/[missionId]': { place: 'supply-mission' },
  '/operator/supply/missions/[missionId]/candidates/[candidateId]': { place: 'supply-candidate' },
  '/operator/supply/do-not-contact': { place: 'supply-dnc' },
  '/operator#workspace-network': { place: 'workspace-network' },
  '/operator/network-tasks': { place: 'network-tasks' },
  '/operator#workspace-commercial': { place: 'workspace-commercial' },
  '/operator#ops-dashboard': { place: 'ops-dashboard' },
  '/operator/invoice-issuer': { place: 'invoice-issuer' },
  '/operator#workspace-settings': { place: 'workspace-settings' },
  '/operator#ops-center': { place: 'ops-center' },
  '/operator#workspace-controls': { place: 'workspace-controls' },
  '/operator#workspace-audit': { place: 'workspace-audit' },
  '/operator#workspace-ai': { place: 'workspace-ai' },
  '/operator#workspace-operations': { place: 'workspace-operations' },
  '/operator#ops-health': { place: 'ops-health' },
  '/operator#ops-gates': { place: 'ops-gates' },
  '/operator/owner': { place: 'owner' },
  '/operator#workspace-authenticator': { place: 'workspace-authenticator' },
  '/operator/problem-reports': { place: 'problem-reports' },
  '/operator/problem-reports/team': { place: 'problem-reports' },
  '/operator/signin': { excluded: 'signin' },
  '/operator/setup': { excluded: 'signin' },
  '/operator/forgot-password': { excluded: 'signin' },
  '/operator/view-as/[role]': { excluded: 'viewAs' },
  '/contributor': { excluded: 'contributor' },
  'staff API only': { excluded: 'api' },
  'staff API': { excluded: 'api' },
  'public delivery links': { excluded: 'publicDelivery' },
  'header Help': { excluded: 'helpMenu' },
  all: { excluded: 'all' },
  'all addresses': { excluded: 'all' },
  'team menu': { excluded: 'teamMenu' },
  '/operator#workspace-navigation': { excluded: 'drawer' },
  'not in source: new work': { excluded: 'missing' },
};

/** The mission page has one row per tab, each at the same page address with its own fragment. */
function classify(route: string) {
  return route.startsWith('/operator/missions/[missionId]')
    ? { place: 'mission-page' }
    : classification[route];
}

function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length > 0) rows.push([...row, field]);
  return rows;
}

describe('the 142 action inventory rows', () => {
  const csvFile = join(__dirname, '../../docs/revamp/specs/operator-os-option-d/INVENTORY.csv');
  const rows = csvRows(readFileSync(csvFile, 'utf8')).slice(1);
  const universe = new Set<string>(Object.values(before).flat());
  it('has 142 rows', () => expect(rows).toHaveLength(142));
  it('classifies every row by its address, none unclassified', () => {
    expect(existsSync(csvFile)).toBe(true);
    const unclassified = rows
      .filter((row) => !classify(row[2]!))
      .map((row) => row[0] + ' ' + row[2]);
    expect(unclassified).toEqual([]);
  });
  it('names a reason for every row that navigation does not reach', () => {
    for (const row of rows) {
      const entry = classify(row[2]!);
      if (entry && 'excluded' in entry) expect(excluded[entry.excluded], row[0]).toMatch(/\S/);
    }
  });
  it('names every row that navigation does not reach, and Phase 3 rows as missing', () => {
    const missing = rows
      .filter((row) => {
        const entry = classify(row[2]!);
        return entry && 'excluded' in entry && entry.excluded === 'missing';
      })
      .map((row) => row[0]);
    expect(missing).toEqual(['S06-01', 'S07-01']);
  });
  it('every classified place is one the navigation can reach for some role', () => {
    for (const row of rows) {
      const entry = classify(row[2]!);
      if (entry && 'place' in entry)
        expect(universe.has(entry.place), row[0] + ' ' + entry.place).toBe(true);
    }
  });
  it('a reach row is classified for every place any role reaches', () => {
    // The Inbox page has no inventory row of its own (its tabs do); the mission page is classified by prefix.
    const known = new Set([
      'inbox',
      'mission-page',
      ...Object.values(classification).flatMap((entry) => ('place' in entry ? [entry.place] : [])),
    ]);
    for (const key of universe) expect(known.has(key), key).toBe(true);
  });
});

describe('recovery: with the Inbox page absent the lists stay reachable', () => {
  // CORRIDRA_UX_TEAM_DESK_V41 still decides whether the Inbox page body exists. Without it the Inbox and Programmes
  // rows open the Settings tabs that hold the same lists.
  for (const role of ['owner', 'admin'] as const)
    it(`${role}: Inbox and Programmes open their Settings tabs`, () => {
      const options = {
        supply: false,
        problemReports: true,
        ownerPage: true,
        programmeApplications: true,
        invoiceIssuer: false,
        inboxPage: false,
      };
      const hrefs = shellHrefs(role, options, true);
      expect(
        hrefs.some(
          (href) => href.includes('/operator/settings') && href.includes('tab=settings-reports'),
        ),
      ).toBe(true);
      expect(
        hrefs.some(
          (href) =>
            href.includes('/operator/settings') && href.includes('tab=settings-applications'),
        ),
      ).toBe(true);
      expect(hrefs.some((href) => href.startsWith('/operator/inbox'))).toBe(false);
      const found = reach(role, options);
      for (const key of ['inbox:reports', 'inbox:applications']) expect(found, key).toContain(key);
    });
});

describe('All Tools lists every permitted place once, for every role', () => {
  const allTools = api.allToolsFor!;
  for (const role of roles)
    for (const options of combos)
      it(`${caseKey(role, options)}: each place once, with a plain line`, () => {
        const rows = allTools(role, { ...options, urls: true, workspace }).flatMap(
          (section) => section.items,
        );
        const ids = rows.map((row) => row.id);
        expect(new Set(ids).size).toBe(ids.length);
        const hrefs = rows.map((row) => row.href);
        expect(new Set(hrefs).size).toBe(hrefs.length);
        for (const row of rows) expect(row.line.length, row.id).toBeGreaterThan(0);
      });
});

describe('the segment strip is drawn by the shell wherever the page did not draw its own', () => {
  // The workspace header draws the strip only with the team desk context on AND section addresses on; the owner page
  // draws it with the context on. Any other combination, such as the context on with section addresses off, left a
  // grouped place with no strip at all when the shell inferred it from the context alone.
  it('covers every combination of the context, section addresses and a grouped place', () => {
    const grouped: DeskPlaceId[] = [
      'workspace-research',
      'ops-health',
      'workspace-audit',
      'workspace-settings',
    ];
    for (const place of grouped) {
      expect(pageDrawsOwnStrip({ deskContext: false, urls: true, place })).toBe(false);
      expect(pageDrawsOwnStrip({ deskContext: false, urls: false, place })).toBe(false);
      expect(pageDrawsOwnStrip({ deskContext: true, urls: true, place })).toBe(true);
      // The case that was missed: context on, section addresses off. The shell draws the strip.
      expect(pageDrawsOwnStrip({ deskContext: true, urls: false, place })).toBe(false);
    }
    expect(pageDrawsOwnStrip({ deskContext: true, urls: false, place: 'owner' })).toBe(true);
  });
  it('the strip the shell draws is the same strip for every role', () => {
    for (const role of roles)
      for (const urls of [true, false]) {
        const strip = deskSegmentsFor('workspace-research', role, { urls, ownerPage: true });
        expect(strip.segments.length === 0 || strip.label === 'Companies pages').toBe(true);
        // Companies is a tab of the family row above, so its own strip leaves it out (no address linked twice).
        expect(strip.segments.map((segment) => segment.id)).not.toContain('workspace-research');
      }
  });
});
