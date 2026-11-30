import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { startOv3Fixture, missionId } from './ov3-room-fixture';

// Operator account v3, the mission room: OV3-16 and OV3-17 (the six-step bar and its mapping), OV3-18 (Compare and
// Decide), OV3-20 (no Reply or Assign in the header, one Next step card, More Actions), OV3-21 (Change Owner and
// Next Action), OV3-22 (one compact header on all eight tabs, Moves inside Replies), OV3-23 (reply), OV3-24
// (History) and OV3-32 (44 px targets, axe, one primary action). The real mission page is mounted with the real
// stylesheets; every read and every command is answered here, so nothing is sent anywhere.
let fixture: Awaited<ReturnType<typeof startOv3Fixture>>;
let withMoves: Awaited<ReturnType<typeof startOv3Fixture>>;
test.beforeAll(async () => {
  fixture = await startOv3Fixture('room');
  withMoves = await startOv3Fixture('room', { moveRecords: true });
});
test.afterAll(async () => {
  await fixture.close();
  await withMoves.close();
});

const ana = '00000000-0000-4000-8000-0000000000c1';
const ben = '00000000-0000-4000-8000-0000000000c2';
const owners = [
  { user_id: ana, role: 'operator', name: 'Sample Ana' },
  { user_id: ben, role: 'operator', name: 'Sample Ben' },
];
type Can = { setTarget: boolean; changeNextAction: boolean };
type Shape = {
  status?: string;
  role?: string;
  can?: Can;
  publications?: { id: string; mission_id: string; revoked: boolean }[];
  answers?: Record<string, { status: number; json: unknown }[]>;
  moves?: boolean;
};
const read = (status: string, role: string) => ({
  role,
  total: 1,
  owners,
  history: [],
  replies: [
    {
      id: 'r1',
      mission_id: missionId,
      body: 'First sample reply',
      created_at: '2026-11-18T10:00:00Z',
    },
  ],
  missions: [
    {
      id: missionId,
      status,
      version: 3,
      owner_id: ana,
      next_action: 'Call the buyer',
      due_at: '2026-12-05T10:00:00Z',
      updated_at: '2026-11-20T10:00:00Z',
      reason: 'Sample',
      brief: {
        company: 'Sample Company',
        objective: 'Source suppliers',
        market: 'China',
        offer: 'Sample curtain track',
        outcomes: ['Three comparable quotes'],
        attendance: 'No',
      },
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
const stepUp = {
  status: 401,
  json: { error: 'Verify your authenticator again to continue', code: 'STEP_UP_REQUIRED' },
};

async function open(page: Page, shape: Shape = {}, hash = '') {
  const sent: { path: string; body: Record<string, unknown> }[] = [];
  const answers = shape.answers ?? {};
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (path.endsWith('/verify-totp'))
      return route.fulfill({ json: { token: 'sample', user: { id: ana } } });
    if (request.method() === 'POST') {
      sent.push({ path, body: request.postDataJSON() as Record<string, unknown> });
      const queue = answers[path];
      const count = sent.filter((s) => s.path === path).length;
      const answer = queue
        ? queue[Math.min(count, queue.length) - 1]!
        : { status: 201, json: { ok: true } };
      return route.fulfill(answer);
    }
    if (path === '/api/team-work/flags') return route.fulfill({ json: { missionsV2: true } });
    if (path === '/api/team-work/mission')
      return route.fulfill({ json: read(shape.status ?? 'ACTIVE', shape.role ?? 'operator') });
    if (path === '/api/team-assignment/history')
      return route.fulfill({
        json: {
          installed: true,
          can: shape.can ?? { setTarget: false, changeNextAction: false },
          target: { version: 0, targetAt: null },
          targets: [],
          nextActions: [],
          assignments: [],
        },
      });
    // The scoped read the Quotes tab makes is left unanswered here; only the plain delivery list is given.
    if (path === '/api/workspace/delivery' && !url.searchParams.get('action'))
      return route.fulfill({
        json: {
          role: 'operator',
          participants: [],
          owners: [],
          publications: (shape.publications ?? []).map((p) => ({
            ...p,
            copy: { title: 'Sample report', company: 'Sample Company' },
          })),
        },
      });
    if (path === '/api/move/staff') return route.fulfill({ json: { version: 1, moves: [] } });
    return route.fulfill({ status: 404, json: { error: 'Not here' } });
  });
  await page.goto(`${(shape.moves ? withMoves : fixture).origin}/${hash}`);
  await expect(page.getByRole('heading', { name: 'Next step' })).toBeVisible();
  return sent;
}
const card = (page: Page) => page.locator('.mission-next');
const summary = (page: Page) => page.locator('.mission-more > summary');
const stepShapes = (page: Page) =>
  page
    .locator('.mission-desk .mr-stage li[data-shape]')
    .evaluateAll((items) =>
      items.map((li) => [
        li.querySelector('.mr-stage-name')?.textContent,
        li.getAttribute('data-shape'),
      ]),
    );
const tabNames = [
  'Overview',
  'Requirements',
  'Companies',
  'Quotes',
  'Meetings',
  'Delivery',
  'Replies',
  'History',
];

test('OV3-16: the stage bar lists Define, Find, Compare, Visit, Decide, Follow through in that order', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  const names = (await stepShapes(page)).map(([name]) => name);
  expect(names).toEqual(['Define', 'Find', 'Compare', 'Visit', 'Decide', 'Follow through']);
});

// The mapping of HANDOFF section 5: Received or Qualification to Define; Active, Targeting or Outreach to Find;
// Meetings to Visit; Follow-up, Commercial pipeline or Closed to Follow through. The detailed status is the chip.
const mapping: [string, number, string, string][] = [
  ['DRAFT', 1, 'Define', 'Received, waiting for review'],
  ['QUALIFICATION', 1, 'Define', 'Qualifying'],
  ['ACTIVE', 2, 'Find', 'Active'],
  ['TARGETING', 2, 'Find', 'Finding companies'],
  ['OUTREACH', 2, 'Find', 'Introductions'],
  ['MEETINGS', 4, 'Visit', 'Meetings'],
  ['FOLLOW_UP', 6, 'Follow through', 'Follow-up'],
  ['COMMERCIAL_PIPELINE', 6, 'Follow through', 'Commercial follow-through'],
  ['CLOSED', 6, 'Follow through', 'Closed'],
];
for (const [status, n, word, chip] of mapping)
  test(`OV3-17: ${status} reads Step ${n} of 6: ${word} and the detailed status ${chip} beside the bar`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, { status });
    await expect(page.locator('.mr-stage-heading')).toHaveText(`Step ${n} of 6: ${word}`);
    await expect(page.locator('.mission-page-summary .ux-kit-chip')).toContainText(chip);
  });

