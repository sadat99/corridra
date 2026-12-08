import { createRequire } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

// The teaching layer (Lane 1 of the UX update): the Road, the holder badge, the Move card, the quote
// card, the ghost state and the mode label. Pure presentation over data the app already holds. No
// production route imports these yet; every rule here is checked without a browser or a database.
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (
  type: unknown,
  props?: unknown,
  ...children: unknown[]
) => unknown;
const renderToStaticMarkup = web('react-dom/server').renderToStaticMarkup as (
  element: unknown,
) => string;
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

// The modules are TSX files; the package type check has no JSX setting, so they are loaded by path.
const dir = '../../apps/web/components/mr';
const load = async (name: string) => await import(/* @vite-ignore */ `${dir}/${name}`);
const render = (type: unknown, props: Record<string, unknown>) =>
  renderToStaticMarkup(createElement(type, props));

const { missionStatus } = (await import('../../packages/domain/src/missions')) as {
  missionStatus: { options: readonly string[] };
};

describe('the Road mapping', () => {
  it('maps every mission status the domain defines, so a new status cannot slip through unmapped', async () => {
    const { statusToRoadStep } = await load('road-status');
    for (const status of missionStatus.options) {
      const marker = statusToRoadStep(status);
      expect(
        marker.kind === 'marker' || ['on_hold', 'cancelled'].includes(marker.reason),
        status,
      ).toBe(true);
    }
  });

  it('puts each status on the step the plan names', async () => {
    const { statusToRoadStep } = await load('road-status');
    const step = (s: string) => {
      const marker = statusToRoadStep(s);
      return marker.kind === 'marker' ? marker.step : marker.reason;
    };
    expect(['DRAFT', 'QUALIFICATION'].map(step)).toEqual(['define', 'define']);
    expect(['ACTIVE', 'TARGETING', 'OUTREACH'].map(step)).toEqual(['find', 'find', 'find']);
    expect(step('MEETINGS')).toBe('visit');
    expect(['FOLLOW_UP', 'COMMERCIAL_PIPELINE', 'CLOSED'].map(step)).toEqual([
      'follow',
      'follow',
      'follow',
    ]);
    expect(step('ON_HOLD')).toBe('on_hold');
    expect(step('CANCELLED')).toBe('cancelled');
  });

  it('never invents a step for a status it does not know', async () => {
    const { statusToRoadStep } = await load('road-status');
    for (const status of ['', 'ARCHIVED', 'constructor', '__proto__', 'meetings'])
      expect(statusToRoadStep(status), status).toMatchObject({ kind: 'aside', reason: 'unknown' });
  });

  it('never steps back along the legal transition graph', async () => {
    const { statusToRoadStep, roadMarkerIndex } = await load('road-status');
    // The legal forward moves in packages/missions/src/index.ts (applyMissionCommand).
    const edges: [string, string][] = [
      ['DRAFT', 'QUALIFICATION'],
      ['QUALIFICATION', 'ACTIVE'],
      ['ACTIVE', 'TARGETING'],
      ['TARGETING', 'OUTREACH'],
      ['OUTREACH', 'MEETINGS'],
      ['MEETINGS', 'FOLLOW_UP'],
      ['FOLLOW_UP', 'COMMERCIAL_PIPELINE'],
      ['ACTIVE', 'COMMERCIAL_PIPELINE'],
      ['TARGETING', 'COMMERCIAL_PIPELINE'],
      ['COMMERCIAL_PIPELINE', 'CLOSED'],
    ];
    for (const [from, to] of edges)
      expect(roadMarkerIndex(statusToRoadStep(to)), `${from} to ${to}`).toBeGreaterThanOrEqual(
        roadMarkerIndex(statusToRoadStep(from)),
      );
  });

  it('lights Compare and Decide only from records, never from the status', async () => {
    const { statusToRoadStep, roadStates } = await load('road-status');
    const none = { compare: false, decide: false };
    for (const status of missionStatus.options) {
      const s = roadStates(statusToRoadStep(status), none);
      expect(s.compare, status).toBe('notTracked');
      expect(s.decide, status).toBe('notTracked');
    }
    const lit = roadStates(statusToRoadStep('MEETINGS'), { compare: true, decide: false });
    expect(lit).toMatchObject({
      define: 'done',
      find: 'done',
      compare: 'done',
      visit: 'now',
      decide: 'notTracked',
      follow: 'later',
    });
  });

  it('marks nothing as now or done when the request is paused, cancelled or unknown', async () => {
    const { statusToRoadStep, roadStates } = await load('road-status');
    for (const status of ['ON_HOLD', 'CANCELLED', 'ARCHIVED']) {
      const s = roadStates(statusToRoadStep(status), { compare: false, decide: false });
      expect(Object.values(s).includes('now'), status).toBe(false);
      expect(s.define, status).toBe('later');
    }
  });
});

