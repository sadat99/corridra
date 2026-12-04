import { put, get, del } from '@vercel/blob';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { assertPrivateBlobConfiguration, privateBlobHost } from './blob';
import { approvedS3Regions } from './adapters';

// ADR-098. Private object storage for the files a customer attaches to a message, on the same reviewed stores as evidence
// and profile pictures (the private EU Blob store or the EU S3 bucket, the same settings) but under its own path,
// `message/<request id>/<file id>`. The evidence router and its quarantine paths are not touched. Nothing here returns a
// provider URL and no URL is ever stored: callers get bytes. The stored object is always opaque bytes; the type a person is
// shown is the one recorded in the database, never the one the store holds. Files are NOT scanned (ADR-056, BYPASSED).
export const messageFileMaximumBytes = 4194304;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const storageRefPattern = /^(vercel-blob|s3):([a-zA-Z0-9._-]{1,200})$/;

export function messagePath(requestId: string, fileId: string) {
  if (!uuid.test(requestId) || !uuid.test(fileId)) throw new Error('Invalid message file path');
  return `message/${requestId}/${fileId}`;
}

export interface MessageBackend {
  put(path: string, body: Uint8Array): Promise<void>;
  get(path: string): Promise<Uint8Array>;
  delete(path: string): Promise<void>;
}

async function readAll(stream: ReadableStream<Uint8Array>, expected: number) {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > messageFileMaximumBytes || length > expected) {
        await reader.cancel();
        throw new Error('Message file size is invalid');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (length !== expected) throw new Error('Message file length mismatch');
  return Buffer.concat(chunks);
}

export type MessageBlobClient = Pick<typeof import('@vercel/blob'), 'put' | 'get' | 'del'>;
export class BlobMessageBackend implements MessageBackend {
  constructor(
    private token: string,
    region: string,
    private storeId: string,
    private client: MessageBlobClient = { put, get, del },
  ) {
    assertPrivateBlobConfiguration(token, region, storeId);
  }
  private confirm(url: string) {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname === privateBlobHost(this.storeId);
  }
  async put(path: string, body: Uint8Array) {
    if (!body.length || body.length > messageFileMaximumBytes)
      throw new Error('Message file size is invalid');
    const result = await this.client.put(path, Buffer.from(body), {
      token: this.token,
      access: 'private',
      contentType: 'application/octet-stream',
      addRandomSuffix: false,
      allowOverwrite: false,
      cacheControlMaxAge: 60,
      maximumSizeInBytes: messageFileMaximumBytes,
      abortSignal: AbortSignal.timeout(15000),
    });
    if (result.pathname !== path || !this.confirm(result.url))
      throw new Error('Private message file storage did not confirm the expected object');
  }
  async get(path: string) {
    const result = await this.client.get(path, {
      token: this.token,
      access: 'private',
      useCache: false,
      abortSignal: AbortSignal.timeout(15000),
    });
    if (!result || result.statusCode !== 200) throw new Error('Message file unavailable');
    const expected = result.blob.size;
    if (
      result.blob.pathname !== path ||
      !this.confirm(result.blob.url) ||
      !Number.isSafeInteger(expected) ||
      expected < 1 ||
      expected > messageFileMaximumBytes
    ) {
      await result.stream.cancel();
      throw new Error('Message file storage identity mismatch');
    }
    return readAll(result.stream, expected);
  }
  async delete(path: string) {
    // Deleting a path that is already gone succeeds.
    await this.client.del(path, { token: this.token, abortSignal: AbortSignal.timeout(15000) });
  }
}