test('OV3-17: a paused or cancelled mission has no marker and says so beside the bar', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const status of ['ON_HOLD', 'CANCELLED']) {
    await open(page, { status });
    await expect(page.locator('.mr-stage-heading')).toHaveCount(0);
    await expect(page.locator('.mission-desk [aria-current="step"]')).toHaveCount(0);
    await expect(page.locator('.mr-stage-line')).toHaveCount(1);
    await page.unrouteAll();
  }
});

test('OV3-18: Compare stays Not tracked yet with no reviewed report, and Decide is Not tracked yet whatever is there', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, { status: 'MEETINGS' });
  const shapes = Object.fromEntries(await stepShapes(page));
  expect(shapes.Compare).toBe('notTracked');
  expect(shapes.Decide).toBe('notTracked');
  // Shape and word, not colour alone: the step reads "Not tracked yet" to assistive technology and on the page.
  await expect(page.locator('.mission-desk .mr-stage li[data-shape="notTracked"]')).toHaveCount(2);
  await expect(
    page.locator('.mission-desk .mr-stage li[data-shape="notTracked"] .mr-stage-state').first(),
  ).toHaveText('Not tracked yet');
  await expect(
    page.locator('.mission-desk .mr-stage li').filter({ hasText: 'Compare, Not tracked yet' }),
  ).toHaveCount(1);
});

