import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// The Organising style set (owner, 7 Dec 2026, StyleRules) is one stylesheet scoped to `[data-surface='organising']`, a marker
// that only the Organising tab, the Library page and a chosen programme's room draw. This guards the source: nothing leaks to
// :root or to a neighbour, no raw size, no !important, no shadow or glow, and the 24 px and 20 px tokens the other screens read
// stay as they are. The computed styles are proved in tests/ux/organising-style.spec.ts.
const web = (file: string) => readFileSync(resolve('apps/web', file), 'utf8');
const sheet = web('app/account/delegation-hub/organising-style.css');
const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const css = withoutComments(sheet);

/** Every selector of every rule, with the media blocks opened. */
function selectors(source: string): string[] {
  const found: string[] = [];
  const walk = (text: string) => {
    let rest = text;
    while (rest.trim()) {
      const open = rest.indexOf('{');
      if (open < 0) break;
      const head = rest.slice(0, open).trim();
      let depth = 1;
      let index = open + 1;
      while (depth > 0 && index < rest.length) {
        if (rest[index] === '{') depth += 1;
        if (rest[index] === '}') depth -= 1;
        index += 1;
      }
      const body = rest.slice(open + 1, index - 1);
      if (head.startsWith('@')) walk(body);
      else
        for (const part of head.split(/,(?![^(]*\))/)) found.push(part.trim().replace(/\s+/g, ' '));
      rest = rest.slice(index);
    }
  };
  walk(source);
  return found;
}

describe('the Organising style set stays inside its marker', () => {
  const all = selectors(css);
  const frame = ".ux-account-v18:has([data-surface='organising'])";

  it('has rules, and every selector starts at the marker (or at the account frame that holds one)', () => {
    expect(all.length).toBeGreaterThan(20);
    for (const selector of all)
      expect(
        selector.startsWith("[data-surface='organising']") || selector.startsWith(frame),
        selector,
      ).toBe(true);
  });

  it('sets nothing on :root, html or body', () => {
    expect(css).not.toMatch(/:root|(^|[\s,}])html\b|(^|[\s,}])body\b/);
  });

  it('uses no raw px, no !important, no glow, no text-transform and no colour literals', () => {
    // A hairline (1 px or 2 px) is the only px; sizes are rem or tokens.
    const px = [...css.matchAll(/(\d*\.?\d+)px\b/g)].map((match) => match[1]);
    expect(px.filter((value) => value !== '1' && value !== '2')).toEqual([]);
    expect(css).not.toContain('!important');
    expect(css).not.toMatch(/text-transform/);
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    for (const match of css.matchAll(/box-shadow:\s*([^;]+);/g)) {
      const value = match[1]!.trim();
      // Flat, or the 2 px current-tab underline (an inset line, not a glow).
      expect(value, value).toMatch(/^(none|inset 0 -2px 0 (transparent|var\(--brand\)))$/);
    }
  });

  it('draws the sizes the rules name: 16 px cards, 8 px buttons and fields, 44 px targets, 48 px fields, 36 px chips', () => {
    expect(css).toContain('border-radius: var(--radius-lg)');
    expect(css).toContain('border-radius: var(--radius-sm)');
    expect(css).toContain('--organising-target-h: 2.75rem');
    expect(css).toContain('--organising-field-h: 3rem');
    expect(css).toContain('--organising-chip-h: 2.25rem');
    expect(css).toContain('--organising-pill-h: 1.75rem');
    expect(css).toContain('--organising-tag-h: 1.375rem');
  });

  it('leaves the 24 px and 20 px tokens as they were', () => {
    const globals = web('app/globals.css');
    expect(globals).toMatch(/--radius-card-v18:\s*1\.5rem;/);
    expect(globals).toMatch(/--radius-row-v18:\s*1\.25rem;/);
    expect(css).not.toMatch(/--radius-(card|row)-v18\s*:/);
  });
});

describe('the marker is drawn by exactly three places', () => {
  it('the hub, only on the Organising tab with the Organising list on', () => {
    const page = web('app/account/delegation-hub/page.tsx');
    expect(page).toContain(
      "data-surface={organisingV2 && tab === 'organising' ? 'organising' : undefined}",
    );
    expect(page).toContain("import './organising-style.css'");
  });

  it('the Library page', () => {
    const page = web('app/account/delegation-hub/library/page.tsx');
    expect(page).toContain('<div className="deleg18" data-surface="organising">');
  });

  it('the programme room, only with the room switch on', () => {
    const room = web('app/account/delegations/programme-room.tsx');
    expect(room).toContain("data-surface={roomV2 ? 'organising' : undefined}");
  });

  it('no other source draws it', async () => {
    const { execFileSync } = await import('node:child_process');
    const files = execFileSync('git', ['grep', '-l', 'data-surface', '--', 'apps/web'], {
      encoding: 'utf8',
    })
      .split('\n')
      .filter(Boolean)
      .sort();
    expect(files).toEqual(
      [
        'apps/web/app/account/delegation-hub/library/page.tsx',
        'apps/web/app/account/delegation-hub/organising-style.css',
        'apps/web/app/account/delegation-hub/page.tsx',
        'apps/web/app/account/delegations/programme-room.tsx',
      ].sort(),
    );
  });
});
