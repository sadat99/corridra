import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Customer account v18, designer audit of the rendered pages (30 Nov 2026). The computed styles are measured on the real
// pages in tests/e2e/verification/revamp-s2/customer-v18-audit-fixes.spec.ts; these checks keep the stylesheet shape that
// makes them true, so a later edit that drops a raised selector fails here with the reason.
const css = (path: string) => readFileSync(resolve('apps/web', path), 'utf8');
const globals = css('app/globals.css');

describe('section labels beat the customer card heading rule', () => {
  it('the customer rule that would turn a label into an 18 px title still exists, so the raised selectors are needed', () => {
    expect(globals).toContain('.ux-customer :is(section, article, aside):not(.guide-band) h2 {');
    expect(globals).toContain(
      '.ux-customer :is(section, article, aside, details):not(.guide-band) h3 {',
    );
  });

  const labels: [string, string, string][] = [
    [
      'app/account/move/move-v18.css',
      '.move18-h2',
      '.ux-customer :is(section, article, aside):not(.guide-band) .move18-h2',
    ],
    [
      'app/account/delegations/assist/assist-v18.css',
      '.assist18-h2',
      '.ux-customer :is(section, article, aside):not(.guide-band) .assist18-h2',
    ],
    [
      'app/account/my-work-v18.css',
      '.work18-h2',
      '.ux-customer :is(section, article, aside):not(.guide-band) .work18-h2',
    ],
    [
      'app/account/delegations/organise-v18.css',
      '.org18-label',
      '.ux-customer :is(section, article, aside):not(.guide-band) .org18-label',
    ],
    [
      'app/account/businesses/businesses-v18.css',
      '.biz18-intro h2',
      '.ux-customer .biz18-intro:not(.guide-band) h2',
    ],
    [
      'app/account/businesses/businesses-v18.css',
      '.biz18-card h2',
      '.ux-customer .biz18-card:not(.guide-band) h2',
    ],
    [
      'app/account/rooms/[requestId]/room-v18.css',
      '.room18-card h3',
      '.ux-customer .room18-card:not(.guide-band) h3',
    ],
  ];
  for (const [file, plain, raised] of labels)
    it(`${plain} keeps its plain selector and has the raised twin in the same rule`, () => {
      // One rule holds both selectors, so every declaration of the label style applies to both.
      expect(css(file)).toContain(`${plain},\n${raised} {`);
    });
});

describe('the Coming soon capsule, the My Work tab row and the assistance cards', () => {
  it('the not yet available row is a wrapping line and its capsule keeps its own width', () => {
    const biz = css('app/account/businesses/businesses-v18.css');
    expect(biz).toMatch(/\.biz18-soon \.ux-row-link \{\s*display: flex;\s*flex-wrap: wrap;/);
    expect(biz).toMatch(/\.biz18-soon \.ux-row-cell \{\s*flex: 1 1 14rem;/);
    expect(biz).toMatch(
      /\.biz18-soon \.ux-badge,[^{]*\{\s*flex: 0 0 auto;\s*border-radius: 999px;/,
    );
    expect(css('app/account/businesses/page.tsx')).toContain(
      'className="ux-rows guide-area biz18-soon"',
    );
  });

  it('the account group gives up its top padding only when the My Work tab row is its first child', () => {
    expect(css('components/ux/my-work-tabs.css')).toMatch(
      /\.ux-customer \.ux-account-groups:has\(> \.ux-my-work-tabs:first-child\) \{\s*padding-block-start: 0;/,
    );
  });

  it('the assistance cards keep their words at the top of the card and use less padding on a phone', () => {
    const assist = css('app/account/delegations/assist/assist-v18.css');
    expect(assist).toMatch(/\.assist18-step \{[^}]*align-content: start;/);
    expect(assist).toMatch(
      /@media \(max-width: 40rem\) \{\s*\.assist18-means,\s*\.assist18-step \{\s*padding: var\(--space-4\);/,
    );
  });
});