test('OV3-18: a reviewed report that was not withdrawn lights Compare; a withdrawn one does not; Decide stays Not tracked yet', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, {
    status: 'MEETINGS',
    publications: [{ id: 'p1', mission_id: missionId, revoked: false }],
  });
  await expect.poll(async () => Object.fromEntries(await stepShapes(page)).Compare).toBe('done');
  expect(Object.fromEntries(await stepShapes(page)).Decide).toBe('notTracked');
  await page.unrouteAll();
  await open(page, {
    status: 'MEETINGS',
    publications: [
      { id: 'p2', mission_id: missionId, revoked: true },
      { id: 'p3', mission_id: 'another-mission', revoked: false },
    ],
  });
  await page.waitForTimeout(300);
  expect(Object.fromEntries(await stepShapes(page)).Compare).toBe('notTracked');
});

test('OV3-20: the header has no Reply or Assign button and the Next step card holds the one main action', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, { status: 'TARGETING', role: 'owner' });
  await expect(page.locator('.mission-page-summary').getByRole('button')).toHaveCount(0);
  await expect(page.locator('.mission-page-summary').getByRole('link')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Next step' })).toHaveCount(1);
  await expect(card(page).locator('.primary-link')).toHaveText('Begin Introductions');
  await expect(page.locator('.mission-page .primary-link:visible')).toHaveCount(1);
});

test('OV3-20: More Actions holds Change Owner and Next Action and not the three items it replaces; the stage and role items stay', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, {
    status: 'TARGETING',
    role: 'owner',
    can: { setTarget: true, changeNextAction: true },
    moves: true,
  });
  await summary(page).click();
  const names = await card(page).locator('.mission-actions button').allTextContents();
  expect(names).toEqual([
    'Change Owner and Next Action',
    'Pause Mission',
    'Cancel Mission',
    'Assign Route',
    'Reply to the Customer',
    "Set the Customer's Next Move",
  ]);
  for (const gone of ['Update Mission Details', 'Set Commitment', 'Change Next Action'])
    expect(names).not.toContain(gone);
  // The stage step is the primary button, outside the menu.
  await expect(card(page).locator('.primary-link')).toHaveText('Begin Introductions');
});

test('OV3-20: a draft has no Pause Mission, a paused mission offers Resume Mission and an operator has no Assign Route (unchanged)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, { status: 'DRAFT', role: 'operator' });
  await summary(page).click();
  const draft = await card(page).locator('.mission-actions button').allTextContents();
  expect(draft).toEqual([
    'Change Owner and Next Action',
    'Cancel Mission',
    'Reply to the Customer',
  ]);
  await page.unrouteAll();
  await open(page, { status: 'ON_HOLD', role: 'owner' });
  await expect(card(page).locator('.primary-link')).toHaveText('Resume Mission');
});

async function openDialog(page: Page) {
  await summary(page).click();
  await card(page).getByRole('button', { name: 'Change Owner and Next Action' }).click();
  const dialog = page.getByRole('dialog', { name: 'Change Owner and Next Action' });
  await expect(dialog).toBeVisible();
  return dialog;
}

test('OV3-21: the dialog asks for owner, next action, a required due date in Dhaka time and a reason, in that order', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, { role: 'operator' });
  const dialog = await openDialog(page);
  const labels = await dialog
    .locator('form > .field > :is(select, input, textarea), form input[type="datetime-local"]')
    .evaluateAll((fields) =>
      fields.map(
        (f) =>
          (f.closest('label') ?? document.querySelector(`label[for="${f.id}"]`))?.textContent ?? '',
      ),
    );
  expect(labels[0]).toContain('Assigned owner');
  expect(labels[1]).toContain('Next action');
  expect(labels[2]).toContain('Due at');
  expect(labels[2]).toContain('required');
  expect(labels[3]).toContain('Reason for change');
  await expect(dialog).toContainText('Time zone: Dhaka, UTC+6');
  await expect(dialog.getByRole('button', { name: 'Save Changes' })).toHaveCount(1);
  await expect(dialog.locator('.primary-link')).toHaveCount(1);
  // No commitment group for a person the server did not allow to set one.
  await expect(dialog.getByText('Commitment', { exact: true })).toHaveCount(0);
});

