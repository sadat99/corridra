import { expect, test } from '@playwright/test';
import { answerFixtureApis, fixturePath, widthsFixtureHtml } from './v18-widths-fixture';

// My Work filter chips (owner screenshot, 7 Dec 2026): the words sit at the middle of each 44 px chip, at phone, tablet and
// desktop widths. The customer rule for a label that wraps a radio top-aligned them; my-work-v18.css now outranks it. Measured
// on the component fixture, which draws the real stylesheets of the work list.
let html = '';
test.beforeAll(async () => {
  html = await widthsFixtureHtml();
});

for (const width of [390, 768, 1440]) {
  test(`every My Work chip centres its words at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await answerFixtureApis(page, html, {});
    await page.goto(`${fixturePath}?scene=work`);
    await page.waitForSelector('.work18 .ux-segment');
    const chips = await page.evaluate(() =>
      [...document.querySelectorAll('.work18 .ux-segment')].map((chip) => {
        const own = [...chip.childNodes].filter((node) => (node as Element).tagName !== 'INPUT');
        const range = document.createRange();
        range.setStartBefore(own[0]!);
        range.setEndAfter(own[own.length - 1]!);
        const words = range.getBoundingClientRect();
        const box = chip.getBoundingClientRect();
        return {
          name: chip.textContent!.trim(),
          height: box.height,
          offset: words.top + words.height / 2 - (box.top + box.height / 2),
        };
      }),
    );
    expect(chips.map((chip) => chip.name)).toEqual(
      expect.arrayContaining(['All', 'Needs You', 'Delegations 2']),
    );
    for (const chip of chips) {
      expect(chip.height, chip.name).toBeGreaterThanOrEqual(44);
      expect(Math.abs(chip.offset), chip.name).toBeLessThanOrEqual(1);
    }
  });
}
