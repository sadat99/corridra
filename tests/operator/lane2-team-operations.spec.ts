import { test, expect, type Page, type Route } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';
import { fixtureTenant, startTodayFixture } from './team-today-fixture';
import { missionId, startLane2Fixture } from './lane2-fixture';

// Option D Lane 2, PR 2 (ADR-094): Team Operations with the team assignment module. The real overview and the real
// mission room are bundled from the source; every read and write is answered here, so no database is needed. It
// proves the assignment exceptions as a read-only list of links (operator v3: no bulk assignment anywhere), the counts shown as a dash with a reason
// when the module is not installed, and the room's commitment and next action with a stale conflict.
// LANE2_SHOTS (optional) is a folder for screenshots.
const shots = process.env.LANE2_SHOTS ?? '.cache/lane2-pr2';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const inDays = (days: number) => new Date(Date.now() + days * 86400000).toISOString();
const quiet = {
  overdue: false,
  held: false,
  unassigned: false,
  placeholder: false,
  targetBreached: null,
  withdrawalRequested: false,
};
const item = (n: number, flags: Record<string, unknown>, owner: string | null = 'Sample Ana') => ({
  kind: 'mission',
  recordId: id(n),
  reference: null,
  title: `Sample Company ${n}`,
  status: 'DRAFT',
  ownerDisplay: owner,
  dueAt: inDays(1),
  nextAction: 'Review submitted brief',
  reason: 'new',
  flags: { ...quiet, ...flags },
  teamWide: false,
  allowedActions: ['assign'],
  href: `/operator/missions/${id(n)}?workspace=${fixtureTenant}`,
  section: null,
  version: n,
});
const ok = { state: 'ok' };
const teamAnswer = (patch: Record<string, unknown> = {}) => ({
  view: 'team',
  role: 'owner',
  scope: 'all',
  generatedAt: new Date().toISOString(),
  sources: {
    missions: ok,
    totals: ok,
    counts: ok,
    meetings: ok,
    operations: { state: 'not_read' },
    assignment: ok,
  },
  groups: {
    needsAction: [
      item(1, { placeholder: true }),
      item(2, { unassigned: true }, null),
      item(3, { targetBreached: true, withdrawalRequested: true }),
    ],
    waiting: [],
    upcoming: [],
    review: [],
  },
  counts: {
    openMissions: { n: 3 },
    overdueMissions: { n: 0 },
    heldMissions: { n: 0 },
    unassignedMissions: { n: 1 },
    meetingsNextSevenDays: { n: 0 },
    placeholderMissions: { n: 1 },
    targetBreaches: { n: 1 },
    erasureOpen: { n: 0 },
    problemReportsOpen: { n: null, reason: 'not_installed' },
  },
  capped: { meetings: false, followups: false },
  business: null,
  nextCursor: null,
  owners: [
    { user_id: id(900), name: 'Sample Ana', role: 'owner' },
    { user_id: id(901), name: 'Sample Ravi', role: 'operator' },
  ],
  ...patch,
});

let today: Awaited<ReturnType<typeof startTodayFixture>>;
let room: Awaited<ReturnType<typeof startLane2Fixture>>;
test.beforeAll(async () => {
  mkdirSync(shots, { recursive: true });
  today = await startTodayFixture();
  room = await startLane2Fixture('room');
});
test.afterAll(async () => {
  await today.close();
  await room.close();
});