describe('the Road', () => {
  it('is an ordered list with the current step announced and a word under every step', async () => {
    const { Road } = await load('road');
    const html = render(Road, { status: 'MEETINGS', records: { compare: true, decide: false } });
    expect(html).toContain('<ol');
    expect(html.match(/<li/g)).toHaveLength(6);
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    for (const word of ['Define', 'Find', 'Compare', 'Visit', 'Decide', 'Follow through'])
      expect(html).toContain(`<b>${word}</b>`);
    for (const state of ['Done', 'Now', 'Later', 'Not tracked yet'])
      expect(html).toContain(`>${state}<`);
    expect(html).toContain('Meetings are being arranged or held.');
  });

  it('says plainly when a request is on hold and shows no current step', async () => {
    const { Road } = await load('road');
    const html = render(Road, { status: 'ON_HOLD' });
    expect(html).toContain('On hold. The Corridra team has paused this request.');
    expect(html).not.toContain('aria-current');
  });

  it('shows an unknown status as a plain line and no marker', async () => {
    const { Road } = await load('road');
    const html = render(Road, { status: 'IN_REVIEW' });
    expect(html).toContain('Status: in review');
    expect(html).not.toContain('aria-current');
  });

  it('uses translated words when they are passed in, and keeps long words whole', async () => {
    const { Road } = await load('road');
    const { mrLabels } = await load('labels');
    const longer = (s: string) => s + ' ' + s.slice(0, Math.ceil(s.length * 0.4));
    const steps = Object.fromEntries(
      Object.entries(mrLabels.road.steps).map(([k, v]) => [k, longer(v as string)]),
    );
    const html = render(Road, { status: 'ACTIVE', labels: { ...mrLabels.road, steps } });
    for (const v of Object.values(steps)) expect(html).toContain(v as string);
  });
});

describe('the holder badge', () => {
  it('always shows the word and a fixed shape for each of the three holders', async () => {
    const { HolderBadge } = await load('holder-badge');
    for (const [holder, word] of [
      ['you', 'With you'],
      ['team', 'Corridra team'],
      ['third', 'Supplier or Buyer'],
    ] as const) {
      const html = render(HolderBadge, { holder });
      expect(html).toContain(`data-holder="${holder}"`);
      expect(html).toContain(word);
      expect(html).toContain('aria-hidden="true"');
    }
  });
});

describe('the Move card', () => {
  it('reads as one verb, one object and one holder, and shows a date only when a real one is passed', async () => {
    const { MoveCard } = await load('move-card');
    const base = { verb: 'Add', object: 'your import licence number', holder: 'you' };
    const without = render(MoveCard, base);
    expect(without).toContain('Add your import licence number');
    expect(without).not.toContain('Due');
    expect(without).not.toContain('<time');
    const withDate = render(MoveCard, { ...base, due: '5 November 2026' });
    expect(withDate).toContain('Due <time>5 November 2026</time>');
  });

  it('draws an action only when the holder can take it', async () => {
    const { MoveCard } = await load('move-card');
    const base = { verb: 'Answer', object: 'the evidence request', holder: 'team' };
    expect(render(MoveCard, base)).not.toMatch(/<a[ >]/);
    const withAction = render(MoveCard, {
      ...base,
      holder: 'you',
      href: '/account',
      action: 'Answer',
    });
    expect(withAction).toContain('href="/account"');
  });

  it('offers only the fixed list of verbs', async () => {
    const { moveVerbs } = await load('move-card');
    expect([...moveVerbs]).toEqual(['Read', 'Answer', 'Add', 'Confirm', 'Choose', 'Send']);
  });
});

