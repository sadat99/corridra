import type { Page } from '@playwright/test';

// The target and scroll measurements of customer account v18 at four widths, shared by the fixture spec
// (v18-widths.spec.ts) and the real-page spec (tests/e2e/verification/revamp-s2/customer-v18-widths.spec.ts).

/**
 * Every control smaller than 44 px either way: the UX gate's collection (links, buttons, summaries, fields) plus the filter
 * segments (a label around a hidden radio) and tabs. An inline link inside running text is exempt. A link stretched over its
 * row (its `::after` is positioned) is a target the size of that row. At 1440 a plain text link keeps the 24 px minimum of
 * WCAG 2.5.8, which the UX gate checks there; every button, segment, tab, row link and summary is 44 px at every width.
 */
export async function smallTargets(page: Page, width: number) {
  return await page.evaluate((width) => {
    const inline = (el: Element) =>
      el.tagName === 'A' &&
      !!el.parentElement &&
      ['P', 'LI', 'DD', 'SPAN', 'SMALL'].includes(el.parentElement.tagName) &&
      (el.parentElement.textContent ?? '').trim().length > (el.textContent ?? '').trim().length + 1;
    const controls = Array.from(
      document.querySelectorAll(
        'a[href], button, [role="button"], [role="tab"], summary, select, textarea, label.ux-segment, input:not([type="hidden"]):not([type="radio"]):not([type="checkbox"])',
      ),
    );
    return controls
      .filter((el) => !inline(el) && !el.closest('[hidden], details:not([open]) > :not(summary)'))
      .map((el) => {
        const stretched =
          el.tagName === 'A' && getComputedStyle(el, '::after').position === 'absolute';
        const box = (stretched ? (el.closest('li') ?? el) : el).getBoundingClientRect();
        return { el, box };
      })
      .filter(({ box }) => box.width > 1 && box.height > 1)
      .filter(({ el, box }) => {
        const plainText =
          el.tagName === 'A' &&
          !el.classList.contains('button') &&
          !el.closest('nav, .more18-card, .work18-row, .move18-row, .deleg18-row');
        const minimum = width >= 1440 && plainText ? 24 : 44;
        return box.width < minimum - 0.5 || box.height < minimum - 0.5;
      })
      .map(
        ({ el, box }) =>
          `${el.tagName.toLowerCase()}.${String((el as HTMLElement).className).slice(0, 30)} "${(el.textContent ?? '').trim().slice(0, 24)}" ${Math.round(box.width)}x${Math.round(box.height)}`,
      );
  }, width);
}

/** How far the page scrolls sideways past the window, in pixels. */
export const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
