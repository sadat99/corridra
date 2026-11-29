import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { stageMarkFixture, type StageMarkFixture } from './mission-stage-marks-support';
import { migrateMissionStageMarks } from '../../packages/db/src/mission-stage-mark-migrate';
import type { DatabaseClient, DatabasePool } from '../../packages/db/src/index';

// ADR-097 A6 and A7 through the real route handlers, with the real services on a real database (only the composition
// root is replaced). A6: the one request detail route gains `stages` only when the module is installed and the request is
// available, and answers exactly as before otherwise, even when the stage read fails; lists never ask. A7: the team route
// checks session, ids, origin, the fresh authenticator check and the role, is never cached and carries a request id.
const origin = 'https://app.corridra.test';
let s: StageMarkFixture;
let signedIn: { token: string } | null = null;
let subject = '';
vi.mock('../../apps/web/lib/foundations', () => ({
  foundations: () => ({
    ready: Promise.resolve(),
    config: { APP_ORIGIN: origin },
    provider: { getSession: async () => signedIn },
    missionStageMarks: s.marks,
    customerRequestDetails: s.details(subject),
  }),
}));
const marksRoute = async () => await import('../../apps/web/app/api/mission-stage-marks/route');
const detailRoute = async () =>
  await import('../../apps/web/app/api/customer-requests/[requestId]/route');

const get = (query: string) =>
  new Request(`${origin}/api/mission-stage-marks?${query}`, { method: 'GET' });
