import { z } from 'zod';
import type { DatabasePool } from '@corridra/db';
import { DomainError } from '@corridra/domain';
import {
  CustomerSessionBoundary,
  type CustomerSession,
  type CustomerWorkspaceOptions,
} from './customer-session';

// ADR-098: messages, free questions and files on a request the signed-in person sent. Server-only. The database decides who
// the person is (customer.actor_id() from the fresh provider session) and repeats every rule; nothing here takes a person
// id from the browser. Words and file names are never logged or put in an event.
export const requestMessageBodyMaximum = 4000;
export const requestMessageFilesMaximum = 5;
export const requestMessageFileBytesMaximum = 4194304;
const uuidShape = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isRequestId = (value: unknown): value is string =>
  typeof value === 'string' && uuidShape.test(value);

// The only types a person may attach, by extension and by the type the server decides from the bytes.
export const requestMessageFileTypes = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
  txt: 'text/plain',
} as const;
export type RequestMessageFileMime =
  (typeof requestMessageFileTypes)[keyof typeof requestMessageFileTypes];
export const requestMessageFileExtensions = Object.keys(requestMessageFileTypes);

/** A file name as shown: no path, no control characters, 1 to 200 characters, one of the allowed extensions. */
export const requestMessageFileName = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine((name) => !/[\u0000-\u001f\u007f/\\]/u.test(name), 'File name is not allowed')
  .refine((name) => {
    const dot = name.lastIndexOf('.');
    return dot > 0 && requestMessageFileExtensions.includes(name.slice(dot + 1).toLowerCase());
  }, 'File type is not allowed');

/** What the browser says about a file before its bytes are read: the name and the size. */
export const requestMessageFileInput = z
  .object({
    name: requestMessageFileName,
    bytes: z.number().int().min(1).max(requestMessageFileBytesMaximum),
  })
  .strict();

const body = z.string().trim().min(1).max(requestMessageBodyMaximum);
/** One message (words and up to five files already uploaded) or one free question (words only). The request id is read
 * leniently on purpose: an id that is not a valid id is answered like any unknown request. */
export const requestMessageInput = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('message'),
      requestId: z.string().max(100),
      commandId: z.uuid(),
      body,
      fileIds: z.array(z.uuid()).max(requestMessageFilesMaximum).default([]),
    })
    .strict(),
  z
    .object({
      kind: z.literal('question'),
      requestId: z.string().max(100),
      commandId: z.uuid(),
      body,
    })
    .strict(),
]);
export type RequestMessageInput = z.infer<typeof requestMessageInput>;