type Sent = { path: string; body: Record<string, unknown> };
async function openToday(
  page: Page,
  options: {
    role?: string;
    fold?: boolean;
    answer?: () => unknown;
    bulk?: (sent: Sent[], verified: boolean) => { status: number; json: unknown };
  } = {},
) {
  const role = options.role ?? 'owner';
  const sent: Sent[] = [];
  const reads: string[] = [];
  let verified = false;
  await page.route('**/api/**', (route) =>
    route.fulfill({ status: 404, json: { error: 'Not part of this fixture' } }),
  );
  await page.route('**/api/team-work/flags', (route) =>
    route.fulfill({ json: { missionsV2: true } }),
  );
  await page.route('**/api/workspace/workspace?*', (route) =>
    route.fulfill({
      json: {
        purpose: 'synthetic_validation',
        uploadsConfigured: false,
        scanMode: 'bypass',
        role,
        sources: [],
        claims: [],
        evidence: [],
        facts: [],
      },
    }),
  );
  await page.route('**/api/workspace/config?*', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/notifications?*', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/workspace/missions?*', (route) =>
    route.fulfill({ json: { missions: [], total: 0 } }),
  );
  await page.route('**/api/workspace/meetings?*', (route) =>
    route.fulfill({ json: { meetings: [], followups: [] } }),
  );
  await page.route('**/api/team-control/today?*', (route) =>
    route.fulfill({
      json: { acceptedQuotesNotStarted: 0, serviceRequestsToQuote: 0, repliesToReview: 0 },
    }),
  );
  await page.route('**/api/team-today?*', (route) => {
    reads.push(route.request().url());
    return route.fulfill({ json: (options.answer ?? teamAnswer)() });
  });
  await page.route('**/verify-totp', (route) => {
    verified = true;
    return route.fulfill({ json: { token: 'invented', user: { id: 'invented' } } });
  });
  await page.route('**/api/team-assignment/bulk', (route: Route) => {
    sent.push({
      path: '/api/team-assignment/bulk',
      body: route.request().postDataJSON() as Record<string, unknown>,
    });
    const { status, json } = (options.bulk ?? defaultBulk)(sent, verified);
    return route.fulfill({ status, json });
  });
  await page.goto(`${today.origin}/?v41=on&view=team&role=${role}`);
  // The counts and the exceptions sit in the closed fold "Team counts and lists" (ADR-099); open it unless asked not to.
  if (options.fold !== false) {
    await page.getByRole('button', { name: 'Show Team counts and lists' }).click();
    await expect(page.getByRole('list', { name: 'Team counts' })).toBeVisible();
  } else {
    await expect(page.getByRole('button', { name: 'Show Team counts and lists' })).toBeVisible();
  }
  return { sent, reads };
}
const defaultBulk = (sent: Sent[], verified: boolean) =>
  !verified
    ? {
        status: 401,
        json: { error: 'Verify your authenticator again to continue', code: 'STEP_UP_REQUIRED' },
      }
    : {
        status: 200,
        json: {
          batchId: id(700),
          replayed: false,
          results: [
            { missionId: id(1), outcome: 'ASSIGNED', version: 2 },
            { missionId: id(2), outcome: 'STALE', version: 5 },
          ],
        },
      };
const exceptions = (page: Page) => page.getByRole('button', { name: /Assignment exceptions/ });

