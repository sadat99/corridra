import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';
import { startOv3Fixture, missionId } from './ov3-room-fixture';

// Option D Lane 2, S03a: the mission room's header facts and its one primary next step, read from the domain
// transition map. The real mission page is mounted; the reads are answered by the test. That the address opens
// without the old switch is proved in tests/integration/operator-lane2-today-words.test.ts (the page source) and
// by the production build; this file proves what the room shows for each stage and role.
let fixture: Awaited<ReturnType<typeof startOv3Fixture>>;
const shots = process.env.LANE2_SHOTS ?? '.cache/lane2-room';
test.beforeAll(async () => {
  mkdirSync(shots, { recursive: true });
  fixture = await startOv3Fixture('room');
});
test.afterAll(async () => {
  await fixture.close();
});

const ana = '00000000-0000-4000-8000-0000000000c1';
const read = (status: string, role: string, owner = ana) => ({
  role,
  total: 1,
  owners: [{ user_id: ana, role: 'operator', name: 'Sample Ana' }],
  history: [],
  replies: [],
  missions: [
    {
      id: missionId,
      status,
      version: 3,
      owner_id: owner,
      next_action: 'Call the buyer',
      due_at: '2026-12-05T10:00:00Z',
      updated_at: '2026-11-20T10:00:00Z',
      reason: 'Sample',
      brief: { company: 'Sample Company', objective: 'Source suppliers', market: 'China' },
      route_label: 'BD to CN',
      country_code: 'CN',
      target_profile: 'Sample buyers',
      notice_version: 'n1',
      acknowledged_at: '2026-11-01T10:00:00Z',
      source_kind: 'self_declaration',
      claim_status: 'self_declared',
      retention_until: '2027-11-01T10:00:00Z',
    },
  ],
});

async function open(page: Page, status: string, role: string, owner?: string) {
  await page.route('**/api/**', (route) =>
    route.fulfill({ status: 404, json: { error: 'Not here' } }),
  );
  await page.route('**/api/team-work/flags', (route) =>
    route.fulfill({ json: { missionsV2: true } }),
  );
  await page.route('**/api/team-work/mission?*', (route) =>
    route.fulfill({ json: read(status, role, owner) }),
  );
  await page.goto(`${fixture.origin}/`);
  await expect(page.getByRole('heading', { name: 'Next step' })).toBeVisible();
}
const card = (page: Page) => page.locator('.mission-next');
const more = async (page: Page) => {
  await card(page).getByText('More Actions').click();
  return card(page).locator('.mission-actions');
};

test('an operator in an active mission sees one primary step and the alternatives the stage allows', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, 'ACTIVE', 'operator');
  await expect(card(page).locator('a.primary-link, button.primary-link')).toHaveCount(1);
  await expect(card(page).getByRole('button', { name: 'Begin Finding Companies' })).toBeEnabled();
  const actions = await more(page);
  // From the transition map: the commercial step, pause and cancel are allowed in this stage, and assign always is.
  for (const name of ['Change Owner and Next Action', 'Pause Mission', 'Cancel Mission'])
    await expect(actions.getByRole('button', { name })).toBeVisible();
  // The service accepts the commercial step from here, but the database also needs commercial authority and a
  // qualified opportunity that the room does not know, so the room does not offer it. The rest is not in the map.
  for (const name of [
    'Begin Commercial Follow-Through',
    'Close Mission',
    'Resume Mission',
    'Begin Qualification',
  ])
    await expect(actions.getByRole('button', { name })).toHaveCount(0);
});

test('a draft offers Begin Qualification and Cancel only; a paused mission offers Resume', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, 'DRAFT', 'owner');
  await expect(card(page).getByRole('button', { name: 'Begin Qualification' })).toBeEnabled();
  const actions = await more(page);
  await expect(actions.getByRole('button', { name: 'Pause Mission' })).toHaveCount(0);
  await expect(actions.getByRole('button', { name: 'Cancel Mission' })).toBeVisible();
  await page.unrouteAll();
  await open(page, 'ON_HOLD', 'owner');
  await expect(card(page).getByRole('button', { name: 'Resume Mission' })).toBeEnabled();
});

test('a viewer gets no button and the reason is written, with the step it could not take', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, 'ACTIVE', 'viewer');
  await expect(card(page).getByRole('button')).toHaveCount(0);
  await expect(card(page).getByText('More Actions')).toHaveCount(0);
  await expect(card(page)).toContainText(
    'Begin Finding Companies is the next step. Your role can read this mission. An owner, admin or operator makes changes.',
  );
});

test('a closed mission has no step and says so', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, 'CLOSED', 'owner');
  await expect(card(page).getByText('This mission is closed. No step is waiting.')).toBeVisible();
  await expect(card(page).locator('.primary-link')).toHaveCount(0);
});

test('the header shows the owner, the due date, the route and the stage (no request reference is claimed)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, 'ACTIVE', 'operator');
  const header = page.locator('.mission-page-summary');
  await expect(header).toContainText('Owner Sample Ana');
  await expect(header).toContainText('Due');
  await expect(header).toContainText('Route');
  await expect(header).toContainText('Active');
  await page.unrouteAll();
  // An owner who is no longer an eligible owner is named as a former team member, not as someone current.
  await open(page, 'ACTIVE', 'owner', '00000000-0000-4000-8000-0000000000ee');
  await expect(page.locator('.mission-page-summary')).toContainText('Former team member');
});

test('the room at 320, 390, 768, 1024, 1440 and 1920: no sideways scroll, axe clean; 200% text at 320', async ({
  page,
}) => {
  test.setTimeout(240000);
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page, 'ACTIVE', 'operator');
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      `sideways at ${width}`,
    ).toBeLessThanOrEqual(0);
    const violations = (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`);
    expect(violations, `axe at ${width}`).toEqual([]);
    if ([390, 768, 1440].includes(width))
      await page.screenshot({ path: `${shots}/room-${width}.png`, fullPage: true });
    if (width === 320) {
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      const wide = await page.evaluate(() =>
        Array.from(document.querySelectorAll('.mission-page-summary *, .mission-next *'))
          .filter((e) => (e as HTMLElement).offsetParent !== null)
          .filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1)
          .map((e) => `${e.tagName}.${e.getAttribute('class') ?? ''}`),
      );
      expect(wide, 'header and next step are wider than the window at 200% text').toEqual([]);
    }
    await page.unrouteAll();
  }
});