export class S3MessageBackend implements MessageBackend {
  constructor(
    private client: Pick<S3Client, 'send'>,
    private bucket: string,
    region: string,
  ) {
    if (!approvedS3Regions.includes(region))
      throw new Error('An approved EU storage region is required');
  }
  async put(path: string, body: Uint8Array) {
    if (!body.length || body.length > messageFileMaximumBytes)
      throw new Error('Message file size is invalid');
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: path,
        Body: body,
        ContentType: 'application/octet-stream',
        ContentLength: body.length,
        ServerSideEncryption: 'AES256',
        IfNoneMatch: '*',
      }),
    );
  }
  async get(path: string) {
    const r = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: path }));
    if (!r.Body || !r.ContentLength || r.ContentLength > messageFileMaximumBytes)
      throw new Error('Message file unavailable');
    return readAll(r.Body.transformToWebStream() as ReadableStream<Uint8Array>, r.ContentLength);
  }
  async delete(path: string) {
    // S3 answers success for a key that is already gone.
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: path }));
  }
}

// Routes each call to the backend named by the stored reference (`vercel-blob:<store id>` or `s3:<bucket>`). Writes go to
// the selected provider only; reads and deletes reach any configured backend, so a provider switch never strands a file.
export class MessageStorage {
  private backends = new Map<string, MessageBackend>();
  constructor(
    private writeRef: string,
    backends: Record<string, MessageBackend>,
  ) {
    for (const [ref, backend] of Object.entries(backends)) {
      if (!storageRefPattern.test(ref)) throw new Error('Invalid storage identifier');
      this.backends.set(ref, backend);
    }
    if (!this.backends.has(writeRef))
      throw new Error('The selected message file storage is not configured');
  }
  get storageRef() {
    return this.writeRef;
  }
  private backend(ref: string) {
    const backend = storageRefPattern.test(ref) ? this.backends.get(ref) : undefined;
    if (!backend) throw new Error('Message file storage reference is unavailable');
    return backend;
  }
  async put(ref: string, requestId: string, fileId: string, body: Uint8Array) {
    if (ref !== this.writeRef) throw new Error('Message file writes use the selected provider');
    await this.backend(ref).put(messagePath(requestId, fileId), body);
  }
  async get(ref: string, requestId: string, fileId: string) {
    return this.backend(ref).get(messagePath(requestId, fileId));
  }
  async delete(ref: string, requestId: string, fileId: string) {
    await this.backend(ref).delete(messagePath(requestId, fileId));
  }
}

// The same settings as evidence storage and profile pictures: EVIDENCE_STORAGE_PROVIDER picks where new files go, the
// private EU Blob store (BLOB_READ_WRITE_TOKEN, BLOB_STORE_ID, EVIDENCE_BLOB_REGION) or the EU S3 bucket (EVIDENCE_BUCKET,
// EVIDENCE_REGION). No new setting. Without a configured store this answers null and file attachments stay unavailable.
export function createMessageStorage(env: NodeJS.ProcessEnv = process.env) {
  const provider = env.EVIDENCE_STORAGE_PROVIDER ?? 's3';
  if (provider !== 's3' && provider !== 'vercel-blob')
    throw new Error('Unknown evidence storage provider');
  const backends: Record<string, MessageBackend> = {};
  let blobRef: string | undefined, s3Ref: string | undefined;
  if (env.BLOB_READ_WRITE_TOKEN && env.BLOB_STORE_ID && env.EVIDENCE_BLOB_REGION) {
    blobRef = `vercel-blob:${env.BLOB_STORE_ID}`;
    backends[blobRef] = new BlobMessageBackend(
      env.BLOB_READ_WRITE_TOKEN,
      env.EVIDENCE_BLOB_REGION,
      env.BLOB_STORE_ID,
    );
  }
  if (env.EVIDENCE_BUCKET && env.EVIDENCE_REGION) {
    s3Ref = `s3:${env.EVIDENCE_BUCKET}`;
    backends[s3Ref] = new S3MessageBackend(
      new S3Client({ region: env.EVIDENCE_REGION }),
      env.EVIDENCE_BUCKET,
      env.EVIDENCE_REGION,
    );
  }
  const writeRef = provider === 'vercel-blob' ? blobRef : s3Ref;
  if (!writeRef) return null;
  return new MessageStorage(writeRef, backends);
}