describe('the quote card', () => {
  const terms = [
    { label: 'Lead time', value: '45 days' },
    { label: 'Installation', value: undefined },
    { label: 'Spares', value: '' },
  ];

  it('shows a filled seal and the words only when the engine says comparable', async () => {
    const { QuoteCard } = await load('quote-card');
    const ok = render(QuoteCard, {
      supplier: 'Lantern',
      revision: 2,
      currency: 'USD',
      comparable: true,
      terms,
    });
    expect(ok).toContain('Comparable on supplied terms');
    expect(ok).toContain('✓');
    const no = render(QuoteCard, {
      supplier: 'Verde',
      revision: 1,
      currency: 'CNY',
      comparable: false,
      reason: 'Missing: Installation',
      terms,
    });
    expect(no).toContain('Not comparable yet');
    expect(no).toContain('Missing: Installation');
    expect(no).not.toContain('✓');
  });

  it('shows a missing term as Not stated, never as zero, and keeps the original currency and trust label', async () => {
    const { QuoteCard } = await load('quote-card');
    const html = render(QuoteCard, {
      supplier: 'Verde',
      revision: 1,
      currency: 'CNY',
      unitPrice: 'CNY 128,000.00',
      comparable: false,
      terms,
    });
    expect(html.match(/Not stated/g)!.length).toBeGreaterThanOrEqual(3);
    expect(html).toContain('CNY 128,000.00');
    expect(html).toContain('Self-declared');
    expect(html).not.toMatch(/>0(\.00)?</);
  });

  it('draws a not stated term as the hatched fill with its word and one sentence, never zero (visual grammar PR 2)', async () => {
    const { QuoteCard } = await load('quote-card');
    const html = render(QuoteCard, {
      supplier: 'Verde',
      revision: 1,
      currency: 'CNY',
      comparable: false,
      terms: [{ label: 'Installation', value: null }],
    });
    expect(html).toContain('class="mr-quote-fill" data-fill="hatched"');
    expect(html).toContain('<span class="mr-explain-word">Not stated</span>');
    expect(html).toContain('The supplier left this term blank. It is not zero.');
    expect(html).toContain('role="tooltip"');
    expect(html).not.toContain('data-fill="striped"');
  });

  it('draws an excluded term as the striped fill with the word Excluded and its sentence (visual grammar PR 2)', async () => {
    const { QuoteCard } = await load('quote-card');
    const html = render(QuoteCard, {
      supplier: 'Verde',
      revision: 1,
      currency: 'CNY',
      unitPrice: 'CNY 10.00',
      total: 'CNY 100.00',
      comparable: false,
      terms: [
        { label: 'Shipping scope', value: null, state: 'excluded' },
        { label: 'Lead time', value: '45 days' },
      ],
    });
    expect(html).toContain('class="mr-quote-fill" data-fill="striped"');
    expect(html).toContain('<span class="mr-explain-word">Excluded</span>');
    expect(html).toContain('Shipping is not included in the price.');
    expect(html).not.toContain('Not stated');
    expect(html).not.toContain('EXCLUDED');
    expect(html).toContain('45 days');
  });

  it('marks a supplier name in another language so it is read in that language', async () => {
    const { QuoteCard } = await load('quote-card');
    const html = render(QuoteCard, {
      supplier: '绿野机械有限公司',
      supplierLang: 'zh',
      revision: 1,
      currency: 'CNY',
      comparable: false,
      terms,
    });
    expect(html).toContain('<h3 lang="zh">绿野机械有限公司</h3>');
  });
});