test('OV3-21: the hand-over hint shows only when the owner changes', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  const dialog = await openDialog(page);
  const hint = dialog.getByText('This note is kept as the hand-over note for them.');
  await expect(hint).toHaveCount(0);
  await dialog.getByRole('combobox', { name: 'Assigned owner' }).selectOption(ben);
  await expect(hint).toBeVisible();
  await dialog.getByRole('combobox', { name: 'Assigned owner' }).selectOption(ana);
  await expect(hint).toHaveCount(0);
});

test('OV3-21: a changed owner goes to the mission command with the reason, and the page says what was saved', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const sent = await open(page);
  const dialog = await openDialog(page);
  await dialog.getByRole('combobox', { name: 'Assigned owner' }).selectOption(ben);
  await dialog.getByLabel('Reason for change').fill('Ben knows this buyer');
  await dialog.getByRole('button', { name: 'Save Changes' }).click();
  await expect(dialog).toBeHidden();
  expect(sent).toHaveLength(1);
  expect(sent[0]!.path).toBe('/api/workspace/mission');
  expect(sent[0]!.body).toMatchObject({
    id: missionId,
    version: 3,
    action: 'assign',
    ownerId: ben,
    nextAction: 'Call the buyer',
    reason: 'Ben knows this buyer',
  });
  await expect(
    page.getByRole('status').filter({ hasText: 'Owner and Next Action saved.' }),
  ).toContainText('owner');
  // Focus returns to the control that holds the menu.
  await expect(summary(page)).toBeFocused();
});

test('OV3-21: only a changed next action or due date goes to the next-action command, once, with Dhaka wall time', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const sent = await open(page, { can: { setTarget: false, changeNextAction: true } });
  const dialog = await openDialog(page);
  await dialog.getByLabel('Next action', { exact: true }).fill('Send the sample list');
  await dialog.getByLabel('Due at').fill('2026-12-10T10:00');
  await dialog.getByLabel('Reason for change').fill('The buyer asked for the list');
  await dialog.getByRole('button', { name: 'Save Changes' }).click();
  await expect(dialog).toBeHidden();
  expect(sent.map((s) => s.path)).toEqual(['/api/team-assignment/next-action']);
  expect(sent[0]!.body).toMatchObject({
    missionId,
    expectedVersion: 3,
    nextAction: 'Send the sample list',
    dueAt: '2026-12-10T04:00:00.000Z',
    reason: 'The buyer asked for the list',
  });
});

test('OV3-21: the reason and the next action are asked for in words and nothing is sent until they fit', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const sent = await open(page);
  const dialog = await openDialog(page);
  await dialog.getByLabel('Next action', { exact: true }).fill('Ok');
  await dialog.getByRole('button', { name: 'Save Changes' }).click();
  await expect(dialog.getByRole('alert')).toContainText(
    'Write the next action in 3 to 300 characters.',
  );
  await dialog.getByLabel('Next action', { exact: true }).fill('Send the sample list');
  await dialog.getByRole('button', { name: 'Save Changes' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Write a reason of at least 3 characters.');
  await dialog.getByLabel('Due at').fill('');
  await dialog.getByLabel('Reason for change').fill('Reason given');
  await dialog.getByRole('button', { name: 'Save Changes' }).click();
  await expect(dialog.getByText('Choose the due date.')).toBeVisible();
  expect(sent).toHaveLength(0);
});

test('OV3-21: a saved owner with a refused commitment says what saved and what did not, and keeps what was typed', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const sent = await open(page, {
    role: 'owner',
    can: { setTarget: true, changeNextAction: true },
    answers: {
      '/api/team-assignment/target': [
        { status: 422, json: { error: 'A commitment must be in the future.' } },
      ],
    },
  });
  const dialog = await openDialog(page);
  await dialog.getByRole('combobox', { name: 'Assigned owner' }).selectOption(ben);
  await dialog.getByText('Commitment', { exact: true }).click();
  await dialog.getByLabel(/Commitment time/).fill('2027-01-10T10:00');
  await dialog.getByLabel('Reason for change').fill('Hand over to Ben and commit to a date');
  await dialog.getByRole('button', { name: 'Save Changes' }).click();
  const line = dialog.getByRole('alert');
  await expect(line).toContainText('Owner and next action saved.');
  await expect(line).toContainText('Commitment not saved: A commitment must be in the future.');
  expect(sent.map((s) => s.path)).toEqual([
    '/api/workspace/mission',
    '/api/team-assignment/target',
  ]);
  await expect(dialog.getByLabel('Reason for change')).toHaveValue(
    'Hand over to Ben and commit to a date',
  );
  await expect(dialog.getByLabel(/Commitment time/)).toHaveValue('2027-01-10T10:00');
});

