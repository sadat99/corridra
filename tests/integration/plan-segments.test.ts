import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PlanSegments } from '../../apps/web/app/plan/plan-stepper';

// The five-segment request progress bar (owner item C8, grouping option C: one segment per real step).
const web = createRequire(resolve('apps/web/package.json'));
const createElement = web('react').createElement as (type: unknown, props?: unknown) => unknown;
const renderToStaticMarkup = web('react-dom/server').renderToStaticMarkup as (
  element: unknown,
) => string;
const render = (current: number) =>
  renderToStaticMarkup(createElement(PlanSegments, { count: 5, current }));

describe('PlanSegments', () => {
  it('draws one segment per step and fills up to the current one', () => {
    for (let current = 0; current < 5; current += 1) {
      const html = render(current);
      expect(html.match(/<i/g)).toHaveLength(5);
      expect(html.match(/data-filled/g)).toHaveLength(current + 1);
    }
  });

  it('is hidden from screen readers so the progress element is the one announcement', () => {
    expect(render(2)).toContain('aria-hidden="true"');
  });

  it('is drawn only under the window design switch, and uses tokens only', () => {
    const intake = readFileSync(resolve('apps/web/app/plan/intake.tsx'), 'utf8');
    expect(intake).toContain(
      '{windowDesign && <PlanSegments count={stepWords.length} current={step} />}',
    );
    const css = readFileSync(resolve('apps/web/app/plan/plan-v10.css'), 'utf8');
    const block = css.slice(css.indexOf('.pv-segments {'), css.indexOf('/* Choices as cards'));
    expect(block).toContain('var(--cv-brand)');
    expect(block).not.toMatch(/#[0-9a-f]{3,6}\b/i);
  });
});
