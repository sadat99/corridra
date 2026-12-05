import AxeBuilder from '@axe-core/playwright';
import { test, expect, signInCustomer } from '../fixtures';

// Customer account v18 (owner, 3 Dec 2026): the one Sign Out button of More is the card at its end, so the Security tab
// no longer draws a second one; the checks below find that single button.
// CX PR 3c (docs/revamp/specs/customer-experience.md): the Account page is a settings layout with sub-tabs, and
// the tools and entry points it used to repeat now live only in All tools. Case ids: CX-02 and CX-04.
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'w1280', 'Runs once; it switches viewports itself.');
});

// Customer account v18 (owner, 5 Dec 2026): More is five cards and Sign Out. There is no tab block under it: the profile is in
// You, this device and closing the account are in Privacy and data, and Preferences holds Language, Text Size and Email
// choices. Case ids: CX-02 and CX-04.
for (const [width, height] of [
  [390, 844],
  [1440, 900],
] as const)
  test(`CX-04 More has five groups, no tabs, and one Sign Out at ${width}`, async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width, height });
    await signInCustomer(context);
    await page.goto('/account?view=more');
    await expect(page.getByRole('tablist', { name: 'Account sections' })).toHaveCount(0);
    const headings = await page.locator('.more18-h2').allTextContents();
    expect(headings).toEqual(['Your business', 'You', 'Preferences', 'Privacy and data', 'Help']);
    await expect(page.getByRole('heading', { name: 'Start something' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Sign Out', exact: true })).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'Reset your password' })).toBeVisible();
  });

test('CI-U4 Text Size on the More page works by keyboard and the page has no accessibility violations', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signInCustomer(context);
  await page.goto('/account?view=more');
  const panel = page.locator('.more18-reading');
  await expect(page.getByRole('switch', { name: 'Stronger Colours' })).toHaveCount(0);
  await expect(page.getByRole('switch', { name: 'Less Movement' })).toHaveCount(0);
  const large = panel.getByRole('radio', { name: /Large Text/ });
  await large.click();
  await expect(large).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('End');
  await expect(panel.getByRole('radio', { name: /Largest Text/ })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await page.keyboard.press('Home');
  await expect(panel.getByRole('radio', { name: /Normal Text/ })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  const results = await new AxeBuilder({ page }).include('.ux-account-settings').analyze();
  expect(results.violations).toEqual([]);
});
