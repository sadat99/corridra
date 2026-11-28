import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';
import { problems } from './fit';
import { measureColours, weakEdges, weakRings } from './ring-contrast';

// W10 Stronger Colours on the public pages, against a production build. The effect is in force when the person chose
// it (the saved choice puts data-contrast="more" on <html> before the first paint) or the device asks
// (prefers-contrast: more). Both ways are measured with axe, including the enhanced contrast rule (7 to 1 for text),
// and the page must not shift, scroll sideways or lose its logo colour. The signed-in pages are measured in
// tests/e2e/verification/revamp-s2/w10-stronger-colours.spec.ts.
// /privacy is added because it holds links inside sentences, which are underlined with the choice on.
const pages = [
  '/',
  '/how-it-works',
  '/corridors',
  '/network',
  '/trust',
  '/plan',
  '/privacy',
] as const;
const widths = [390, 1440] as const;
const standardTags = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'desktop', 'sizes are set in each case');
});

async function open(page: Page, path: string, width: number) {
  await page.setViewportSize({ width, height: 900 });
  const response = await page.goto(path);
  expect(response?.status(), path).toBeLessThan(400);
  await expect(page.locator('main h1').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const summarise = (violations: { id: string; nodes: { html: string }[] }[]) =>
  violations.map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 160)}`);

async function axeClean(page: Page) {
  const standard = await new AxeBuilder({ page }).withTags(standardTags).analyze();
  const enhanced = await new AxeBuilder({ page }).withRules(['color-contrast-enhanced']).analyze();
  return { standard: summarise(standard.violations), enhanced: summarise(enhanced.violations) };
}

const html = (page: Page) => page.locator('html');

for (const path of pages) {
  for (const width of widths) {
    test(`${path} with the saved choice has no axe violations, enhanced contrast included, at ${width}`, async ({
      page,
    }) => {
      await page.addInitScript(() => localStorage.setItem('corridra.contrast', 'more'));
      await open(page, path, width);
      await expect(html(page)).toHaveAttribute('data-contrast', 'more');
      expect(await axeClean(page)).toEqual({ standard: [], enhanced: [] });
      expect(await problems(page), `${path} at ${width}`).toEqual([]);
    });

    test(`${path} with only the device setting has no axe violations, enhanced contrast included, at ${width}`, async ({
      page,
    }) => {
      await page.emulateMedia({ contrast: 'more' });
      await open(page, path, width);
      await expect(html(page)).not.toHaveAttribute('data-contrast', /.*/);
      expect(await axeClean(page)).toEqual({ standard: [], enhanced: [] });
      expect(await problems(page), `${path} at ${width}`).toEqual([]);
    });

    test(`${path} keeps the same height with and without the choice, so underlined links shift nothing, at ${width}`, async ({
      page,
    }) => {
      await open(page, path, width);
      const height = () => page.evaluate(() => document.documentElement.scrollHeight);
      const plain = await height();
      await html(page).evaluate((el) => el.setAttribute('data-contrast', 'more'));
      const stronger = await height();
      expect(stronger, path).toBe(plain);
      await html(page).evaluate((el) => el.removeAttribute('data-contrast'));
      expect(await height(), path).toBe(plain);
    });
  }
}

test('the enhanced contrast rule runs here: the default page does not meet it, so a clean result above means something', async ({
  page,
}) => {
  await open(page, '/how-it-works', 1440);
  const { enhanced } = await axeClean(page);
  expect(enhanced.length).toBeGreaterThan(0);
  expect(enhanced[0]).toContain('color-contrast-enhanced');
});

test('the effect really changes the page: darker secondary text, a clearer line, underlined links in text only, the same logo', async ({
  page,
}) => {
  await open(page, '/privacy', 1440);
  const read = () =>
    page.evaluate(() => {
      const style = (selector: string) => {
        const el = document.querySelector(selector);
        return el ? getComputedStyle(el) : null;
      };
      const inText = Array.from(
        document.querySelectorAll<HTMLElement>('main :is(p, dd, figcaption) a'),
      ).find(
        (a) =>
          !a.matches('[role], nav a, .primary-link, .button, .button-secondary, .secondary-link'),
      );
      const rootStyle = getComputedStyle(document.documentElement);
      return {
        textTwo: rootStyle.getPropertyValue('--text-2').trim(),
        line: rootStyle.getPropertyValue('--line').trim(),
        brand: rootStyle.getPropertyValue('--brand').trim(),
        inTextLink: inText ? getComputedStyle(inText).textDecorationLine : 'none found',
        navLink: getComputedStyle(document.querySelector('header nav a, nav a') as Element)
          .textDecorationLine,
        primary: style('.primary-link')?.textDecorationLine ?? 'none found',
        logo: style('.brand .brand-mark')?.color ?? 'none found',
      };
    });
  const before = await read();
  await html(page).evaluate((el) => el.setAttribute('data-contrast', 'more'));
  const after = await read();
  expect(after.textTwo).not.toBe(before.textTwo);
  expect(after.line).not.toBe(before.line);
  expect(after.brand).not.toBe(before.brand);
  expect(before.inTextLink).not.toBe('none found');
  expect(after.inTextLink).toBe('underline');
  expect(after.navLink).toBe(before.navLink);
  expect(after.primary).toBe(before.primary);
  // The logo is the brand's own cobalt, whatever the page does with cobalt.
  expect(after.logo).toBe(before.logo);
  await html(page).evaluate((el) => el.removeAttribute('data-contrast'));
  expect(await read()).toEqual(before);
});

test('keyboard focus is a thick ring in the stronger colour, in the footer too (the footer is on the light surface since home v4.4)', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('corridra.contrast', 'more'));
  await open(page, '/how-it-works', 1440);
  const ring = (selector: string) =>
    page.evaluate((target) => {
      const el = document.querySelector<HTMLElement>(target);
      el?.focus({ focusVisible: true } as FocusOptions);
      const style = el ? getComputedStyle(el) : null;
      return style && { width: style.outlineWidth, colour: style.outlineColor };
    }, selector);
  const onPage = await ring('main a');
  const brand = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--brand').trim(),
  );
  expect(onPage?.width).toBe('3px');
  expect(brand).not.toBe('');
  // The footer of every page (home v4.4, 28 Nov 2026) is no longer a navy band: its ring is the same thick ring in the
  // same stronger colour as on the page, where the navy footer's was white.
  const inFooter = await ring('footer[data-footer="v44"] a');
  expect(inFooter?.width).toBe('3px');
  expect(inFooter?.colour).toBe(onPage?.colour);
});

test('the choice is never sent to a server: no cookie and no request carries it', async ({
  page,
  context,
}) => {
  await page.addInitScript(() => localStorage.setItem('corridra.contrast', 'more'));
  const carried: string[] = [];
  page.on('request', (request) => {
    const text = `${request.url()} ${request.postData() ?? ''} ${JSON.stringify(request.headers())}`;
    if (/corridra\.contrast|data-contrast/.test(text)) carried.push(request.url());
  });
  await page.goto('/how-it-works');
  await page.reload();
  expect(carried).toEqual([]);
  expect(JSON.stringify(await context.cookies())).not.toMatch(/contrast/);
});

// The navy regions: the footer, the band and, on the Two Routes home (17 November 2026), the hero, the closing section,
// the quote reaction and the calculator result. The ring there is white with a navy edge. Since UI/UX.v4.1 L4 (23
// November 2026) the hero band holds the headline only; the doors and the first action sit below it on the light
// surface and are measured there.
// The footer left the navy regions on 28 Nov 2026 (home v4.4: the footer of every page is on the light surface); its own
// ring is measured in the test after this loop.
const navyRegions = '.guide-band, .tr-hero, .tr-navy, .tr-reaction, .tr-result';
const navyEdges = ['.tr-navy .primary-link'];
// The home's first action left the navy band with the doors (UI/UX.v4.1 L4). It is still measured, where it now is.
const heroPrimary = '#hero .tr-start .primary-link';

for (const way of ['the saved choice', 'the device setting'] as const) {
  for (const width of widths) {
    test(`with ${way} the focus ring of every focusable element in the navy regions reaches 3 to 1 on what it is drawn on, at ${width}`, async ({
      page,
    }) => {
      if (way === 'the saved choice')
        await page.addInitScript(() => localStorage.setItem('corridra.contrast', 'more'));
      else await page.emulateMedia({ contrast: 'more' });
      const found: string[] = [];
      for (const path of pages) {
        await open(page, path, width);
        // The footer groups are closed on a phone: their summaries are focusable and measured as they are.
        const { rings } = await measureColours(page, navyRegions);
        // Since home v4.4 (28 Nov 2026) only the home still has navy regions with focusable elements; the other pages
        // have none (their footer is on the light surface). Whatever navy region a page does have is still measured.
        if (path === '/')
          expect(
            rings.length,
            `${path} has focusable elements in the navy regions`,
          ).toBeGreaterThan(5);
        expect(weakRings(rings), `${path} at ${width}`).toEqual([]);
        found.push(...rings.map((row) => row.element));
        if (path === '/') {
          // The elements the finding named are really among those measured, so this cannot pass by measuring nothing.
          const names = rings.map((row) => row.element).join('\n');
          // The navy regions of the home no longer hold an action filled control (the footer, which did, is on the
          // light surface since home v4.4); the quiet link under the legend is among those measured.
          expect(names).toMatch(/tr-light-link/);
          // UI/UX.v4.1 L4 (23 November 2026): the doors sit below the navy band, on the light surface. They are
          // measured there, in the hero section, and are really among the elements measured.
          const { rings: heroRings } = await measureColours(page, '#hero');
          expect(heroRings.map((row) => row.element).join('\n')).toMatch(/input\.sr-only/);
          expect(weakRings(heroRings), `hero at ${width}`).toEqual([]);
          // Every door in turn is the checked one; its ring must reach 3 to 1 in each state.
          const doors = page.locator('fieldset.tr-doors input[type="radio"]');
          expect(await doors.count()).toBe(4);
          for (let index = 0; index < 4; index += 1) {
            await doors.nth(index).locator('xpath=following-sibling::label').click();
            await expect(doors.nth(index)).toBeChecked();
            const { rings: doorRings } = await measureColours(page, `#hero, ${navyRegions}`);
            expect(weakRings(doorRings), `door ${index} checked at ${width}`).toEqual([]);
          }
        }
      }
      expect(found.length).toBeGreaterThan(5);
    });
  }
}