const post = (query: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${origin}/api/mission-stage-marks?${query}`, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
const markBody = (missionId: string, mark: string, expectedVersion: number) => ({
  missionId,
  stage: 'visit',
  mark,
  reason: s.reason,
  expectedVersion,
  commandId: randomUUID(),
});
const as = (who: { token: string }) => {
  signedIn = { token: who.token };
};
const tenantQuery = () => `tenant=${s.intakeTenantId}`;
const privateHeaders = (response: Response) => {
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(response.headers.get('X-Corridra-Request-ID')).toMatch(/^[0-9a-f-]{36}$/);
};
const detailJson = async (requestId: string) => {
  const { GET } = await detailRoute();
  const response = await GET(new Request(`${origin}/api/customer-requests/${requestId}`), {
    params: Promise.resolve({ requestId }),
  });
  expect(response.status).toBe(200);
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  return await response.json();
};

beforeAll(async () => {
  s = await stageMarkFixture({ install: false });
  vi.stubEnv('CORRIDRA_CUSTOMER_REQUESTS_ENABLED', 'true');
  vi.stubEnv('CORRIDRA_CUSTOMER_REQUEST_DETAILS_ENABLED', 'true');
}, 240000);
beforeEach(async () => {
  await s.freshChecks();
  as(s.users.operator);
});
afterAll(async () => {
  await s?.f.close();
  vi.unstubAllEnvs();
});

describe('A6 and A7 before the module is installed', () => {
  test('the request detail route answers exactly what detail() answers, with no stages key', async () => {
    const r = await s.customerRequest();
    subject = r.author;
    const json = await detailJson(r.requestId);
    expect(json).not.toHaveProperty('stages');
    expect(json).toEqual(JSON.parse(JSON.stringify(await s.details(r.author).detail(r.requestId))));
  });

  test('the team route reads installed false and refuses a mark with 503', async () => {
    const id = await s.mission();
    const { GET, POST } = await marksRoute();
    const read = await GET(get(`${tenantQuery()}&mission=${id}`));
    expect(read.status).toBe(200);
    privateHeaders(read);
    expect(await read.json()).toEqual({ installed: false });
    const write = await POST(post(tenantQuery(), markBody(id, 'not_needed', 0)));
    expect(write.status).toBe(503);
    privateHeaders(write);
    expect(await write.json()).toEqual({ error: 'Stage marks are unavailable' });
  });
});

describe('A7 the team route once installed', () => {
  beforeAll(async () => {
    await migrateMissionStageMarks(s.f.owner);
  });

  test('an operator marks Visit not needed and reads the current mark and its history', async () => {
    const id = await s.mission();
    const { GET, POST } = await marksRoute();
    const write = await POST(post(tenantQuery(), markBody(id, 'not_needed', 0)));
    expect(write.status).toBe(200);
    privateHeaders(write);
    expect(await write.json()).toMatchObject({ replayed: false, mark: 'not_needed', version: 1 });
    as(s.users.viewer);
    const read = await GET(get(`${tenantQuery()}&mission=${id}`));
    expect(read.status).toBe(200);
    const state = await read.json();
    expect(state).toMatchObject({ installed: true, current: { mark: 'not_needed', version: 1 } });
    expect(state.history).toEqual([
      expect.objectContaining({ reason: s.reason, createdBy: s.users.operator.id, version: 1 }),
    ]);
  });

  test('needs a signed-in session, and ids for the workspace and the mission', async () => {
    const id = await s.mission();
    const { GET, POST } = await marksRoute();
    signedIn = null;
    const anonymous = await GET(get(`${tenantQuery()}&mission=${id}`));
    expect(anonymous.status).toBe(401);
    privateHeaders(anonymous);
    expect((await POST(post(tenantQuery(), markBody(id, 'not_needed', 0)))).status).toBe(401);
    as(s.users.operator);
    for (const query of [`tenant=x&mission=${id}`, tenantQuery(), `${tenantQuery()}&mission=1`])
      expect((await GET(get(query))).status).toBe(400);
    expect((await POST(post('tenant=x', markBody(id, 'not_needed', 0)))).status).toBe(400);
    expect(
      (await POST(post(tenantQuery(), { ...markBody(id, 'not_needed', 0), missionId: 'x' })))
        .status,
    ).toBe(400);
    expect(
      (await POST(post(tenantQuery(), { ...markBody(id, 'not_needed', 0), extra: 1 }))).status,
    ).toBe(400);
    expect(
      (await POST(post(tenantQuery(), { ...markBody(id, 'not_needed', 0), reason: 'short' })))
        .status,
    ).toBe(400);
  });

  test('refuses another origin and a body that is not JSON, writing nothing', async () => {
    const id = await s.mission();
    const { POST } = await marksRoute();
    const foreign = await POST(
      post(tenantQuery(), markBody(id, 'not_needed', 0), { origin: 'https://evil.test' }),
    );
    expect(foreign.status).toBe(403);
    privateHeaders(foreign);
    expect(
      (
        await POST(
          post(tenantQuery(), markBody(id, 'not_needed', 0), { 'content-type': 'text/plain' }),
        )
      ).status,
    ).toBe(415);
    expect(
      (
        await s.f.owner.query(
          'SELECT count(*)::int n FROM app.mission_stage_mark WHERE mission_id=$1',
          [id],
        )
      ).rows[0].n,
    ).toBe(0);
  });

  test('a stale authenticator check is 401 STEP_UP_REQUIRED, and the same mark succeeds after the check', async () => {
    const id = await s.mission();
    const { POST } = await marksRoute();
    await s.staleCheck(s.users.operator.sessionId);
    const stale = await POST(post(tenantQuery(), markBody(id, 'not_needed', 0)));
    expect(stale.status).toBe(401);
    privateHeaders(stale);
    expect(await stale.json()).toEqual({
      error: 'Verify your authenticator again to continue',
      code: 'STEP_UP_REQUIRED',
    });
    await s.freshChecks();
    expect((await POST(post(tenantQuery(), markBody(id, 'not_needed', 0)))).status).toBe(200);
  });

  test('a reviewer is refused with 403 and reads the marks', async () => {
    const id = await s.mission();
    const { GET, POST } = await marksRoute();
    as(s.users.reviewer);
    const refused = await POST(post(tenantQuery(), markBody(id, 'not_needed', 0)));
    expect(refused.status).toBe(403);
    privateHeaders(refused);
    expect((await GET(get(`${tenantQuery()}&mission=${id}`))).status).toBe(200);
  });

  test('a double mark and a stale version are 409 with words that say what to do', async () => {
    const id = await s.mission();
    const { POST } = await marksRoute();
    expect((await POST(post(tenantQuery(), markBody(id, 'not_needed', 0)))).status).toBe(200);
    const twice = await POST(post(tenantQuery(), markBody(id, 'not_needed', 1)));
    expect(twice.status).toBe(409);
    expect(await twice.json()).toEqual({ error: 'Visit is already marked not needed' });
    const stale = await POST(post(tenantQuery(), markBody(id, 'needed', 3)));
    expect(stale.status).toBe(409);
    expect(await stale.json()).toEqual({
      error: 'The stage mark changed meanwhile. Reload and try again',
    });
    expect((await POST(post(tenantQuery(), markBody(id, 'needed', 1)))).status).toBe(200);
  });
});

describe('A7 input the team route checks before the database', () => {
  const reasonWords = 'Give a reason of 10 to 500 characters';
  test('a reason is counted in characters: five emoji are too short (400), five hundred are accepted', async () => {
    const id = await s.mission();
    const { POST } = await marksRoute();
    const short = await POST(
      post(tenantQuery(), { ...markBody(id, 'not_needed', 0), reason: '\u{1F600}'.repeat(5) }),
    );
    expect(short.status).toBe(400);
    expect(await short.json()).toEqual({ error: reasonWords });
    const long = await POST(
      post(tenantQuery(), { ...markBody(id, 'not_needed', 0), reason: '\u{1F600}'.repeat(500) }),
    );
    expect(long.status).toBe(200);
    const tooLong = await POST(
      post(tenantQuery(), { ...markBody(id, 'needed', 1), reason: '\u{1F600}'.repeat(501) }),
    );
    expect(tooLong.status).toBe(400);
  });

  test('a reason the database cannot store is 400, and the same mark with plain words succeeds', async () => {
    const id = await s.mission();
    const { POST } = await marksRoute();
    const refused = await POST(
      post(tenantQuery(), {
        ...markBody(id, 'not_needed', 0),
        reason: 'Visit skipped \u0000 on purpose',
      }),
    );
    expect(refused.status).toBe(400);
    expect(await refused.json()).toEqual({ error: 'Text the database cannot store' });
    expect((await POST(post(tenantQuery(), markBody(id, 'not_needed', 0)))).status).toBe(200);
  });

  test('a retry that spells the workspace and mission ids in capitals replays the first mark', async () => {
    const id = await s.mission();
    const { POST } = await marksRoute();
    const body = markBody(id, 'not_needed', 0);
    const first = await (await POST(post(tenantQuery(), body))).json();
    const retry = await POST(
      post(`tenant=${s.intakeTenantId.toUpperCase()}`, { ...body, missionId: id.toUpperCase() }),
    );
    expect(retry.status).toBe(200);
    expect(await retry.json()).toEqual({ ...first, replayed: true });
    expect(
      (
        await s.f.owner.query(
          'SELECT count(*)::int n FROM app.mission_stage_mark WHERE mission_id=$1',
          [id],
        )
      ).rows[0].n,
    ).toBe(1);
  });
});

describe('A6 the request detail route once installed', () => {
  test('answers stages with no mark as an empty list and with a mark as ["visit"]', async () => {
    const r = await s.customerRequest();
    subject = r.author;
    const plain = JSON.parse(JSON.stringify(await s.details(r.author).detail(r.requestId)));
    expect(await detailJson(r.requestId)).toEqual({ ...plain, stages: { notNeeded: [] } });
    await s.mark(s.staff(), r.missionId, 'not_needed', 0);
    expect(await detailJson(r.requestId)).toEqual({ ...plain, stages: { notNeeded: ['visit'] } });
  });

  test('an unavailable request carries no stages key', async () => {
    const r = await s.customerRequest();
    subject = r.author;
    await s.mark(s.staff(), r.missionId, 'not_needed', 0);
    await s.f.owner.query('ALTER TABLE app.mission_intake DISABLE TRIGGER USER');
    try {
      await s.f.owner.query(
        "UPDATE app.mission_intake SET retention_until=clock_timestamp()-interval '1 second' WHERE id=$1",
        [r.missionId],
      );
    } finally {
      await s.f.owner.query('ALTER TABLE app.mission_intake ENABLE TRIGGER USER');
    }
    const json = await detailJson(r.requestId);
    expect(json.available).toBe(false);
    expect(json).not.toHaveProperty('stages');
  });

  test('a failure inside the stage read leaves the detail exactly as detail() answers it', async () => {
    const r = await s.customerRequest();
    subject = r.author;
    await s.mark(s.staff(), r.missionId, 'not_needed', 0);
    await s.f.owner.query(
      'REVOKE EXECUTE ON FUNCTION customer.request_stage_marks(uuid) FROM corridra_runtime',
    );
    try {
      const json = await detailJson(r.requestId);
      expect(json).not.toHaveProperty('stages');
      expect(json).toEqual(
        JSON.parse(JSON.stringify(await s.details(r.author).detail(r.requestId))),
      );
    } finally {
      await s.f.owner.query(
        'GRANT EXECUTE ON FUNCTION customer.request_stage_marks(uuid) TO corridra_runtime',
      );
    }
    expect((await detailJson(r.requestId)).stages).toEqual({ notNeeded: ['visit'] });
  });

  test('detail(), which the list, the work items and the source picker call, runs no stage query', async () => {
    const r = await s.customerRequest();
    await s.mark(s.staff(), r.missionId, 'not_needed', 0);
    const queries: string[] = [];
    const recording: DatabasePool = {
      query: s.f.runtime.query.bind(s.f.runtime),
      end: s.f.runtime.end.bind(s.f.runtime),
      async connect() {
        const client = await s.f.runtime.connect();
        const query = client.query.bind(client) as (...args: unknown[]) => unknown;
        return {
          release: client.release.bind(client),
          query: ((...args: unknown[]) => {
            queries.push(String(args[0]));
            return query(...args);
          }) as DatabaseClient['query'],
        };
      },
    };
    const plain = await s.details(r.author, recording).detail(r.requestId);
    expect(plain).not.toHaveProperty('stages');
    expect(queries.some((sql) => sql.includes('private_request_detail'))).toBe(true);
    expect(queries.filter((sql) => /stage_marks/.test(sql))).toEqual([]);
    for (const file of [
      'apps/web/app/api/customer-requests/route.ts',
      'apps/web/lib/work-items/load.ts',
      'apps/web/app/account/service-requests/source-picker.tsx',
    ]) {
      const text = readFileSync(resolve(file), 'utf8');
      expect(text, file).toContain('customerRequestDetails.detail(');
      expect(text, file).not.toContain('detailWithStages');
    }
  });
});
