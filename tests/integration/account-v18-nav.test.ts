import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { customerTabs } from '../../apps/web/lib/ux/customer-navigation';
import { catalogs, en, translate, type MessageKey } from '../../apps/web/lib/i18n/messages';
import { localeCodes } from '../../apps/web/lib/i18n/locales';

// Customer account v18 (canvas Home_V18_Account): five destinations, Meetings and Results inside My Work.
describe('customer account v18 navigation', () => {
  it('lists Home, My Work, Companies, Delegations and More in that order', () => {
    const tabs = customerTabs({ companies: true, move: false });
    expect(tabs.map((t) => t.label)).toEqual([
      'Home',
      'My Work',
      'Companies',
      'Delegations',
      'More',
    ]);
    expect(tabs.map((t) => t.href)).toEqual([
      '/account',
      '/account?view=work',
      '/account/companies',
      '/account/delegation-hub',
      '/account?view=more',
    ]);
  });
  it('leaves Companies out where its module is off and never lists more than five', () => {
    const tabs = customerTabs({ companies: false, move: false });
    expect(tabs.map((t) => t.key)).not.toContain('companies');
    expect(tabs.length).toBeLessThanOrEqual(5);
  });
});

describe('New Request in one window', () => {
  it('opens the only active workspace at once, the list when there are several, the plan page when none', async () => {
    const { newRequestFor } = await import('../../apps/web/lib/ux/customer-navigation');
    expect(newRequestFor([{ id: 'abc' }])).toBe('/account/request/abc');
    expect(newRequestFor([{ id: 'a' }, { id: 'b' }])).toBe(
      '/account?view=work#customer-workspaces',
    );
    expect(newRequestFor([])).toBe('/plan');
  });
});

describe('the request page views', () => {
  const view = readFileSync(
    resolve('apps/web/app/account/rooms/[requestId]/room-view.tsx'),
    'utf8',
  );
  const block = view.match(/const lensKey: Record<Lens, MessageKey> = \{([^}]*)\}/)?.[1] ?? '';
  const keys = Object.fromEntries(
    [...block.matchAll(/(\w+): '([\w.]+)'/g)].map((m) => [m[1], m[2] as MessageKey]),
  );
  it('give every view its own stable key', () => {
    // The earlier Room has four views; the four views of customer account v18 are words of their own (v18RoomWords).
    expect(Object.keys(keys).sort()).toEqual(['compare', 'evidence', 'overview', 'trip'].sort());
    expect(new Set(Object.values(keys)).size).toBe(Object.keys(keys).length);
  });
  it('carry English words in every catalogue until a native reviewer signs them off', () => {
    const words = {
      'room.lens.files': 'Files',
      'room.lens.messages': 'Messages',
      'room.lens.details': 'Details and changes',
    } as const;
    for (const [key, word] of Object.entries(words) as [MessageKey, string][]) {
      expect(en[key]).toBe(word);
      for (const code of localeCodes) {
        expect(catalogs[code][key]?.trim(), `${code}.${key}`).toBeTruthy();
        expect(translate(code, key), `${code}.${key}`).toBe(word);
      }
    }
  });
  it('claim no skipped stage and show no dash for a missing answer', () => {
    expect(view).not.toMatch(/skipped|not needed/i);
    expect(view).not.toContain("'\u2014'");
    expect(view).not.toMatch(/[\u2013\u2014]/);
    // A missing answer reads Not provided, in the v18 Details view.
    const details = readFileSync(
      resolve('apps/web/app/account/rooms/[requestId]/room-v18.tsx'),
      'utf8',
    );
    expect(details).toContain('goal || words.notProvided');
    expect(readFileSync(resolve('apps/web/lib/ux/account-v18-words.ts'), 'utf8')).toContain(
      "notProvided: 'Not provided'",
    );
    expect(details).not.toMatch(/[\u2013\u2014]/);
  });
});

