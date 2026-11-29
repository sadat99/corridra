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
    expect(Object.keys(keys).sort()).toEqual(
      ['compare', 'details', 'evidence', 'files', 'messages', 'overview', 'trip'].sort(),
    );
    expect(new Set(Object.values(keys)).size).toBe(Object.keys(keys).length);
    expect(keys.files).toBe('room.lens.files');
    expect(keys.messages).toBe('room.lens.messages');
    expect(keys.details).toBe('room.lens.details');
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
    expect(view).toContain("original?.objective?.trim() || 'Not provided'");
  });
});