for (const way of ['the saved choice', 'the device setting'] as const) {
  for (const width of widths) {
    test(`with ${way} the focus ring of every focusable element in the footer reaches 3 to 1 on the light surface, at ${width}`, async ({
      page,
    }) => {
      if (way === 'the saved choice')
        await page.addInitScript(() => localStorage.setItem('corridra.contrast', 'more'));
      else await page.emulateMedia({ contrast: 'more' });
      for (const path of pages) {
        await open(page, path, width);
        const { rings } = await measureColours(page, 'footer[data-footer="v44"]');
        expect(rings.length, `${path} has focusable elements in the footer`).toBeGreaterThan(5);
        expect(weakRings(rings), `${path} at ${width}`).toEqual([]);
      }
    });
  }
}

test('the ring check can fail: a weak outline on a door ring is measured, whichever door is checked', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('corridra.contrast', 'more'));
  await open(page, '/', 1440);
  // Healthy first: with each door checked in turn the rings pass and the door ring is among those measured.
  const doors = page.locator('fieldset.tr-doors input[type="radio"]');
  expect(await doors.count()).toBe(4);
  for (let index = 0; index < 4; index += 1) {
    await doors.nth(index).locator('xpath=following-sibling::label').click();
    const { rings } = await measureColours(page, '#hero');
    expect(weakRings(rings), `door ${index}`).toEqual([]);
    expect(rings.map((row) => row.element).join('\n')).toMatch(/input\.sr-only/);
  }
  // Then a white ring on the light surface the doors now sit on (UI/UX.v4.1 L4) must be caught for every checked
  // door, as a navy ring on the navy hero was before the doors moved.
  await page.addStyleTag({
    content:
      "html[data-contrast='more'] .tr-door input:focus-visible { outline-color: var(--on-brand) !important; box-shadow: 0 0 0 2px var(--on-brand) !important; }",
  });
  for (let index = 0; index < 4; index += 1) {
    await doors.nth(index).locator('xpath=following-sibling::label').click();
    const { rings } = await measureColours(page, '#hero');
    const weak = weakRings(rings);
    expect(weak, `door ${index} with a weak ring`).not.toEqual([]);
    expect(weak.join('\n')).toMatch(/input\.sr-only/);
  }
});