describe('the v18 sidebar Business group', () => {
  it('lists My Businesses and Plan and Invoices under their own gates, and nothing when both are off', async () => {
    const { customerBusinessLinks } = await import('../../apps/web/lib/ux/customer-navigation');
    expect(
      customerBusinessLinks({ businesses: true, billing: true }).map((l) => [l.label, l.href]),
    ).toEqual([
      ['My Businesses', '/account/businesses'],
      ['Plan and Invoices', '/account/billing'],
    ]);
    expect(customerBusinessLinks({ businesses: false, billing: true }).map((l) => l.key)).toEqual([
      'billing',
    ]);
    expect(customerBusinessLinks({ businesses: false, billing: false })).toEqual([]);
  });
  it('marks the Business row on its own pages and Delegations on Organise, Participate and a programme', async () => {
    const { customerV18Here } = await import('../../apps/web/lib/ux/customer-navigation');
    expect(customerV18Here('/account/businesses')).toBe('businesses');
    expect(customerV18Here('/account/billing')).toBe('billing');
    expect(customerV18Here('/account/billing/0b5c1d3e-1111-4222-8333-944455556666')).toBe(
      'billing',
    );
    expect(customerV18Here('/account/delegations')).toBe('delegations');
    expect(customerV18Here('/account/delegations/organise')).toBe('delegations');
    expect(customerV18Here('/account/delegations/assist')).toBe('delegations');
    expect(customerV18Here('/account/companies')).toBeNull();
    expect(customerV18Here('/account')).toBeNull();
  });
  it('the shell draws the Business group only with v18 on, and no Your Journeys or Groups then', () => {
    const shell = readFileSync(resolve('apps/web/components/customer-shell.tsx'), 'utf8');
    expect(shell).toMatch(/const business: CustomerSideItem\[\] \| undefined = v18\s*\?/);
    const rail = readFileSync(resolve('apps/web/components/ux/customer-rail.tsx'), 'utf8');
    const v18Nav = rail.slice(rail.indexOf('function V18SideNav'));
    expect(v18Nav.slice(0, v18Nav.indexOf('\n}\n'))).not.toMatch(/Your Journeys|label="Groups"/);
  });
});

describe('Acting for choice', () => {
  it('takes the address first, then the cookie, and only a business of the person', async () => {
    const { resolveActingFor } = await import('../../apps/web/lib/ux/acting-for-choice');
    const ids = ['a', 'b'];
    expect(resolveActingFor({ param: 'b', cookie: 'a', ids })).toBe('b');
    expect(resolveActingFor({ param: 'all', cookie: 'a', ids })).toBeNull();
    expect(resolveActingFor({ cookie: 'a', ids })).toBe('a');
    // A value that is not one of theirs is no choice: nothing is hidden by a stale or planted id.
    expect(resolveActingFor({ param: 'zzz', cookie: 'yyy', ids })).toBeNull();
    expect(resolveActingFor({ param: ['a', 'b'], ids })).toBeNull();
    expect(resolveActingFor({ ids: [] })).toBeNull();
  });
  it('filters a list to one business, or keeps every item with none chosen', async () => {
    const { forBusiness } = await import('../../apps/web/lib/ux/acting-for-choice');
    const items = [
      { id: 1, workspaceId: 'a' },
      { id: 2, workspaceId: 'b' },
    ];
    expect(forBusiness(items, 'a').map((i) => i.id)).toEqual([1]);
    expect(forBusiness(items, null).map((i) => i.id)).toEqual([1, 2]);
  });
  it('a pick drops the ?business= word (it would win over the choice) and keeps every other word', async () => {
    const { pickDestination } = await import('../../apps/web/lib/ux/acting-for-choice');
    const leave = '/account?view=work#customer-workspaces';
    const here = { pathname: '/account', id: 'b', leave };
    expect(pickDestination({ ...here, search: '?business=a&view=work', hash: '#top' })).toBe(
      '/account?view=work#top',
    );
    expect(pickDestination({ ...here, search: '?business=a' })).toBe('/account');
    // Nothing to drop: the page stays and is read again with the new cookie.
    expect(pickDestination({ ...here, search: '?view=work' })).toBeNull();
    expect(pickDestination({ ...here, search: '' })).toBeNull();
    // Mutant: a pick that keeps the word would leave the old business showing, so it must not return the same address.
    expect(pickDestination({ ...here, search: '?business=a' })).not.toContain('business=');
  });
  it('writes one display cookie for the account pages and clears it', async () => {
    const { actingForCookieString } = await import('../../apps/web/lib/ux/acting-for-choice');
    expect(actingForCookieString('a b', true)).toBe(
      'corridra_business=a%20b; Max-Age=31536000; Path=/account; SameSite=Lax; Secure',
    );
    expect(actingForCookieString(null, false)).toBe(
      'corridra_business=; Max-Age=0; Path=/account; SameSite=Lax',
    );
  });
  it('sits in the header before Search, fills Start a Request with the action colour, never navy', () => {
    const header = readFileSync(resolve('apps/web/components/ux/customer-header.tsx'), 'utf8');
    expect(header.indexOf('<ActingForMenu />')).toBeGreaterThan(-1);
    expect(header.indexOf('<ActingForMenu />')).toBeLessThan(header.indexOf('<CustomerSearch />'));
    const css = readFileSync(resolve('apps/web/components/ux/acting-for.css'), 'utf8');
    const go = css.slice(css.indexOf('.acting-for-go {'));
    expect(go.slice(0, go.indexOf('}'))).toContain('background: var(--action);');
    expect(css).not.toContain('var(--ink);\n  color: var(--paper)');
  });
});
