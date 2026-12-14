import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { retiredAddressTarget } from '../../apps/web/lib/ux/retired-addresses';
import { reservedOperatorSegments } from '../../apps/web/lib/operator-urls';

// ADR-099: the Business list, All Tools and View As stopped being pages. Every old address still resolves: the proxy
// sends it to Business, Money, keeping the chosen workspace, so no bookmark, link or sign-in return is a 404.
const web = createRequire(resolve('apps/web/package.json'));
const workspace = '123e4567-e89b-42d3-a456-426614174000';
const old = [
  '/operator/business',
  '/operator/all-tools',
  '/operator/view-as',
  '/operator/view-as/customer',
  '/operator/view-as/owner',
  '/operator/business/',
];

describe('every retired address resolves to Business, Money', () => {
  test.each(old)('%s leads to Money, with section addresses on and off', (path) => {
    expect(retiredAddressTarget(path, null, true)).toBe('/operator/commercial');
    expect(retiredAddressTarget(path, null, false)).toBe('/operator#workspace-commercial');
  });
  test.each(old)('%s keeps the chosen workspace', (path) => {
    expect(retiredAddressTarget(path, workspace, true)).toBe(
      `/operator/commercial?workspace=${workspace}`,
    );
    expect(retiredAddressTarget(path, workspace, false)).toBe(
      `/operator?workspace=${workspace}#workspace-commercial`,
    );
  });
  test('a workspace that is not an id is dropped, and the target is always one of two fixed forms', () => {
    for (const value of ['', 'x', '//evil.example', 'https://evil.example', '../x'])
      expect(retiredAddressTarget('/operator/all-tools', value, true)).toBe('/operator/commercial');
  });
  test('the three words stay reserved, so a section word can never take them', () => {
    for (const word of ['business', 'all-tools', 'view-as'])
      expect([...reservedOperatorSegments]).toContain(word);
  });
});

describe('every other address is left alone', () => {
  test.each([
    '/operator',
    '/operator/missions',
    '/operator/commercial',
    '/operator/businesses',
    '/operator/business-plan',
    '/operator/all-tools-extra',
    '/operator/view-as-extra',
    '/operator/authenticator',
    '/account/all-tools',
    '/account',
    '/',
  ])('%s is not redirected', (path) => {
    expect(retiredAddressTarget(path, workspace, true)).toBeNull();
  });
  test('the customer All Tools page is untouched', () => {
    expect(retiredAddressTarget('/account/all-tools', null, true)).toBeNull();
  });
});

describe('the proxy', () => {
  afterEach(() => vi.unstubAllEnvs());
  async function run(url: string, method = 'GET') {
    const { NextRequest } = web('next/server') as {
      NextRequest: new (url: string, init?: { method?: string }) => unknown;
    };
    const { proxy } = await import('../../apps/web/proxy');
    return proxy(new NextRequest(url, { method }) as never);
  }
  test.each(old)('%s redirects and never answers 404', async (path) => {
    vi.stubEnv('CORRIDRA_UX_OPERATOR_URLS', 'true');
    const response = await run('https://corridra.test' + path + `?workspace=${workspace}`);
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe(
      `https://corridra.test/operator/commercial?workspace=${workspace}`,
    );
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
  test('with section addresses off the redirect is the # address of Money', async () => {
    vi.stubEnv('CORRIDRA_UX_OPERATOR_URLS', 'false');
    const response = await run('https://corridra.test/operator/all-tools');
    expect(response.headers.get('location')).toBe(
      'https://corridra.test/operator#workspace-commercial',
    );
  });
  test('a POST to the old preview path is no longer refused with 405: it is sent to the page by a GET (303)', async () => {
    const response = await run('https://corridra.test/operator/view-as/customer', 'POST');
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toContain('/operator');
    expect(response.headers.get('allow')).toBeNull();
  });
  test('a page that is still a page passes through', async () => {
    const response = await run('https://corridra.test/operator/missions');
    expect(response.headers.get('location')).toBeNull();
  });
});