for (const way of ['the saved choice', 'the device setting'] as const) {
  test(`with ${way} an action filled control on navy shows its boundary at 3 to 1 and keeps its label at 7 to 1`, async ({
    page,
  }) => {
    if (way === 'the saved choice')
      await page.addInitScript(() => localStorage.setItem('corridra.contrast', 'more'));
    else await page.emulateMedia({ contrast: 'more' });
    await open(page, '/', 1440);
    const { edges } = await measureColours(page, navyRegions, navyEdges);
    // No action filled control sits on navy any more: the footer's Start a Request is on the light surface since
    // home v4.4, where it is measured below with the hero's, under the same two limits.
    expect(edges).toHaveLength(0);
    const { edges: footerEdges } = await measureColours(page, 'footer[data-footer="v44"]', [
      'footer[data-footer="v44"] .hv7-footer-start',
    ]);
    expect(footerEdges).toHaveLength(1);
    expect(weakEdges(footerEdges)).toEqual([]);
    expect(footerEdges[0].backdrop).not.toBe('rgb(20 36 56)');
    // The hero's first action, on the light surface: the same two limits, and it is really the element measured.
    const { edges: heroEdges } = await measureColours(page, '#hero', [heroPrimary]);
    expect(heroEdges).toHaveLength(1);
    expect(heroEdges[0].element).toMatch(/primary-link/);
    expect(weakEdges(heroEdges)).toEqual([]);
    expect(heroEdges[0].backdrop).not.toBe('rgb(20 36 56)');
  });
}

