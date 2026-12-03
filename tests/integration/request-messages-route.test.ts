import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// ADR-098: the routes behind Messages and Ask a question. Every refusal leaves the database alone, a foreign, unknown or
// malformed request answers the same 404, nothing is stored for someone who may not, the words are never echoed in an error.
const enabled = { requests: true };
const web = createRequire(resolve('apps/web/package.json'));
const requestsFile = web.resolve('@corridra/auth/customer-requests');
vi.doMock(requestsFile, async () => ({
  ...(await vi.importActual<Record<string, unknown>>(requestsFile)),
  customerRequestsEnabled: () => enabled.requests,
}));
const service = {
  state: vi.fn(),
  thread: vi.fn(),
  send: vi.fn(),
  reserveFile: vi.fn(),
  recordFile: vi.fn(),
  fileReference: vi.fn(),
};
const storage = {
  storageRef: 's3:bucket',
  put: vi.fn(),
  get: vi.fn(),
  delete: vi.fn(),
};
const present = { storage: true };
vi.mock('../../apps/web/lib/foundations', () => ({
  foundations: () => ({
    ready: Promise.resolve(),
    config: { APP_ORIGIN: 'https://app.corridra.test' },
    customerRequestMessages: service,
    messageStorage: present.storage ? storage : null,
  }),
}));

const messages = async () => await import('../../apps/web/app/api/customer-request-messages/route');
const files = async () =>
  await import('../../apps/web/app/api/customer-request-message-files/route');
const download = async () =>
  await import('../../apps/web/app/api/customer-request-message-files/[fileId]/route');
const request = '00000000-0000-4000-8000-000000000001';
const command = '00000000-0000-4000-8000-000000000002';
const fileId = '00000000-0000-4000-8000-000000000003';
const who = {
  'x-corridra-customer-subject': 'alice',
  'x-corridra-customer-issuer': 'https://issuer.test',
};
const json = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    kind: 'message',
    requestId: request,
    commandId: command,
    body: 'Hello',
    ...over,
  });
const post = (text: string, headers: Record<string, string> = {}) =>
  new Request('https://app.corridra.test/api/customer-request-messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'https://app.corridra.test',
      ...who,
      ...headers,
    },
    body: text,
  });
const upload = (
  bytes: Uint8Array | string,
  name = 'plan.pdf',
  headers: Record<string, string> = {},
  query = `?request=${request}`,
) =>
  new Request(`https://app.corridra.test/api/customer-request-message-files${query}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/octet-stream',
      origin: 'https://app.corridra.test',
      'x-command-id': command,
      'x-file-name': encodeURIComponent(name),
      ...who,
      ...headers,
    },
    body: bytes as BodyInit,
  });
const stored = {
  id: fileId,
  name: 'plan.pdf',
  mime: 'application/pdf',
  bytes: 12,
  scanStatus: 'BYPASSED',
  at: '2026-12-03T10:00:00.000Z',
};
const pdf = new TextEncoder().encode('%PDF-1.7 abcd');

beforeEach(() => {
  enabled.requests = true;
  present.storage = true;
  for (const fn of Object.values(service)) fn.mockReset();
  for (const fn of [storage.put, storage.get, storage.delete]) fn.mockReset();
  service.state.mockResolvedValue({ open: true, reasonShared: true });
  service.thread.mockResolvedValue({ open: true, items: [] });
  service.send.mockResolvedValue({ changed: true, replayed: false, message: { id: fileId } });
  service.reserveFile.mockResolvedValue({ open: true, file: null });
  service.recordFile.mockResolvedValue({ changed: true, replayed: false, file: stored });
  storage.put.mockResolvedValue(undefined);
  storage.delete.mockResolvedValue(undefined);
});

describe('GET the thread and the module state', () => {
  it('passes the session identity through and answers no-store', async () => {
    const { GET } = await messages();
    const response = await GET(
      new Request(`https://app.corridra.test/api/customer-request-messages?request=${request}`, {
        headers: who,
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(service.thread).toHaveBeenCalledWith(request, 'alice', 'https://issuer.test');
  });
  it('answers the module state when no request is named', async () => {
    const { GET } = await messages();
    const response = await GET(
      new Request('https://app.corridra.test/api/customer-request-messages', { headers: who }),
    );
    expect(await response.json()).toEqual({ open: true, reasonShared: true });
  });
  it('answers 404 with the same body for a foreign, unknown, revoked or malformed request', async () => {
    const { GET } = await messages();
    const bodies: string[] = [];
    for (const id of [request, '00000000-0000-4000-8000-0000000000ff', 'not-an-id']) {
      service.thread.mockRejectedValueOnce(Object.assign(new Error('x'), { code: '42501' }));
      const response = await GET(
        new Request(`https://app.corridra.test/api/customer-request-messages?request=${id}`, {
          headers: who,
        }),
      );
      expect(response.status).toBe(404);
      bodies.push(await response.text());
    }
    expect(new Set(bodies).size).toBe(1);
    expect(bodies[0]).toContain('Request is not available');
  });
  it('is 503 when the customer area is off or the module is not installed', async () => {
    const { GET } = await messages();
    enabled.requests = false;
    expect(
      (await GET(new Request('https://app.corridra.test/api/customer-request-messages'))).status,
    ).toBe(503);
    enabled.requests = true;
    service.thread.mockRejectedValueOnce(Object.assign(new Error('x'), { code: '42883' }));
    expect(
      (
        await GET(
          new Request(
            `https://app.corridra.test/api/customer-request-messages?request=${request}`,
            { headers: who },
          ),
        )
      ).status,
    ).toBe(503);
  });
});

