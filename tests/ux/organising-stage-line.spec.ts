import { expect, test, type Locator, type Page } from '@playwright/test';
import { answerFixtureApis, fixturePath, widthsFixtureHtml } from './v18-widths-fixture';

// The one thin six-segment line on the Organising list card (owner, 8 Dec 2026), on the same fixture as organising-v2: six
// equal segments in one row at every width, the same slim bar for done and current, no hatch or dashes, names under the
// segments from 48rem (never cut), the line "Stage N of 6: Name" under it below that, and no "Not tracked yet" anywhere.
let html = '';
test.beforeAll(async () => {
  html = await widthsFixtureHtml();
});

async function open(page: Page, width: number) {
  await page.setViewportSize({ width, height: 1400 });
  await answerFixtureApis(page, html, {});
  await page.goto(`${fixturePath}?scene=organising`);
  await page.waitForFunction(
    () => (document.querySelector('main#main')?.textContent ?? '').trim().length > 20,
  );
  await expect(page.getByRole('region', { name: 'Checking' }).getByRole('listitem')).toHaveCount(1);
}
const card = (page: Page) =>
  page.getByRole('region', { name: 'Needs you' }).getByRole('listitem').first();
const boxes = (line: Locator, selector: string) =>
  line.locator(selector).evaluateAll((nodes) =>
    nodes.map((node) => {
      const box = node.getBoundingClientRect();
      return { x: box.x, y: box.y, width: box.width, height: box.height };
    }),
  );

for (const width of [360, 390, 768, 1024, 1440]) {
  test(`${width} px: six equal segments in one row, one slim bar height, no dashes or hatching`, async ({
    page,
  }) => {
    await open(page, width);
    const line = card(page).locator('.org-stage-line');
    const segments = await boxes(line, '.mr-stage > li');
    expect(segments).toHaveLength(6);
    // One row: every segment starts at the same height, and the widths agree within a pixel.
    expect(new Set(segments.map((box) => Math.round(box.y))).size).toBe(1);
    const widths = segments.map((box) => box.width);
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1);
    // Done and current bars are the same 6 px high; later is as high too.
    const bars = await boxes(line, '.mr-stage-shape');
    expect(bars.map((box) => Math.round(box.height))).toEqual([6, 6, 6, 6, 6, 6]);
    const looks = await line.locator('.mr-stage-shape').evaluateAll((nodes) =>
      nodes.map((node) => {
        const style = getComputedStyle(node);
        return {
          border: style.borderTopStyle,
          image: style.backgroundImage,
          shadow: style.boxShadow,
        };
      }),
    );
    for (const look of looks) {
      expect(look.border).not.toBe('dashed');
      expect(look.image).toBe('none');
      expect(look.shadow).toBe('none');
    }
    await expect(page.locator('body')).not.toContainText('Not tracked yet');
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      ),
    ).toBe(false);
  });
}

for (const width of [768, 1024, 1440]) {
  test(`${width} px: the six names stand under their segments, on one line and not cut`, async ({
    page,
  }) => {
    await open(page, width);
    const line = card(page).locator('.org-stage-line');
    const names = line.locator('.mr-stage-name');
    await expect(names).toHaveText([
      'Set up',
      'Invite',
      'Register',
      'Plan the days',
      'Run',
      'Report',
    ]);
    const clipped = await names.evaluateAll((nodes) =>
      nodes.map((node) => ({
        cut: node.scrollWidth > node.clientWidth,
        lines: node.getClientRects().length,
        height: node.getBoundingClientRect().height,
        line: parseFloat(getComputedStyle(node).lineHeight),
      })),
    );
    for (const name of clipped) {
      expect(name.cut).toBe(false);
      expect(name.height).toBeLessThanOrEqual(name.line + 1);
    }
    await expect(card(page).locator('.org-stage-line .org-stage-text')).toHaveCount(0);
  });
}

for (const width of [360, 390]) {
  test(`${width} px: the names are not drawn and the line says the stage on one line`, async ({
    page,
  }) => {
    await open(page, width);
    await expect(card(page).locator('.mr-stage-name').first()).toBeHidden();
    const step = card(page).locator('.deleg18-step');
    await expect(step).toBeVisible();
    await expect(step).toHaveText(/^Stage \d of 6: [A-Za-z ]+$/);
    const height = await step.evaluate((node) => ({
      box: node.getBoundingClientRect().height,
      line: parseFloat(getComputedStyle(node).lineHeight),
    }));
    expect(height.box).toBeLessThanOrEqual(height.line + 1);
  });
}

test('every segment is spoken with its state, and a filled one without a record is an Earlier stage, never Done', async ({
  page,
}) => {
  await open(page, 1440);
  const words = await card(page).locator('.mr-stage li .sr-only').allTextContents();
  expect(words).toHaveLength(6);
  for (const word of words) expect(word).toMatch(/, (Done|Now|Later|Earlier stage)$/);
  expect(words.filter((word) => word.endsWith(', Now'))).toHaveLength(1);
});
