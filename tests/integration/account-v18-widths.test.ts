import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Customer account v18 at 320, 390, 768 and 1440 px (30 Nov 2026). The widths are measured in a browser by
// tests/ux/v18-widths.spec.ts (fixture, real stylesheets) and on the real pages by
// tests/e2e/verification/revamp-s2/customer-v18-widths.spec.ts; these checks keep the stylesheet and attribute shape that makes
// those measurements true, so a later edit that brings a fault back fails here with the reason. Presentation only: no words,
// no reads, no switches. With CORRIDRA_UX_ACCOUNT_V18 at exactly "false" none of these rules or attributes is reached.
const source = (path: string) => readFileSync(resolve('apps/web', path), 'utf8');

/** The declarations of the first rule whose selector list is exactly `selector` (at any nesting depth). */
function rule(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  expect(start, `a rule for ${selector}`).toBeGreaterThanOrEqual(0);
  const open = css.indexOf('{', start);
  return css.slice(open + 1, css.indexOf('}', open));
}

const move = source('app/account/move/move-v18.css');
const work = source('app/account/my-work-v18.css');
const biz = source('app/account/businesses/businesses-v18.css');
const room = source('app/account/rooms/[requestId]/room-v18.css');
const billing = source('app/account/billing/billing-v18.css');
const join = source('app/account/delegations/join-v18.css');
const organise = source('app/account/delegations/organise-v18.css');
const companies = source('app/account/companies/company-list-v18.css');
const hub = source('app/account/delegation-hub/delegation-hub.css');
const acting = source('components/ux/acting-for.css');
const bar = source('components/ux/customer-bar.css');

describe('pill buttons wrap and centre their label instead of running past the card at a large text size', () => {
  for (const [name, css, selector] of [
    ['Home action', move, '.move18-btn'],
    ['New Request (My Work, no request yet)', work, '.work18-empty-card .button'],
    ['My Businesses action', biz, '.biz18-btn'],
    ['Withdraw Request', room, '.room18-danger-outline'],
  ] as const)
    it(`${name} (${selector}) keeps its 44 px height and no longer holds white-space: nowrap`, () => {
      const body = rule(css, selector);
      expect(body).toContain('min-height: 44px');
      expect(body).toContain('white-space: normal');
      expect(body).not.toContain('nowrap');
    });

  it('the Room next step band action wraps too and centres its text', () => {
    const body = rule(room, '.room18-band-action :is(.button, .button-secondary)');
    expect(body).toContain('white-space: normal');
    expect(body).toContain('text-align: center');
    expect(body).toContain('min-height: 44px');
    expect(body).not.toContain('nowrap');
  });
});

describe('the status capsule wraps and stays inside its row', () => {
  it('has no nowrap, may shrink, and breaks a long word', () => {
    const body = rule(move, '.move18-pill');
    expect(body).not.toContain('nowrap');
    expect(body).toContain('min-width: 0');
    expect(body).toContain('max-width: 100%');
    expect(body).toContain('overflow-wrap: anywhere');
    expect(body).toContain('min-height: 28px');
  });

  it('the dot keeps its size when the words wrap', () => {
    expect(rule(move, '.move18-pill i')).toContain('flex: none');
  });

  it('the dates wrap too (Home and My Work)', () => {
    expect(rule(move, '.move18-row-date')).not.toContain('nowrap');
    expect(rule(work, '.work18-date')).not.toContain('nowrap');
  });
});

