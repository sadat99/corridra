import { describe, expect, it } from 'vitest';
import {
  CustomerRequestMessageService,
  requestMessageFileInput,
  requestMessageInput,
  requestNotAvailable,
  sniffRequestMessageFile,
} from '../../packages/auth/src/customer-request-messages';
import { attachmentDisposition } from '../../apps/web/lib/message-file-http';

// ADR-098: the rules a message, a question and a file must meet before the database is asked. The database repeats them.
const request = '00000000-0000-4000-8000-000000000001';
const command = '00000000-0000-4000-8000-000000000002';
const ids = (n: number) =>
  Array.from(
    { length: n },
    (_, i) => `00000000-0000-4000-8000-${String(i + 10).padStart(12, '0')}`,
  );
const message = (over: Record<string, unknown> = {}) => ({
  kind: 'message',
  requestId: request,
  commandId: command,
  body: 'Hello team',
  fileIds: [],
  ...over,
});

describe('message and question input', () => {
  it('accepts words of 1 to 4000 characters and up to five file ids', () => {
    expect(requestMessageInput.safeParse(message()).success).toBe(true);
    expect(requestMessageInput.safeParse(message({ body: 'a'.repeat(4000) })).success).toBe(true);
    expect(requestMessageInput.safeParse(message({ fileIds: ids(5) })).success).toBe(true);
  });
  it('refuses a sixth file, empty or 4001-character words, an unknown field and a bad command id', () => {
    expect(requestMessageInput.safeParse(message({ fileIds: ids(6) })).success).toBe(false);
    expect(requestMessageInput.safeParse(message({ body: '   ' })).success).toBe(false);
    expect(requestMessageInput.safeParse(message({ body: 'a'.repeat(4001) })).success).toBe(false);
    expect(requestMessageInput.safeParse(message({ extra: 1 })).success).toBe(false);
    expect(requestMessageInput.safeParse(message({ commandId: 'nope' })).success).toBe(false);
  });
  it('a question carries words only: files are refused', () => {
    const question = {
      kind: 'question',
      requestId: request,
      commandId: command,
      body: 'Is it free?',
    };
    expect(requestMessageInput.safeParse(question).success).toBe(true);
    expect(requestMessageInput.safeParse({ ...question, fileIds: ids(1) }).success).toBe(false);
  });
  it('reads a malformed request id leniently, so it can be answered like any unknown request', async () => {
    expect(requestMessageInput.safeParse(message({ requestId: 'not-an-id' })).success).toBe(true);
    const service = new CustomerRequestMessageService(
      {} as never,
      {} as never,
      { enabled: true, synthetic: false, production: false, issuer: 'https://x.test' },
      async () => null,
    );
    for (const call of [
      () => service.thread('not-an-id'),
      () => service.send(message({ requestId: 'not-an-id' })),
      () => service.fileReference('not-an-id', request),
    ])
      await expect(call()).rejects.toMatchObject({ status: 404, message: requestNotAvailable });
  });
});

describe('file input', () => {
  it('accepts the seven types by extension and up to 4 MiB', () => {
    for (const name of ['a.pdf', 'a.png', 'a.jpg', 'a.JPEG', 'a.docx', 'a.xlsx', 'a.csv', 'a.txt'])
      expect(requestMessageFileInput.safeParse({ name, bytes: 4194304 }).success, name).toBe(true);
  });
  it('refuses .exe, no extension, a path, a control character, 0 bytes and 4 MiB plus one', () => {
    for (const name of [
      'a.exe',
      'noextension',
      '../a.pdf',
      'a/b.pdf',
      'a\\b.pdf',
      'a\u0000.pdf',
      '.pdf',
    ])
      expect(requestMessageFileInput.safeParse({ name, bytes: 10 }).success, name).toBe(false);
    expect(requestMessageFileInput.safeParse({ name: 'a.pdf', bytes: 0 }).success).toBe(false);
    expect(requestMessageFileInput.safeParse({ name: 'a.pdf', bytes: 4194305 }).success).toBe(
      false,
    );
  });
});

describe('what the server decides a file is', () => {
  const bytes = (...values: number[]) => new Uint8Array(values);
  const text = (value: string) => new TextEncoder().encode(value);
  it('believes the bytes, not the name', () => {
    expect(sniffRequestMessageFile('a.pdf', text('%PDF-1.7 body'))).toBe('application/pdf');
    expect(
      sniffRequestMessageFile('a.pdf', bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)),
    ).toBeNull();
    expect(
      sniffRequestMessageFile('a.png', bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)),
    ).toBe('image/png');
    expect(sniffRequestMessageFile('a.jpg', bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(sniffRequestMessageFile('a.exe', bytes(0x4d, 0x5a))).toBeNull();
  });
  it('checks an Office file is a zip with the right parts, and a text file is UTF-8 without NUL', () => {
    const zip = (part: string) => Uint8Array.from([0x50, 0x4b, 0x03, 0x04, ...text(part)]);
    expect(sniffRequestMessageFile('a.docx', zip('word/document.xml'))).toContain(
      'wordprocessingml',
    );
    expect(sniffRequestMessageFile('a.docx', zip('xl/workbook.xml'))).toBeNull();
    expect(sniffRequestMessageFile('a.xlsx', zip('xl/workbook.xml'))).toContain('spreadsheetml');
    expect(sniffRequestMessageFile('a.csv', text('a,b\n1,2'))).toBe('text/csv');
    expect(sniffRequestMessageFile('a.txt', text('plain words'))).toBe('text/plain');
    expect(sniffRequestMessageFile('a.txt', bytes(0x61, 0x00, 0x62))).toBeNull();
    expect(sniffRequestMessageFile('a.txt', bytes(0xff, 0xfe, 0xfd))).toBeNull();
  });
  it('refuses empty and oversized content', () => {
    expect(sniffRequestMessageFile('a.txt', new Uint8Array(0))).toBeNull();
    expect(sniffRequestMessageFile('a.txt', new Uint8Array(4194305).fill(97))).toBeNull();
  });
});

describe('the download name', () => {
  it('is always an attachment and cannot break out of the header', () => {
    const value = attachmentDisposition('plan "v2"\r\nX-Evil: 1.pdf');
    expect(value.startsWith('attachment; filename="')).toBe(true);
    expect(value).not.toMatch(/[\r\n]/);
    expect(value.split('"')).toHaveLength(3);
    expect(value).toContain("filename*=UTF-8''");
  });
});