test('without the white edge the same controls are only 1.91 to 1 on navy, so the boundary check can fail', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('corridra.contrast', 'more'));
  await open(page, '/', 1440);
  await page.addStyleTag({
    content:
      "html[data-contrast='more'] :is(.tr-navy .primary-link) { border-color: var(--action) !important; }",
  });
  const { edges } = await measureColours(page, navyRegions, navyEdges);
  expect(weakEdges(edges)).toHaveLength(edges.length);
  // 1.91 to 1 by exact colours; the canvas reads each colour in whole steps, so allow a hundredth.
  for (const row of edges) expect(row.edgeRatio, row.element).toBeCloseTo(1.91, 1);
});

// Underlines belong to links in running text. A row, a tile or a badge made of a link is not text and is not underlined.
test('links in running text and standalone text links are underlined, a row link and a link with a badge are not', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('corridra.contrast', 'more'));
  await open(page, '/privacy', 1440);
  const underlined = (selector: string) =>
    page.evaluate((target) => {
      const links = Array.from(document.querySelectorAll<HTMLElement>(target));
      return links.map((a) => getComputedStyle(a).textDecorationLine);
    }, selector);
  const inParagraph = await underlined('main p a:not([role], .primary-link, .button)');
  expect(inParagraph.length).toBeGreaterThan(0);
  expect(new Set(inParagraph)).toEqual(new Set(['underline']));
  // A row link is a link directly in a list item, as a whole row or tile: the mode adds no underline to it. The contents
  // list of this page is made of such links, so the mode must leave them as they were.
  const contents = 'main li > a:not(.text-link)';
  const withMode = await underlined(contents);
  expect(withMode, 'the privacy page has a contents list of links').not.toHaveLength(0);
  await html(page).evaluate((el) => el.removeAttribute('data-contrast'));
  expect(withMode).toEqual(await underlined(contents));
  await html(page).evaluate((el) => el.setAttribute('data-contrast', 'more'));
  // A made-up standalone text link and a made-up link carrying a badge, on a page that has main.
  const result = await page.evaluate(() => {
    const main = document.querySelector('main') as HTMLElement;
    const make = (html: string) => {
      const box = document.createElement('p');
      box.innerHTML = html;
      main.append(box);
      return box.querySelector('a') as HTMLElement;
    };
    const lone = document.createElement('a');
    lone.className = 'text-link';
    lone.href = '#x';
    lone.textContent = 'Standalone';
    main.append(lone);
    const row = document.createElement('ul');
    row.innerHTML = '<li><a href="#r">Sell in a new market <span>Spain</span></a></li>';
    main.append(row);
    const badge = make('<a href="#y">Name <span class="status-badge">New</span></a>');
    const inline = make('Words with <a href="#z">a link</a> inside.');
    return {
      lone: getComputedStyle(lone).textDecorationLine,
      badge: getComputedStyle(badge).textDecorationLine,
      row: getComputedStyle(row.querySelector('a') as HTMLElement).textDecorationLine,
      inline: getComputedStyle(inline).textDecorationLine,
    };
  });
  expect(result).toEqual({ lone: 'underline', badge: 'none', row: 'none', inline: 'underline' });
});