test.describe('Team Operations with team assignment', () => {
  test('the counts and flags come from the server; a count not installed is a dash with its reason', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openToday(page);
    const tiles = page.getByRole('list', { name: 'Team counts' });
    await expect(tiles).toContainText('Intake owner, never assigned');
    await expect(tiles).toContainText('Past or beyond the commitment');
    await expect(
      tiles.getByRole('listitem').filter({ hasText: 'Problem reports open' }),
    ).toContainText('Not available');
    await expect(
      tiles.getByRole('listitem').filter({ hasText: 'Problem reports open' }),
    ).toContainText('This part is not installed yet.');
    await exceptions(page).click();
    const list = page.getByTestId('assignment-exceptions');
    await expect(list.getByRole('listitem')).toHaveCount(2);
    await expect(list).toContainText('Sample Company 1: Sample Ana (Intake owner)');
    await expect(list).toContainText('Sample Company 2: No eligible owner');
    await page.screenshot({ path: `${shots}/team-operations-1440.png`, fullPage: true });
    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
      .analyze();
    expect(axe.violations).toEqual([]);
  });

  test('OV3-14: Team Operations has no Assign Missions button and sends no bulk request; each exception is a link to the mission room', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { sent } = await openToday(page);
    await exceptions(page).click();
    const list = page.getByTestId('assignment-exceptions');
    await expect(list.getByRole('listitem')).toHaveCount(2);
    // Read-only: the old button, its dialog, its checkboxes and its owner choice are gone for an owner.
    await expect(page.getByRole('button', { name: 'Assign Missions' })).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: 'Assign Missions' })).toHaveCount(0);
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await expect(page.getByLabel('New owner')).toHaveCount(0);
    // Each row opens the mission room, where Change Owner and Next Action is.
    await expect(list.getByRole('link', { name: 'Sample Company 1' })).toHaveAttribute(
      'href',
      `/operator/missions/${id(1)}?workspace=${fixtureTenant}`,
    );
    await expect(list.getByRole('link', { name: 'Sample Company 2' })).toHaveAttribute(
      'href',
      `/operator/missions/${id(2)}?workspace=${fixtureTenant}`,
    );
    await list.getByRole('link', { name: 'Sample Company 1' }).focus();
    await page.screenshot({ path: `${shots}/team-operations-exceptions-390.png` });
    expect(sent).toHaveLength(0);
  });

  test('OV3-14: Team Operations never asks the bulk assignment route and draws no Assign control', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    const { sent } = await openToday(page);
    const asked: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/api/team-assignment/bulk')) asked.push(request.url());
    });
    await exceptions(page).click();
    await expect(page.getByTestId('assignment-exceptions')).toBeVisible();
    await expect(page.getByRole('button', { name: /Assign (Missions|Owners)/ })).toHaveCount(0);
    await page.screenshot({ path: `${shots}/team-operations-exceptions-768.png` });
    expect(asked).toEqual([]);
    expect(sent).toHaveLength(0);
  });

  test('an operator and a viewer see the exceptions but no Assign Missions', async ({ page }) => {
    for (const role of ['operator', 'viewer']) {
      await page.unrouteAll();
      await page.setViewportSize({ width: 1440, height: 900 });
      await openToday(page, { role, answer: () => teamAnswer({ role }) });
      await exceptions(page).click();
      await expect(page.getByTestId('assignment-exceptions')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Assign Missions' })).toHaveCount(0);
    }
  });

  test('module not installed: the exceptions say so, and no count is shown as 0', async ({
    page,
  }) => {
    const missing = { n: null, reason: 'not_installed' };
    await page.setViewportSize({ width: 1440, height: 900 });
    await openToday(page, {
      answer: () =>
        teamAnswer({
          sources: {
            ...teamAnswer().sources,
            assignment: { state: 'unavailable', reason: 'not_installed' },
          },
          groups: {
            needsAction: [item(2, { unassigned: true, placeholder: null }, null)],
            waiting: [],
            upcoming: [],
            review: [],
          },
          counts: {
            ...teamAnswer().counts,
            placeholderMissions: missing,
            targetBreaches: missing,
            erasureOpen: missing,
            problemReportsOpen: missing,
          },
        }),
    });
    const tile = page
      .getByRole('list', { name: 'Team counts' })
      .getByRole('listitem')
      .filter({ hasText: 'Intake owner, never assigned' });
    await expect(tile).toContainText('Not available');
    // A count with no list to open has the same tile layout as one that links: the number above its words.
    const [number, words] = await Promise.all([
      tile.locator('strong').boundingBox(),
      tile.locator('span').boundingBox(),
    ]);
    expect(number!.y + number!.height).toBeLessThanOrEqual(words!.y + 1);
    expect(number!.x).toBeGreaterThan((await tile.boundingBox())!.x + 4);
    await exceptions(page).click();
    await expect(
      page.getByText(
        'Team assignment is not installed yet, so intake owners cannot be told apart.',
      ),
    ).toBeVisible();
    // A mission with no eligible owner is still an exception without the module, and the summary says what is known.
    await expect(page.getByTestId('assignment-exceptions')).toContainText('Sample Company 2');
    // The summary is shown beside the fold's own Show or Hide button, not inside it.
    await expect(
      page.getByText('1 with no eligible owner. Intake owners not available', { exact: true }),
    ).toBeVisible();
  });

  test('Team Operations stays within one screen at 1440 and two on a phone as it opens, with the counts one click away', async ({
    page,
  }) => {
    for (const [width, height, limit] of [
      [1440, 900, 1],
      [390, 844, 2],
    ] as const) {
      await page.unrouteAll();
      await page.setViewportSize({ width, height });
      // As it opens, with the disclosures closed (docs/agents/ui-direction.md, page length).
      await openToday(page, { fold: false });
      await page.evaluate(() => document.fonts.ready);
      const length = await page.evaluate(
        () =>
          (document.querySelector('footer')!.getBoundingClientRect().bottom + window.scrollY) /
          window.innerHeight,
      );
      expect(length).toBeLessThanOrEqual(limit);
      await page.screenshot({ path: `${shots}/team-operations-${width}.png`, fullPage: true });
    }
  });
});

