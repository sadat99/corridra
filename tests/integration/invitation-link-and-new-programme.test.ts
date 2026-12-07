import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const state = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('../../apps/web/lib/foundations', () => ({ foundations: vi.fn() }));
vi.mock('../../packages/auth/src/customer-auth-mail', () => ({
  readAuthMailConfig: () => ({
    from: 'Corridra <mail@example.test>',
    apiKey: 'local-mail-fixture',
  }),
  sendWithResend: state.send,
}));
vi.mock('../../packages/auth/src/mission-mail', () => ({
  missionMailApplicationEnabled: () => true,
}));
import { notifyParticipantInvitation } from '../../apps/web/lib/notify';
import { accountAccessPath, accountReturnTo, joinPath } from '../../apps/web/lib/account-return';
import {
  chooseProgramme,
  isChosenLoading,
  type ChoiceInput,
} from '../../apps/web/app/account/delegations/choose-programme';
const source = (path: string) => readFileSync(resolve(path), 'utf8');
beforeEach(() => {
  vi.clearAllMocks();
  state.send.mockResolvedValue(undefined);
  vi.stubEnv('CORRIDRA_NOTIFICATIONS_V2', 'true');
  vi.stubEnv('APP_ORIGIN', 'https://app.example.test');
});
afterEach(() => vi.unstubAllEnvs());

test('the invitation email links to the code box and never carries the code in the link', async () => {
  const token = 'b'.repeat(43);
  await notifyParticipantInvitation({
    id: '00000000-0000-4000-8000-000000000002',
    recipientEmail: 'participant@example.test',
    token,
  });
  const { message } = state.send.mock.calls[0][0];
  expect(message.text).toContain('https://app.example.test/account/delegations?join=1');
  for (const link of message.text.match(/https:\/\/\S+/g) ?? []) expect(link).not.toContain(token);
  expect(message.html).not.toMatch(new RegExp(`href="[^"]*${token}`));
  expect(message.text).toContain(token);
});

test('sign-in and email verification keep the join page, and only that page and a valid apply address', () => {
  expect(joinPath).toBe('/account/delegations?join=1');
  expect(accountReturnTo(joinPath)).toBe(joinPath);
  expect(accountAccessPath('/signin', joinPath)).toBe(
    '/signin?returnTo=%2Faccount%2Fdelegations%3Fjoin%3D1',
  );
  expect(accountAccessPath('/verify-email', joinPath)).toContain('returnTo=');
  const apply = '/account/delegations?apply=dhaka-buyers-a1b2c3d4e5';
  expect(accountReturnTo(apply)).toBe(apply);
  for (const bad of [
    '/account/delegations?join=2',
    '/account/delegations?join=1&x=1',
    '/account/delegations?join=1#x',
    '/account/delegations?apply=',
    '/account/delegations?apply=short',
    '/account/delegations?apply=https://evil.example/x',
    '/account/delegations',
  ])
    expect(accountReturnTo(bad)).toBe('/account');
});

test('the join page sends a signed-out person to sign in and back to the same address', () => {
  const page = source('apps/web/app/account/delegations/page.tsx');
  expect(page).toContain('redirect(`/signin?next=${encodeURIComponent(back)}`)');
  expect(page).toContain("accountAccessPath('/verify-email', back)");
  expect(page).toContain('? joinPath');
  const hub = source('apps/web/app/account/delegation-hub/page.tsx');
  expect(hub).toContain("'/account/delegations?join=1' : undefined");
});

const base: ChoiceInput = {
  chosenId: null,
  allIds: ['old'],
  visibleIds: ['old'],
  status: 'ready',
  hasMorePages: false,
  justPublished: null,
};
test('the first programme is not shown while the chosen one is still loading', () => {
  expect(chooseProgramme(base)).toBe('old');
  expect(chooseProgramme({ ...base, chosenId: 'old' })).toBe('old');
  const waiting = { ...base, chosenId: 'new', justPublished: 'new' };
  expect(isChosenLoading(waiting)).toBe(true);
  expect(chooseProgramme(waiting)).toBeUndefined();
  expect(chooseProgramme({ ...base, chosenId: 'new', status: 'loading' })).toBeUndefined();
  expect(chooseProgramme({ ...base, chosenId: 'new', hasMorePages: true })).toBeUndefined();
});
test('a new programme becomes the chosen room as soon as it is in the list', () => {
  const arrived = { ...base, chosenId: 'new', allIds: ['new', 'old'], visibleIds: ['new', 'old'] };
  expect(chooseProgramme({ ...arrived, justPublished: 'new' })).toBe('new');
});
test('a programme that is truly absent keeps the earlier behaviour once loading has finished', () => {
  const absent = { ...base, chosenId: 'gone' };
  expect(isChosenLoading(absent)).toBe(false);
  expect(chooseProgramme(absent)).toBe('old');
  expect(source('apps/web/app/account/delegations/customer-programmes.tsx')).toContain(
    'That programme is not in this workspace.',
  );
});
test('publishing keeps the new programme chosen and opens its own Participants view', () => {
  const room = source('apps/web/app/account/delegations/customer-programmes.tsx');
  expect(room).toContain('setJustPublished(id);');
  expect(room).toContain('setRoomLens((last) => ({ programmeId: id, key, turn:');
  expect(room).toContain('setChosenId(id);');
});