describe('rows give the status and the date a line they can wrap apart on', () => {
  it('My Work rows are a wrapping flex line below 48rem and the four column grid from there', () => {
    const base = rule(work, '.work18-row');
    expect(base).toContain('display: flex');
    expect(base).toContain('flex-wrap: wrap');
    expect(rule(work, '.work18-words')).toContain('flex: 1 1 100%');
    expect(rule(work, '.work18-bar')).toContain('flex: 1 1 100%');
    expect(rule(work, '.work18-when')).toContain('flex: 1 1 100%');
    expect(work).toMatch(
      /@container work18 \(min-width: 48rem\) \{\s*\.work18-row \{\s*display: grid;\s*grid-template-columns: minmax\(0, 1fr\) 9\.5rem 10rem 6rem 1\.5rem;/,
    );
  });

  it('Home rows do the same below 40rem, so the title is not squeezed to a few letters at 320', () => {
    expect(move).toMatch(
      /@media \(max-width: 40rem\) \{\s*(?:\/\*[\s\S]*?\*\/\s*)?\.move18-row \{\s*display: flex;\s*flex-wrap: wrap;/,
    );
    expect(move).toMatch(/\.move18-row-words,\s*\.move18-row-bar \{\s*flex: 1 1 100%;/);
  });

  it('a Home row is one link, as a My Work row is: the title stretches over the row', () => {
    expect(rule(move, '.move18-row')).toContain('position: relative');
    const stretch = rule(move, '.move18-row-title::after');
    expect(stretch).toContain('position: absolute');
    expect(stretch).toContain('inset: 0');
    expect(rule(move, '.move18-row:has(.move18-row-title:focus-visible)')).toContain(
      'outline: 3px solid var(--focus)',
    );
  });

  it('a business row keeps its logo and words on one line and lets Default and Manage wrap apart at a large text size', () => {
    expect(rule(biz, '.biz18-row')).toContain('flex-wrap: wrap');
    expect(rule(biz, '.biz18-words')).toContain('min-width: 0');
    expect(rule(biz, '.biz18-name')).toContain('overflow-wrap: anywhere');
    expect(rule(biz, '.biz18-manage')).toContain('margin-inline-start: auto');
    expect(rule(biz, '.biz18-logo')).toContain('flex: none');
  });
});

describe("Home's filter wraps like the other filters, below and above 30rem", () => {
  it('the track does not scroll sideways and its segments share the row below 30rem', () => {
    expect(rule(move, ".move-view[data-account='v18'] .move-seg")).toContain('flex-wrap: wrap');
    expect(rule(move, ".move-view[data-account='v18'] .move-seg")).toContain('overflow-x: visible');
    expect(move).toMatch(
      /@media \(max-width: 29\.99rem\) \{\s*\.move-view\[data-account='v18'\] \.move-seg \{\s*display: flex;\s*border-radius: var\(--radius-lg\);/,
    );
    expect(move).toMatch(/\.move-seg a \{\s*flex: 1 1 auto;\s*justify-content: center;/);
  });

  it('the other filters keep the shared 30rem rule (My Work, Meetings, Delegations and Companies draw it)', () => {
    expect(work).toMatch(
      /@media \(max-width: 29\.99rem\) \{\s*\.work18-pills \.ux-segments-row \{\s*border-radius: var\(--radius-lg\);\s*\}\s*\.work18-pills \.ux-segment \{\s*flex: 1 1 auto;/,
    );
  });

  it('the English-only filters are marked as English in My Work and Meetings', () => {
    expect(source('app/account/work-list-v18.tsx')).toContain(
      '<div className="work18-pills work18-types" lang="en">\n                <WorkFilterBar',
    );
    expect(source('app/account/meetings/meetings-list-v18.tsx')).toContain(
      '<div className="work18-pills" lang="en">',
    );
    expect(source('components/ux/my-work-tabs.tsx')).toContain(
      '<div className="ux-my-work-tabs" lang="en">',
    );
  });
});

describe('tabs are 44 px wide as well as high', () => {
  it('the Room tab and the Plan and Invoices tab (a short word such as Plan was 42 px wide)', () => {
    expect(rule(room, '.room18-tab')).toContain('min-width: 44px');
    expect(rule(room, '.room18-tab')).toContain('min-height: 44px');
    expect(rule(billing, '.billing18-tabs .ux-subtabs-tab')).toContain('min-width: 44px');
  });
});

describe('the Companies list', () => {
  it('a row is one link at least 44 px high that wraps its words and its capsule, and a long name breaks inside it', () => {
    const link = rule(companies, '.co18-link');
    expect(link).toContain('min-height: 44px');
    expect(link).toContain('flex-wrap: wrap');
    expect(rule(companies, '.co18-name')).toContain('overflow-wrap: anywhere');
    expect(rule(companies, '.co18-from')).toContain('overflow-wrap: anywhere');
    expect(rule(companies, '.co18-words')).toContain('min-width: 0');
  });

  it('the label key disclosure is a 44 px target that keeps its marker', () => {
    const body = rule(companies, '.co18-key > summary');
    expect(body).toContain('min-height: 44px');
    // A flex or grid summary would lose the disclosure marker.
    expect(body).not.toMatch(/display:\s*(flex|grid)\b/);
  });
});

describe('Participate and the Organise checklist hold a long word and a large text size', () => {
  it('a fact with no space in it breaks inside the card, and the term column can shrink', () => {
    expect(rule(join, '.join18-facts dd')).toContain('overflow-wrap: anywhere');
    expect(rule(join, '.join18-facts dt')).toContain('min-width: min(10rem, 100%)');
  });

  it('the Edit button of a check drops under the words below 40rem', () => {
    expect(organise).toMatch(
      /@media \(max-width: 40rem\) \{\s*\.org18-checks li \{\s*grid-template-columns: auto minmax\(0, 1fr\);\s*\}\s*\.org18-checks li > button \{\s*grid-column: 2;/,
    );
  });
});

describe('the frame at a large text size', () => {
  it('Acting for may shrink and never be wider than the row', () => {
    const body = rule(acting, '.acting-for');
    expect(body).toContain('flex: 0 1 auto');
    expect(body).toContain('max-width: 100%');
    expect(acting).toContain('max-width: min(9.5rem, 100%);');
  });

  it('on a phone the tools may be narrower than their widest control, so they wrap instead of running past the screen', () => {
    expect(bar).toMatch(
      /@media \(max-width: 700px\) \{[^@]*\.ux-bar-tools:has\(\.acting-for\) \{\s*min-width: 0;/,
    );
  });

  it('with the switch at "false" the header is as it was: the phone tools rule has no min-width, and every width rule needs Acting for', () => {
    const phone = bar.slice(bar.indexOf('@media (max-width: 700px) {'));
    const plain = phone.slice(phone.indexOf('  .ux-bar-tools {'));
    expect(plain.slice(0, plain.indexOf('}'))).not.toContain('min-width');
    // The one added tools rule is scoped to the element only the switch draws; the acting-for sheet styles nothing else.
    const rules = [...bar.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^}]*)\}/g)]
      .filter((m) => m[1]!.includes('.ux-bar-tools') && m[2]!.includes('min-width: 0'))
      .map((m) => m[1]!.trim());
    // The other rule that gives the tools min-width: 0 is the pocket-title header's, which the earlier header already had.
    expect(rules.filter((rule) => !rule.includes('.ux-pocket-title'))).toEqual([
      '.ux-bar-tools:has(.acting-for)',
    ]);
    const bareActing = acting.replace(/\/\*[\s\S]*?\*\//g, '');
    const selectors = [...bareActing.matchAll(/^([^{}@\s][^{}]*)\{/gm)].map((m) => m[1]!.trim());
    for (const selector of selectors) expect(selector).toMatch(/\.acting-for/);
  });
});

describe('the Delegations hub cards hold a long name and a large text size', () => {
  it('the words take the room the button leaves and may shrink, the name breaks anywhere, and the button wraps under it', () => {
    expect(rule(hub, '.deleg18-card')).toContain('flex-wrap: wrap');
    expect(rule(hub, '.deleg18-words')).toContain('min-width: 0');
    expect(rule(hub, '.deleg18-name')).toContain('overflow-wrap: anywhere');
    expect(rule(hub, '.deleg18-btn')).toContain('white-space: normal');
  });

  it('below 30rem the Continue and Review Applications buttons take the card width', () => {
    expect(hub).toMatch(
      /@media \(max-width: 29\.99rem\) \{\s*\.deleg18-card \.deleg18-btn \{\s*width: 100%;/,
    );
  });
});