const roomMission = (version: number) => ({
  id: missionId,
  status: 'ACTIVE',
  version,
  owner_id: id(900),
  next_action: 'Call the buyer',
  due_at: inDays(5),
  updated_at: inDays(-1),
  reason: 'Sample',
  brief: { company: 'Sample Machinery Ltd', objective: 'Source suppliers', market: 'China' },
  route_label: 'BD to CN',
  country_code: 'CN',
  target_profile: 'Machinery makers',
  notice_version: 'n1',
  acknowledged_at: inDays(-3),
  source_kind: 'self_declaration',
  claim_status: 'self_declared',
  retention_until: inDays(300),
});
async function openRoom(
  page: Page,
  history: Record<string, unknown>,
  writes: (path: string, body: Record<string, unknown>) => { status: number; json: unknown },
) {
  const sent: Sent[] = [];
  await page.route('**/api/**', (route) =>
    route.fulfill({ status: 404, json: { error: 'Not part of this fixture' } }),
  );
  await page.route('**/api/team-work/flags', (route) =>
    route.fulfill({ json: { missionsV2: true } }),
  );
  await page.route('**/api/team-work/mission?*', (route) =>
    route.fulfill({
      json: {
        role: 'owner',
        missions: [roomMission(4)],
        total: 1,
        owners: [{ user_id: id(900), name: 'Sample Ana', role: 'owner' }],
        history: [],
        replies: [],
      },
    }),
  );
  await page.route('**/api/team-assignment/history?*', (route) => route.fulfill({ json: history }));
  await page.route('**/api/mission-withdrawal?*', (route) =>
    route.fulfill({ json: { withdrawn: false, at: null } }),
  );
  for (const path of ['target', 'next-action'])
    await page.route(`**/api/team-assignment/${path}`, (route) => {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      sent.push({ path, body });
      const { status, json } = writes(path, body);
      return route.fulfill({ status, json });
    });
  await page.goto(room.origin);
  await expect(page.getByRole('heading', { name: 'Next step' })).toBeVisible();
  return sent;
}
const roomHistory = {
  installed: true,
  can: { setTarget: true, changeNextAction: true },
  target: { version: 1, targetAt: inDays(20) },
  targets: [
    {
      version: 1,
      targetAt: inDays(20),
      reason: 'Customer asked for a firm date',
      setBy: id(900),
      at: inDays(-1),
    },
  ],
  nextActions: [],
  assignments: [],
};