const file = z.object({
  id: z.uuid(),
  name: z.string(),
  mime: z.string(),
  bytes: z.number(),
  scanStatus: z.literal('BYPASSED'),
  at: z.string(),
});
const entry = z.object({
  id: z.uuid(),
  kind: z.enum(['message', 'question', 'reply']),
  author: z.enum(['You', 'Corridra team']),
  body: z.string(),
  at: z.string(),
  files: z.array(file),
});
export type RequestMessageFile = z.infer<typeof file>;
export type RequestMessageEntry = z.infer<typeof entry>;
const state = z.object({ open: z.boolean(), reasonShared: z.boolean() });
const thread = z.object({ open: z.boolean(), items: z.array(entry) });
const sent = z.union([
  z.object({ changed: z.boolean(), replayed: z.boolean(), message: entry }),
  z.object({ changed: z.literal(false), reason: z.literal('closed') }),
]);
const reserved = z.object({ open: z.boolean(), file: file.nullable() });
const recorded = z.union([
  z.object({ changed: z.boolean(), replayed: z.boolean(), file }),
  z.object({ changed: z.literal(false), reason: z.literal('closed') }),
]);
const reference = z.object({
  id: z.uuid(),
  requestId: z.uuid(),
  name: z.string(),
  mime: z.string(),
  bytes: z.number(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  storageRef: z.string(),
});
export type RequestMessageFileReference = z.infer<typeof reference>;
export type RequestMessageState = z.infer<typeof state>;
export type RequestMessageThread = z.infer<typeof thread>;
export type RequestMessageSent = z.infer<typeof sent>;

/** One denial for an unknown, foreign, revoked or malformed request. The route answers it as a 404 with these words. */
export const requestNotAvailable = 'Request is not available';
const moduleMissing = ['42883', '42P01', '3F000'];
const missing = (error: unknown) => moduleMissing.includes((error as { code?: string }).code ?? '');
function denied(requestId: unknown) {
  if (!isRequestId(requestId)) throw new DomainError(requestNotAvailable, 404);
  return requestId;
}

export class CustomerRequestMessageService extends CustomerSessionBoundary {
  constructor(
    runtime: DatabasePool,
    auth: DatabasePool,
    options: CustomerWorkspaceOptions,
    readSession: () => Promise<CustomerSession | null>,
  ) {
    super(runtime, auth, options, readSession);
  }

  private async call<T>(
    work: (query: (text: string, values: unknown[]) => Promise<unknown>) => Promise<T>,
    subject?: string,
    issuer?: string,
  ) {
    return this.transaction(
      (db) =>
        work(async (text, values) => (await db.query<{ r: unknown }>(text, values)).rows[0]!.r),
      subject,
      issuer,
    );
  }

  /** Whether messaging is open and whether the team reads a withdrawal reason. Without the module: closed, not shared. */
  async state(subject?: string, issuer?: string): Promise<RequestMessageState> {
    try {
      return state.parse(
        await this.call(
          (q) => q('SELECT customer.request_message_state() AS r', []),
          subject,
          issuer,
        ),
      );
    } catch (error) {
      if (missing(error)) return { open: false, reasonShared: false };
      throw error;
    }
  }

  /** The one thread of a request. Closed or not installed: nothing to show. */
  async thread(
    requestId: unknown,
    subject?: string,
    issuer?: string,
  ): Promise<RequestMessageThread> {
    const id = denied(requestId);
    try {
      return thread.parse(
        await this.call(
          (q) => q('SELECT customer.list_request_messages($1) AS r', [id]),
          subject,
          issuer,
        ),
      );
    } catch (error) {
      if (missing(error)) return { open: false, items: [] };
      throw error;
    }
  }

  /** Send a message (with files already uploaded) or ask a question. One command id per decision. */
  async send(input: unknown, subject?: string, issuer?: string): Promise<RequestMessageSent> {
    const value = requestMessageInput.parse(input);
    const id = denied(value.requestId);
    return sent.parse(
      await this.call(
        (q) =>
          value.kind === 'message'
            ? q('SELECT customer.send_request_message($1,$2,$3,$4::uuid[]) AS r', [
                id,
                value.commandId,
                value.body,
                value.fileIds,
              ])
            : q('SELECT customer.ask_request_question($1,$2,$3) AS r', [
                id,
                value.commandId,
                value.body,
              ]),
        subject,
        issuer,
      ),
    );
  }

  /** Before any bytes are stored: may this person add a file here, and was this file command already recorded. */
  async reserveFile(requestId: unknown, commandId: string, subject?: string, issuer?: string) {
    const id = denied(requestId);
    return reserved.parse(
      await this.call(
        (q) =>
          q('SELECT customer.reserve_request_file($1,$2) AS r', [id, z.uuid().parse(commandId)]),
        subject,
        issuer,
      ),
    );
  }

  /** After the bytes are in private storage: record the file. The type and size are checked again by the database. */
  async recordFile(
    input: {
      requestId: unknown;
      commandId: string;
      fileId: string;
      name: string;
      mime: string;
      bytes: number;
      sha256: string;
      storageRef: string;
    },
    subject?: string,
    issuer?: string,
  ) {
    const id = denied(input.requestId);
    return recorded.parse(
      await this.call(
        (q) =>
          q('SELECT customer.record_request_file($1,$2,$3,$4,$5,$6,$7,$8) AS r', [
            id,
            z.uuid().parse(input.commandId),
            z.uuid().parse(input.fileId),
            requestMessageFileName.parse(input.name),
            input.mime,
            input.bytes,
            input.sha256,
            input.storageRef,
          ]),
        subject,
        issuer,
      ),
    );
  }

  /** The stored reference of one attached file of the person's own request, for the download route only. */
  async fileReference(requestId: unknown, fileId: unknown, subject?: string, issuer?: string) {
    const id = denied(requestId);
    const file = denied(fileId);
    return reference.parse(
      await this.call(
        (q) => q('SELECT customer.request_message_file($1,$2) AS r', [id, file]),
        subject,
        issuer,
      ),
    );
  }
}

// What the server decides a file is, from its bytes. The browser's own type is never believed. Returns null for anything
// that is not one of the allowed kinds, or whose bytes do not match its extension.
export function sniffRequestMessageFile(
  name: string,
  bytes: Uint8Array,
): RequestMessageFileMime | null {
  if (!bytes.length || bytes.length > requestMessageFileBytesMaximum) return null;
  const dot = name.lastIndexOf('.');
  const extension = dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
  const expected = (requestMessageFileTypes as Record<string, RequestMessageFileMime>)[extension];
  if (!expected) return null;
  const starts = (...head: number[]) => head.every((byte, index) => bytes[index] === byte);
  const contains = (needle: string) => Buffer.from(bytes).includes(Buffer.from(needle, 'latin1'));
  switch (expected) {
    case 'application/pdf':
      return starts(0x25, 0x50, 0x44, 0x46, 0x2d) ? expected : null;
    case 'image/png':
      return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) ? expected : null;
    case 'image/jpeg':
      return starts(0xff, 0xd8, 0xff) ? expected : null;
    case requestMessageFileTypes.docx:
      return starts(0x50, 0x4b, 0x03, 0x04) && contains('word/') ? expected : null;
    case requestMessageFileTypes.xlsx:
      return starts(0x50, 0x4b, 0x03, 0x04) && contains('xl/') ? expected : null;
    default:
      // csv and txt: valid UTF-8 text with no NUL byte.
      if (bytes.includes(0)) return null;
      try {
        new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      } catch {
        return null;
      }
      return expected;
  }
}
