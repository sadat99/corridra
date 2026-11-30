import { test, expect, signInCustomer } from '../fixtures';
import type { Page } from '@playwright/test';

// Customer account v18, designer audit of the rendered pages (30 Nov 2026): what the stylesheets say is checked here on the
// real pages with computed styles, because a selector that loses the cascade reads fine in the file. Section labels take the
// label style (the customer card heading rule must not win), the Coming soon capsule is a capsule, the three My Work tabs
// keep their row where the helper line leaves it, and the Request Assistance step cards keep their words at the top. The Room
// labels and the Room next step are measured in tests/operator/ux-room.spec.ts, and Home's labels in the source checks of
// tests/integration/account-v18-audit-fixes.test.ts (Home needs the Move switches, which this server leaves off). Presentation only.
test.beforeEach(async ({ context }) => {
  await signInCustomer(context);
});

/** What a token resolves to on this page, read from a probe element that uses it. */
async function token(page: Page, property: 'font-family' | 'font-size' | 'color', value: string) {
  return page.evaluate(
    ([name, tokenValue]) => {
      const probe = document.createElement('i');
      probe.style.setProperty(name!, tokenValue!);
      document.body.append(probe);
      const resolved = getComputedStyle(probe).getPropertyValue(name!);
      probe.remove();
      return resolved;
    },
    [property, value],
  );
}

async function expectLabelStyle(page: Page, selector: string) {
  const label = page.locator(selector).first();
  await expect(label).toBeVisible();
  const style = await label.evaluate((el) => {
    const s = getComputedStyle(el);
    return {
      family: s.fontFamily,
      size: s.fontSize,
      weight: s.fontWeight,
      transform: s.textTransform,
      spacing: s.letterSpacing,
      color: s.color,
      height: Math.round(el.getBoundingClientRect().height),
    };
  });
  expect(style.family, selector).toBe(await token(page, 'font-family', 'var(--font-mono)'));
  expect(style.size, selector).toBe(await token(page, 'font-size', 'var(--text-xs)'));
  expect(style.weight, selector).toBe('500');
  expect(style.transform, selector).toBe('uppercase');
  expect(parseFloat(style.spacing), selector).toBeCloseTo(0.08 * parseFloat(style.size), 1);
  expect(style.color, selector).toBe(await token(page, 'color', 'var(--text-2)'));
  // One line of 12 px type: the label never wraps over two lines.
  expect(style.height, selector).toBeLessThanOrEqual(20);
}

test('section labels on Request Assistance and My Businesses are the label style', async ({
  page,
}) => {
  await page.goto('/account/delegations/assist');
  await expectLabelStyle(page, 'h2.assist18-h2');
  await page.goto('/account/businesses');
  await expectLabelStyle(page, '.biz18-intro h2');
});

test('the Coming soon capsule on My Businesses is a small capsule beside its words', async ({
  page,
}) => {
  await page.goto('/account/businesses');
  const badge = page.locator('.biz18-soon .ux-badge');
  await expect(badge).toBeVisible();
  const box = (await badge.boundingBox())!;
  const row = (await page.locator('.biz18-soon .ux-row-link').boundingBox())!;
  expect(box.width).toBeLessThan(row.width / 2);
  expect(box.height).toBeLessThanOrEqual(32);
  expect(await badge.evaluate((el) => getComputedStyle(el).borderRadius)).toBe('999px');
  // At the end of the words' line while the row has the room for it (from 64rem), under them on a phone.
  const title = (await page.locator('.biz18-soon .ux-row-title').boundingBox())!;
  if (row.width > 800) expect(Math.abs(box.y - title.y)).toBeLessThan(title.height + 8);
});

test('the My Work tab row sits the same distance under the helper line on Requests, Meetings and Results', async ({
  page,
}) => {
  const gaps: number[] = [];
  for (const path of ['/account?view=work', '/account/meetings', '/account?view=results']) {
    await page.goto(path);
    await expect(page.locator('.ux-my-work-tabs')).toBeVisible();
    gaps.push(
      await page.evaluate(() => {
        const helper = document.querySelector('.ux-frame-helper')!.getBoundingClientRect();
        const tabs = document.querySelector('.ux-my-work-tabs')!.getBoundingClientRect();
        return Math.round(tabs.top - helper.bottom);
      }),
    );
  }
  expect(new Set(gaps), `gaps ${gaps.join(', ')}`).toHaveProperty('size', 1);
});

test('the Request Assistance step cards keep their words at the same place in every card', async ({
  page,
}) => {
  await page.goto('/account/delegations/assist');
  const offsets = await page.locator('.assist18-step').evaluateAll((cards) =>
    cards.map((card) => {
      const words = card.querySelector('p')!.getBoundingClientRect().top;
      return Math.round(words - card.getBoundingClientRect().top);
    }),
  );
  expect(offsets).toHaveLength(3);
  expect(new Set(offsets), `word offsets ${offsets.join(', ')}`).toHaveProperty('size', 1);
  // The page does not run sideways on any width.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
});
