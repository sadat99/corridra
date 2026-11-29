import { afterEach, describe, expect, test, vi } from 'vitest';
import { canOpenInbox } from '../../apps/web/lib/ux/team-inbox';
import {
  companyLinksOffered,
  paidServicesOffered,
} from '../../apps/web/app/operator/inbox/inbox-offers';
import {
  inboxTabOrder,
  splitInboxTabs,
  type InboxOffers,
} from '../../apps/web/app/operator/inbox/inbox-tabs';

// Option D lane 3, PR 1: the Inbox gets Paid services and Company link requests after its four lists. These tests
// pin the order, what makes a tab absent, and the two routes the tabs rely on (a refused session gets no body).
// Who may read inside the database is proved by customer-service-requests.test.ts and
// customer-organisation-links.test.ts against real roles; here the routes are checked at the door.
const all: InboxOffers = {
  problemReports: true,
  programmeApplications: true,
  helpers: true,
  paidServices: true,
  companyLinks: true,
};

describe('Inbox tab order', () => {
  test('the Inbox orders Problem reports, Erasure, Applications, Helper interest, Paid services, Company link requests', () => {
    expect(inboxTabOrder(all)).toEqual([
      'reports',
      'erasure',
      'applications',
      'helpers',
      'services',
      'links',
    ]);
  });

  test('a list that is not offered leaves out only its own tab and the order of the rest holds', () => {
    expect(inboxTabOrder({ ...all, paidServices: false })).toEqual([
      'reports',
      'erasure',
      'applications',
      'helpers',
      'links',
    ]);
    expect(inboxTabOrder({ ...all, companyLinks: false, helpers: false })).toEqual([
      'reports',
      'erasure',
      'applications',
      'services',
    ]);
    expect(
      inboxTabOrder({
        problemReports: false,
        programmeApplications: false,
        helpers: false,
        paidServices: false,
        companyLinks: false,
      }),
    ).toEqual(['erasure']);
  });
});

describe('Inbox layout budget', () => {
  test('with six queues the first four show in order and Paid services and Company link requests sit under More', () => {
    expect(splitInboxTabs(inboxTabOrder(all))).toEqual({
      visible: ['reports', 'erasure', 'applications', 'helpers'],
      more: ['services', 'links'],
    });
  });

  test('five queues or fewer each keep a tab and there is no More', () => {
    expect(splitInboxTabs(inboxTabOrder({ ...all, helpers: false }))).toEqual({
      visible: ['reports', 'erasure', 'applications', 'services', 'links'],
      more: [],
    });
    expect(
      splitInboxTabs(inboxTabOrder({ ...all, paidServices: false, companyLinks: false })),
    ).toEqual({
      visible: ['reports', 'erasure', 'applications', 'helpers'],
      more: [],
    });
  });
});

describe('Inbox offers follow the switches each route checks first', () => {
  afterEach(() => vi.unstubAllEnvs());
  const on = () => {
    vi.stubEnv('DATA_ENVIRONMENT', 'synthetic');
    vi.stubEnv('CORRIDRA_CUSTOMER_WORKSPACES_ENABLED', 'true');
    vi.stubEnv('CORRIDRA_DELIVERY_ENABLED', 'true');
  };

  test('a switch off or delivery off removes only its tab', () => {
    on();
    vi.stubEnv('CORRIDRA_CUSTOMER_SERVICE_REQUESTS_ENABLED', 'true');
    vi.stubEnv('CORRIDRA_CUSTOMER_ORGANISATION_LINKS_ENABLED', 'false');
    expect(paidServicesOffered()).toBe(true);
    expect(companyLinksOffered()).toBe(false);
    vi.stubEnv('CORRIDRA_CUSTOMER_ORGANISATION_LINKS_ENABLED', 'true');
    vi.stubEnv('CORRIDRA_CUSTOMER_SERVICE_REQUESTS_ENABLED', 'false');
    expect(paidServicesOffered()).toBe(false);
    expect(companyLinksOffered()).toBe(true);
    vi.stubEnv('CORRIDRA_CUSTOMER_SERVICE_REQUESTS_ENABLED', 'true');
    vi.stubEnv('CORRIDRA_DELIVERY_ENABLED', 'false');
    expect(paidServicesOffered()).toBe(false);
    expect(companyLinksOffered()).toBe(false);
  });

  test('nothing is offered when the service switches are absent', () => {
    vi.stubEnv('CORRIDRA_DELIVERY_ENABLED', 'true');
    vi.stubEnv('CORRIDRA_CUSTOMER_SERVICE_REQUESTS_ENABLED', '');
    vi.stubEnv('CORRIDRA_CUSTOMER_ORGANISATION_LINKS_ENABLED', '');
    expect(paidServicesOffered()).toBe(false);
    expect(companyLinksOffered()).toBe(false);
  });
});