test('OV3-21: a person who may only change the next action sees only that group, and says so on a closed mission', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, { status: 'CLOSED', can: { setTarget: false, changeNextAction: true } });
  const dialog = await openDialog(page);
  await expect(dialog.getByRole('combobox', { name: 'Assigned owner' })).toHaveCount(0);
  await expect(dialog.getByText('Market and Target Profile')).toHaveCount(0);
  await expect(dialog.getByText('Commitment', { exact: true })).toHaveCount(0);
  await expect(dialog.getByLabel('Next action', { exact: true })).toBeVisible();
  await page.unrouteAll();
  // A person with no usable group has no item for it.
  await open(page, { status: 'CLOSED', can: { setTarget: false, changeNextAction: false } });
  await summary(page).click();
  await expect(
    card(page).getByRole('button', { name: 'Change Owner and Next Action' }),
  ).toHaveCount(0);
});

test('OV3-22: all eight tabs share one compact header: the stage bar, the Next step button and More Actions', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, { status: 'TARGETING', role: 'owner' });
  for (const name of tabNames) {
    await page.getByRole('tab', { name, exact: true }).click();
    await expect(page.getByRole('tab', { name, exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.locator('.mission-desk .mr-stage-heading'), name).toHaveText(
      'Step 2 of 6: Find',
    );
    await expect(page.locator('.mission-desk .mr-stage li[data-shape]'), name).toHaveCount(6);
    await expect(card(page).locator('.primary-link'), name).toHaveText('Begin Introductions');
    await expect(summary(page), name).toBeVisible();
    // What the customer sees and the lead sentence belong to Overview alone, and are drawn once.
    await expect(page.locator('.mission-customer'), name).toHaveCount(name === 'Overview' ? 1 : 0);
    await expect(
      page.getByText('When the shortlist is ready, begin introductions.'),
      name,
    ).toHaveCount(name === 'Overview' ? 1 : 0);
    // The Done and Later lines and the fold are not shown on the compact tabs.
    if (name !== 'Overview')
      await expect(page.locator('.mission-desk .mr-stage-lines'), name).toBeHidden();
  }
});

test('OV3-22: the compact header is one stage bar above one row on a phone too, and the page never scrolls sideways', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, { status: 'TARGETING', role: 'owner' });
  await page.getByRole('tab', { name: 'History', exact: true }).click();
  await expect(page.locator('.mission-desk .mr-stage-heading')).toBeVisible();
  await expect(card(page).locator('.primary-link')).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
});