describe('the ghost state and the mode label', () => {
  it('hides the example from assistive technology and tags it', async () => {
    const { GhostState } = await load('ghost-state');
    const html = render(GhostState, {
      title: 'Nothing here yet',
      text: 'Your offers will appear here.',
    }) as string;
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('inert');
    expect(html).toContain('Example');
  });

  it('gives every ghost state its own heading id, so two on one page never share one', async () => {
    const { GhostState } = await load('ghost-state');
    const html = renderToStaticMarkup(
      createElement(
        'div',
        null,
        createElement(GhostState, { title: 'First', text: 'One.' }),
        createElement(GhostState, { title: 'Second', text: 'Two.' }),
      ),
    ) as string;
    const ids = [...html.matchAll(/<h2 id="([^"]+)"/g)].map((m) => m[1]);
    const labelled = [...html.matchAll(/aria-labelledby="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
    expect(labelled).toEqual(ids);
    for (const id of ids) expect(html.split(`id="${id}"`)).toHaveLength(2);
  });

  it('uses the id it is given exactly', async () => {
    const { GhostState } = await load('ghost-state');
    const html = render(GhostState, {
      title: 'Offers',
      text: 'Soon.',
      id: 'offers-ghost',
    }) as string;
    expect(html).toContain('<h2 id="offers-ghost"');
    expect(html).toContain('aria-labelledby="offers-ghost"');
  });

  it('says Sample or Real once, with the word', async () => {
    const { ModeLabel } = await load('mode-label');
    expect(render(ModeLabel, { real: false })).toContain('>Sample<');
    expect(render(ModeLabel, { real: true })).toContain('>Real<');
  });
});

describe('the stylesheets of the teaching layer', () => {
  const root = resolve('apps/web/components/mr');
  const files = readdirSync(root).filter((f) => f.endsWith('.css'));

  it('use only existing tokens: no hex colour and no new custom property', () => {
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const css = readFileSync(resolve(root, file), 'utf8');
      expect(css, file).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(css, file).not.toMatch(/^\s*--[a-z-]+\s*:/m);
    }
  });

  it('keep motion to the shared duration and never below the 12 px text floor', () => {
    for (const file of files) {
      const css = readFileSync(resolve(root, file), 'utf8');
      for (const m of css.matchAll(/transition[^;]*?(\d+(?:\.\d+)?)ms/g))
        expect(Number(m[1]), file).toBeLessThanOrEqual(220);
      for (const m of css.matchAll(/font-size:\s*(\d*\.?\d+)px/g))
        expect(Number(m[1]), file).toBeGreaterThanOrEqual(12);
    }
  });

  it('are imported by their component and only by the screens that mount them', () => {
    const app = resolve('apps/web/app');
    const walk = (d: string): string[] =>
      readdirSync(d, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(resolve(d, e.name)) : [resolve(d, e.name)],
      );
    // Each lane that mounts the layer adds its screen here, in the same pull request that builds it.
    const mounts = [
      'app/account/move/move-view.tsx',
      'app/account/move/journey-card.tsx',
      // Customer account v18: Home's In progress rows and My Work's Requests rows draw the compact stage bar.
      'app/account/move/move-v18.tsx',
      // My Work v18: a request row draws the bar in its row and, opened, with its stage names (the saved-request island).
      'app/account/my-work-requests.tsx',
      'app/account/home-work.tsx',
      'app/account/rooms/[requestId]/room-view.tsx',
      // Customer account v18: the request Room's four views draw the same horizontal stage bar.
      'app/account/rooms/[requestId]/room-v18-view.tsx',
      'app/plan/intake.tsx',
      'app/account/delegations/programme-room.tsx',
      // Customer account v18: the Programme Room's horizontal stage bar reads the request Room's row look.
      'app/account/delegations/programme-stage-v18.tsx',
      // The Organising list card and the programme room draw the one thin line through components/ux/organising-stage-line.tsx,
      // which imports the row look itself; neither screen imports the stylesheet.
      'app/account/delegations/programme-room-styles.tsx',
      'app/operator/view-as/[role]/sample-screens.tsx',
      'app/about/page.tsx',
      'app/operator/problem-report-queue.tsx',
      'app/operator/supply/supply-ui.tsx',
      // Team desk v4.1, unit D6: the mission page draws the stage bar the customer's Road reads.
      'app/operator/[section]/[missionId]/mission-page.tsx',
      // Operator v3 Lane B2: the mission labels read the Road record types (a type-only import, no stylesheet).
      'app/operator/[section]/[missionId]/mission-labels.ts',
    ];
    const importers = walk(app)
      .filter((f) => /\.(tsx?|css)$/.test(f))
      .filter((f) => /components\/mr\b/.test(readFileSync(f, 'utf8')))
      .map((f) => f.slice(resolve('apps/web').length + 1));
    expect(importers.sort()).toEqual(mounts.sort());
  });
});