test.describe('the mission room with team assignment', () => {
  test('Set Commitment: a stale version shows the current commitment and keeps the input; the second save is sent with the new version', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    let calls = 0;
    const sent = await openRoom(page, roomHistory, () =>
      ++calls === 1
        ? {
            status: 409,
            json: {
              error: 'The commitment changed.',
              code: 'STALE',
              current: { targetVersion: 2, targetAt: inDays(25) },
            },
          }
        : {
            status: 200,
            json: { state: 'saved', replayed: false, targetVersion: 3, targetAt: inDays(18) },
          },
    );
    await expect(page.getByTestId('mission-commitment')).toBeVisible();
    await page.getByText('More Actions').click();
    await page.getByRole('button', { name: 'Change Owner and Next Action' }).click();
    const dialog = page.getByRole('dialog', { name: 'Change Owner and Next Action' });
    await dialog.getByText('Commitment', { exact: true }).click();
    await dialog.getByLabel('Reason for change').fill('Customer moved the fair date');
    await dialog
      .getByLabel(/Commitment time/)
      .fill(new Date(Date.now() + 18 * 86400000).toISOString().slice(0, 16));
    await dialog.getByRole('button', { name: 'Save Changes' }).click();
    await expect(dialog.getByRole('alert')).toContainText(
      'The commitment changed while you were editing.',
    );
    await expect(dialog.getByLabel('Reason for change')).toHaveValue(
      'Customer moved the fair date',
    );
    await page.screenshot({ path: `${shots}/room-commitment-stale-1440.png` });
    await dialog.getByRole('button', { name: 'Save Changes' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Owner and Next Action saved.')).toBeVisible();
    expect(sent.map((s) => s.body.expectedTargetVersion)).toEqual([1, 2]);
    expect(sent[0]!.body.commandId).not.toBe(sent[1]!.body.commandId);
  });

  test('Change Next Action: after the commitment is refused with 422 the words are kept and shown', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const sent = await openRoom(page, roomHistory, () => ({
      status: 422,
      json: {
        error:
          'The due date is after the commitment. Ask an owner or admin to change the commitment.',
      },
    }));
    await page.getByText('More Actions').click();
    await page.getByRole('button', { name: 'Change Owner and Next Action' }).click();
    const dialog = page.getByRole('dialog', { name: 'Change Owner and Next Action' });
    await dialog.getByLabel('Next action', { exact: true }).fill('Send the machine list');
    await dialog.getByLabel('Reason for change').fill('After the call');
    await dialog.getByRole('button', { name: 'Save Changes' }).click();
    await expect(dialog.getByRole('alert')).toHaveText(
      'Next action not saved: The due date is after the commitment. Ask an owner or admin to change the commitment.',
    );
    await expect(dialog.getByLabel('Next action', { exact: true })).toHaveValue(
      'Send the machine list',
    );
    expect(sent[0]!.body).toMatchObject({
      expectedVersion: 4,
      nextAction: 'Send the machine list',
    });
    await page.screenshot({ path: `${shots}/room-next-action-390.png` });
  });

  test('Change Next Action says which field needs a change and sends nothing until all three fit', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const sent = await openRoom(page, roomHistory, () => ({
      status: 200,
      json: { state: 'saved', replayed: false, version: 5 },
    }));
    await page.getByText('More Actions').click();
    await page.getByRole('button', { name: 'Change Owner and Next Action' }).click();
    const dialog = page.getByRole('dialog', { name: 'Change Owner and Next Action' });
    const words = dialog.getByLabel('Next action', { exact: true });
    await expect(dialog.getByText('3 to 300 characters.', { exact: true })).toBeVisible();
    await expect(words).toHaveAccessibleDescription('3 to 300 characters.');
    await words.fill('');
    await dialog.getByLabel('Reason for change').fill('After the call');
    await dialog.getByRole('button', { name: 'Save Changes' }).click();
    await expect(dialog.getByRole('alert')).toHaveText(
      'Write the next action in 3 to 300 characters.',
    );
    // The field the message concerns is marked and points at it.
    await expect(words).toHaveAttribute('aria-invalid', 'true');
    await expect(words).toHaveAccessibleDescription(
      '3 to 300 characters. Write the next action in 3 to 300 characters.',
    );
    await words.fill('Send the machine list');
    await expect(words).not.toHaveAttribute('aria-invalid', 'true');
    await dialog.getByLabel('Reason for change').fill('ok');
    await dialog.getByRole('button', { name: 'Save Changes' }).click();
    await expect(dialog.getByRole('alert')).toHaveText('Write a reason of at least 3 characters.');
    await expect(dialog.getByLabel('Reason for change')).toHaveAttribute('aria-invalid', 'true');
    await expect(words).toHaveValue('Send the machine list');
    expect(sent).toHaveLength(0);
    await dialog.getByLabel('Reason for change').fill('After the call');
    await dialog.getByRole('button', { name: 'Save Changes' }).click();
    await expect(dialog).toBeHidden();
    expect(sent).toHaveLength(1);
  });

  test('a person the server does not allow sees neither action; not installed says so on History', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await openRoom(
      page,
      {
        ...roomHistory,
        installed: false,
        can: { setTarget: false, changeNextAction: false },
        targets: [],
        target: { version: 0, targetAt: null },
      },
      () => ({ status: 500, json: {} }),
    );
    await page.getByText('More Actions').click();
    await expect(page.getByRole('button', { name: 'Set Commitment' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Change Next Action' })).toHaveCount(0);
    await page.getByRole('tab', { name: 'History' }).click();
    await expect(
      page.getByText('Team assignment is not installed yet, so there is no history of it.'),
    ).toBeVisible();
    await page.screenshot({ path: `${shots}/room-history-768.png` });
  });
});

test.describe('the withdrawal line before a code check (ADR-094 D4)', () => {
  for (const [requested, title] of [
    [true, 'withdrawn: the line and a code ask for the date'],
    [false, 'not withdrawn: no line and no code asked'],
    [null, 'cannot be said here: no line, and a code ask for whether the customer withdrew'],
  ] as const)
    test(`the boolean read says ${title}`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.route('**/api/**', (route) =>
        route.fulfill({ status: 404, json: { error: 'Not here' } }),
      );
      await page.route('**/api/team-work/flags', (route) =>
        route.fulfill({ json: { missionsV2: true } }),
      );
      await page.route('**/api/team-work/mission?*', (route) =>
        route.fulfill({
          json: {
            role: 'operator',
            missions: [roomMission(4)],
            total: 1,
            owners: [{ user_id: id(900), name: 'Sample Ana', role: 'operator' }],
            history: [],
            replies: [],
          },
        }),
      );
      await page.route('**/api/mission-withdrawal?*', (route) =>
        route.fulfill({
          status: 401,
          json: { error: 'Verify your authenticator again to continue', code: 'STEP_UP_REQUIRED' },
        }),
      );
      await page.route('**/api/team-assignment/withdrawal-flag?*', (route) =>
        route.fulfill({ json: { requested } }),
      );
      await page.goto(room.origin);
      await expect(page.getByRole('heading', { name: 'Next step' })).toBeVisible();
      if (requested === true) {
        await expect(page.getByTestId('withdrawal-requested')).toHaveText(
          'The customer withdrew this request.',
        );
        await expect(
          page.getByText('Confirm your code to see when it was withdrawn.'),
        ).toBeVisible();
      } else if (requested === null) {
        // An operator on a mission someone else owns: the read cannot say, so the code check is asked, never "not withdrawn".
        await expect(
          page.getByText('Confirm your code to see whether the customer withdrew.'),
        ).toBeVisible();
        await expect(page.getByTestId('withdrawal-requested')).toHaveCount(0);
      } else {
        await page.waitForLoadState('networkidle');
        await expect(page.getByTestId('withdrawal-requested')).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Confirm Code' })).toHaveCount(0);
      }
    });
});