test('OV3-22: Replies shows the receipt replies and the Moves form with an 80 character counter, and new Moves replace open ones', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const sent = await open(page, { role: 'owner', moves: true }, '#replies');
  const moves = page.getByRole('region', { name: 'Moves for this request' });
  await expect(page.getByText('First sample reply')).toBeVisible();
  await expect(moves).toBeVisible();
  await expect(moves.getByRole('combobox', { name: 'Verb' }).locator('option')).toHaveText([
    'Read',
    'Answer',
    'Add',
    'Confirm',
    'Choose',
    'Send',
  ]);
  const what = moves.getByLabel('What, in a few words');
  await expect(moves.getByText('0 of 80 characters')).toBeVisible();
  await what.fill('the packing list');
  await expect(moves.getByText('16 of 80 characters')).toBeVisible();
  await expect(what).toHaveAttribute('aria-describedby', /.+/);
  await expect(moves.getByLabel('Who holds it')).toBeVisible();
  await expect(moves.getByLabel('Real due date (optional)')).toBeVisible();
  await expect(moves).toContainText('Setting new Moves replaces the open ones');
  await expect(moves).toContainText('Every earlier Move stays in the history');
  // One primary button on the page: the Next step button. The Moves button is the quiet one.
  await expect(page.locator('.mission-page .primary-link:visible')).toHaveCount(1);
  await moves.getByRole('button', { name: 'Set These Moves' }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]!.path).toBe('/api/move/staff');
  expect(sent[0]!.body).toMatchObject({
    action: 'set',
    missionId,
    moves: [{ verb: 'Add', object: 'the packing list', holder: 'customer', dueOn: null }],
  });
});

test('OV3-22: without Move records the Replies tab has no Moves form', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, { role: 'owner' }, '#replies');
  await expect(page.getByText('Write to the customer')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Moves for this request' })).toHaveCount(0);
});

test('OV3-23: sending a reply asks for the authenticator code in place, sends it again after, and never moves the stage', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const sent = await open(
    page,
    {
      role: 'owner',
      answers: { '/api/workspace/mission-reply': [stepUp, { status: 201, json: { ok: true } }] },
    },
    '#replies',
  );
  await page.getByLabel('Your reply to the customer').fill('Thank you, we are on it.');
  await expect(
    page.getByText('Sending a reply does not change the stage. A sent reply cannot be recalled.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Send Reply' }).click();
  const check = page.getByRole('dialog', { name: 'Confirm it is you' });
  await expect(check).toBeVisible();
  await check.getByLabel('Six-digit code').fill('123456');
  await check.getByRole('button', { name: /confirm|verify|continue/i }).click();
  await expect(page.getByText('Reply posted.')).toBeVisible();
  // The same reply was sent twice (refused, then accepted) and no mission command ever left.
  expect(sent.map((s) => s.path)).toEqual([
    '/api/workspace/mission-reply',
    '/api/workspace/mission-reply',
  ]);
  expect(sent[0]!.body.replyId).toBe(sent[1]!.body.replyId);
  await expect(page.locator('.mr-stage-heading')).toHaveText('Step 2 of 6: Find');
  // No way to take it back.
  await expect(page.getByRole('button', { name: /undo|unsend|recall|delete|edit/i })).toHaveCount(
    0,
  );
});

test('OV3-24: History has no edit or delete control', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, { role: 'owner' }, '#history');
  const panel = page.getByRole('tabpanel');
  await expect(panel.getByRole('heading', { name: 'History' })).toBeVisible();
  await expect(panel.getByRole('button')).toHaveCount(0);
  await expect(panel.getByRole('link', { name: /edit|delete|remove/i })).toHaveCount(0);
  await expect(panel.locator('input, textarea, select')).toHaveCount(0);
});

for (const width of [390, 1440])
  test(`OV3-32: the room has 44 px targets, one primary action and no axe violation at ${width}, overview and a compact tab`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, { status: 'TARGETING', role: 'owner', moves: true });
    for (const tab of ['Overview', 'Replies']) {
      await page.getByRole('tab', { name: tab, exact: true }).click();
      const small = await page.evaluate(() =>
        Array.from(
          document.querySelectorAll(
            '.mission-next button, .mission-next summary, .mission-tabs [role="tab"], .mission-crumb a',
          ),
        )
          .filter((e) => (e as HTMLElement).offsetParent !== null)
          .filter((e) => e.getBoundingClientRect().height < 43.99)
          .map((e) => `${e.tagName}.${e.className} ${e.getBoundingClientRect().height}`),
      );
      expect(small, `targets under 44 px on ${tab}`).toEqual([]);
      await expect(page.locator('.mission-page .primary-link:visible'), tab).toHaveCount(1);
      const violations = (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`);
      expect(violations, `axe on ${tab} at ${width}`).toEqual([]);
    }
  });