describe('POST a message or a question', () => {
  it('sends one valid command with the session identity', async () => {
    const { POST } = await messages();
    expect((await POST(post(json()))).status).toBe(200);
    expect(service.send.mock.calls[0]).toEqual([
      { kind: 'message', requestId: request, commandId: command, body: 'Hello', fileIds: [] },
      'alice',
      'https://issuer.test',
    ]);
  });
  it('refuses another origin, a body that is not JSON, a sixth file, a bad command and an oversized body before the service', async () => {
    const { POST } = await messages();
    expect((await POST(post(json(), { origin: 'https://evil.test' }))).status).not.toBe(200);
    expect((await POST(post(json(), { 'content-type': 'text/plain' }))).status).toBe(415);
    const six = Array.from({ length: 6 }, (_, i) => `00000000-0000-4000-8000-00000000010${i}`);
    expect((await POST(post(json({ fileIds: six })))).status).toBe(400);
    expect((await POST(post(json({ commandId: 'nope' })))).status).toBe(400);
    expect((await POST(post(json({ body: '' })))).status).toBe(400);
    expect((await POST(post('{' + ' '.repeat(40000) + '}'))).status).toBe(413);
    expect((await POST(post('not json'))).status).toBe(400);
    expect(service.send).not.toHaveBeenCalled();
  });
  it('a closed control and a module that is not installed both answer 503, and the words are never echoed', async () => {
    const { POST } = await messages();
    service.send.mockResolvedValueOnce({ changed: false, reason: 'closed' });
    expect((await POST(post(json()))).status).toBe(503);
    const secret = 'My supplier lost the sample batch';
    service.send.mockRejectedValueOnce(Object.assign(new Error(secret), { code: '42883' }));
    const missing = await POST(post(json({ body: secret })));
    expect(missing.status).toBe(503);
    expect(await missing.text()).not.toContain(secret);
    service.send.mockRejectedValueOnce(Object.assign(new Error(secret), { code: '42501' }));
    const denied = await POST(post(json({ body: secret })));
    expect(denied.status).toBe(404);
    expect(await denied.text()).not.toContain(secret);
  });
});