describe('Inbox page gate', () => {
  test('only owner and admin open the Inbox, so no tab component is drawn for anyone else', () => {
    expect(canOpenInbox('owner')).toBe(true);
    expect(canOpenInbox('admin')).toBe(true);
    for (const role of ['operator', 'reviewer', 'viewer', 'contributor', 'customer', '', null])
      expect(canOpenInbox(role)).toBe(false);
  });
});

const allowed = new Set(['owner-token', 'admin-token']);
const reviewerMay = new Set(['owner-token', 'admin-token', 'reviewer-token']);
vi.mock('../../apps/web/lib/foundations', () => ({
  foundations: () => ({
    ready: Promise.resolve(),
    config: { APP_ORIGIN: 'https://corridra.example.invalid' },
    provider: {
      getSession: async (headers: Headers) => {
        const token = headers.get('x-test-token');
        return token ? { token } : null;
      },
    },
    customerServiceStaff: {
      list: async (ctx: { token: string }) => {
        if (!allowed.has(ctx.token)) throw Object.assign(new Error('denied'), { code: '42501' });
        return { requests: [] };
      },
    },
    staffOrganisationLinks: {
      queue: async (ctx: { token: string }) => {
        if (!reviewerMay.has(ctx.token))
          throw Object.assign(new Error('denied'), { code: '42501' });
        return { scope: 'open', items: [], nextAfter: null };
      },
    },
  }),
}));

// Guard: passes on the code before this change too. It pins the refusal the tabs rely on.
describe('the two routes refuse a session that is not allowed and send no body', () => {
  const tenant = '11111111-1111-4111-8111-111111111111';
  const ask = (path: string, token: string | null) =>
    new Request(`https://corridra.example.invalid/api/workspace/${path}?tenant=${tenant}`, {
      headers: token ? { 'x-test-token': token } : {},
    });

  afterEach(() => vi.unstubAllEnvs());
  const on = () => {
    vi.stubEnv('DATA_ENVIRONMENT', 'synthetic');
    vi.stubEnv('CORRIDRA_CUSTOMER_WORKSPACES_ENABLED', 'true');
    vi.stubEnv('CORRIDRA_DELIVERY_ENABLED', 'true');
    vi.stubEnv('CORRIDRA_CUSTOMER_SERVICE_REQUESTS_ENABLED', 'true');
    vi.stubEnv('CORRIDRA_CUSTOMER_ORGANISATION_LINKS_ENABLED', 'true');
  };

  test('operator, reviewer, viewer, contributor and customer sessions get 403 from customer-service-requests; no session gets 401', async () => {
    const route = await import('../../apps/web/app/api/workspace/customer-service-requests/route');
    on();
    const ok = await route.GET(ask('customer-service-requests', 'owner-token'));
    // The route must reach the service for an allowed session, so a route that refuses everything cannot pass.
    expect(ok.status).toBe(200);
    for (const token of [
      'operator-token',
      'reviewer-token',
      'viewer-token',
      'contributor-token',
      'customer-token',
    ]) {
      const r = await route.GET(ask('customer-service-requests', token));
      expect(r.status).toBe(403);
      expect(await r.text()).not.toContain('requests');
    }
    expect((await route.GET(ask('customer-service-requests', null))).status).toBe(401);
  });

  test('operator, viewer, contributor and customer sessions get 403 from customer-organisation-links; a reviewer is let through', async () => {
    const route =
      await import('../../apps/web/app/api/workspace/customer-organisation-links/route');
    on();
    const ok = await route.GET(ask('customer-organisation-links', 'reviewer-token'));
    expect(ok.status).toBe(200);
    for (const token of ['operator-token', 'viewer-token', 'contributor-token', 'customer-token']) {
      const r = await route.GET(ask('customer-organisation-links', token));
      expect(r.status).toBe(403);
      expect(await r.text()).not.toContain('items');
    }
    expect((await route.GET(ask('customer-organisation-links', null))).status).toBe(401);
  });
});