describe('POST one file', () => {
  it('reserves first, then stores the bytes privately and records the hash, never a URL', async () => {
    const { POST } = await files();
    const response = await POST(upload(pdf));
    expect(response.status).toBe(200);
    expect(service.reserveFile).toHaveBeenCalledWith(
      request,
      command,
      'alice',
      'https://issuer.test',
    );
    expect(service.reserveFile.mock.invocationCallOrder[0]).toBeLessThan(
      storage.put.mock.invocationCallOrder[0]!,
    );
    expect(storage.put).toHaveBeenCalledTimes(1);
    const recorded = service.recordFile.mock.calls[0]![0];
    expect(recorded).toMatchObject({
      requestId: request,
      commandId: command,
      name: 'plan.pdf',
      mime: 'application/pdf',
      bytes: pdf.length,
      sha256: createHash('sha256').update(pdf).digest('hex'),
      storageRef: 's3:bucket',
    });
    expect(JSON.stringify(recorded)).not.toMatch(/https?:/);
  });
  it('stores nothing for a person who may not (identical 404), or while closed (503)', async () => {
    const { POST } = await files();
    service.reserveFile.mockRejectedValueOnce(Object.assign(new Error('x'), { code: '42501' }));
    expect((await POST(upload(pdf))).status).toBe(404);
    expect((await POST(upload(pdf, 'plan.pdf', {}, '?request=not-an-id'))).status).toBe(404);
    service.reserveFile.mockResolvedValueOnce({ open: false, file: null });
    expect((await POST(upload(pdf))).status).toBe(503);
    expect(storage.put).not.toHaveBeenCalled();
  });
  it('answers the stored file for a retry without storing the bytes again', async () => {
    const { POST } = await files();
    service.reserveFile.mockResolvedValueOnce({ open: true, file: stored });
    const response = await POST(upload(pdf));
    expect(response.status).toBe(200);
    expect(storage.put).not.toHaveBeenCalled();
  });
  it('refuses a wrong body type (415), 4 MiB plus one (413, with or without a length), another origin, .exe and a lying name', async () => {
    const { POST } = await files();
    expect(
      (await POST(upload(pdf, 'plan.pdf', { 'content-type': 'application/pdf' }))).status,
    ).toBe(415);
    const big = new Uint8Array(4194305).fill(97);
    expect((await POST(upload(big, 'big.txt', { 'content-length': '4194305' }))).status).toBe(413);
    expect((await POST(upload(big, 'big.txt'))).status).toBe(413);
    expect((await POST(upload(pdf, 'plan.pdf', { origin: 'https://evil.test' }))).status).not.toBe(
      200,
    );
    expect((await POST(upload(pdf, 'tool.exe'))).status).toBe(400);
    expect((await POST(upload(new Uint8Array([0x4d, 0x5a, 1, 2]), 'plan.pdf'))).status).toBe(415);
    expect(storage.put).not.toHaveBeenCalled();
    expect(service.recordFile).not.toHaveBeenCalled();
  });
  it('removes the stored bytes when the record is refused, and is 503 without a configured store', async () => {
    const { POST } = await files();
    service.recordFile.mockRejectedValueOnce(Object.assign(new Error('x'), { code: '23514' }));
    expect((await POST(upload(pdf))).status).toBe(409);
    expect(storage.delete).toHaveBeenCalledTimes(1);
    present.storage = false;
    expect((await POST(upload(pdf))).status).toBe(503);
  });
});

describe('GET one file', () => {
  const reference = (bytes: Uint8Array) => ({
    id: fileId,
    requestId: request,
    name: 'plan "v2".pdf',
    mime: 'application/pdf',
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    storageRef: 's3:bucket',
  });
  const get = (id = fileId, query = `?request=${request}`) =>
    new Request(`https://app.corridra.test/api/customer-request-message-files/${id}${query}`, {
      headers: who,
    });
  const ctx = (id = fileId) => ({ params: Promise.resolve({ fileId: id }) });
  it('serves the bytes as an attachment with nosniff after the hash matches', async () => {
    const { GET } = await download();
    service.fileReference.mockResolvedValueOnce(reference(pdf));
    storage.get.mockResolvedValueOnce(Buffer.from(pdf));
    const response = await GET(get(), ctx());
    expect(response.status).toBe(200);
    expect(response.headers.get('content-disposition')).toMatch(/^attachment; filename="/);
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(pdf);
  });
  it('refuses bytes whose hash differs, and answers the same 404 for malformed and foreign files', async () => {
    const { GET } = await download();
    service.fileReference.mockResolvedValueOnce(reference(pdf));
    storage.get.mockResolvedValueOnce(Buffer.from('%PDF-1.7 XXXX'));
    expect((await GET(get(), ctx())).status).toBe(409);
    expect((await GET(get('not-an-id', `?request=${request}`), ctx('not-an-id'))).status).toBe(404);
    service.fileReference.mockRejectedValueOnce(Object.assign(new Error('x'), { code: '42501' }));
    const foreign = await GET(get(), ctx());
    expect(foreign.status).toBe(404);
    expect(await foreign.text()).toContain('Request is not available');
  });
});
