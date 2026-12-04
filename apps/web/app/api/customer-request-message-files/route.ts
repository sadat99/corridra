import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { DomainError } from '@corridra/domain';
import { customerRequestsEnabled } from '@corridra/auth/customer-requests';
import {
  isRequestId,
  requestMessageFileBytesMaximum,
  requestMessageFileName,
  requestNotAvailable,
  sniffRequestMessageFile,
} from '@corridra/auth/customer-request-messages';
import { foundations } from '../../../lib/foundations';
import { boundedBody, deliveryError, deliveryHeaders } from '../../../lib/delivery-http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ADR-098. One file per request, at most 4 MiB (the hosting platform refuses a body above about 4.5 MB), attached later to a
// message by its id. POST ?request=<id> with the bytes as the body, x-command-id (a new id for each file; a retry with the
// same id answers the stored file) and x-file-name (URL-encoded). The server reads the real bytes and decides the type
// itself; the browser's type is ignored and must be application/octet-stream. Files are not scanned (ADR-056).
const unavailable = 'Files are not available yet';
async function services() {
  if (!customerRequestsEnabled()) throw new DomainError(unavailable, 503);
  const services = foundations();
  if (!services) throw new DomainError(unavailable, 503);
  await services.ready;
  if (!services.messageStorage) throw new DomainError(unavailable, 503);
  return { s: services, storage: services.messageStorage };
}
function failure(error: unknown) {
  const code = (error as { code?: string }).code ?? '';
  if (['42P01', '3F000', '42883'].includes(code))
    return deliveryError(new DomainError(unavailable, 503));
  if (code === '42501') return deliveryError(new DomainError(requestNotAvailable, 404));
  if (error instanceof z.ZodError)
    return deliveryError(new DomainError('Check the file name and type', 400));
  return deliveryError(error);
}
const subject = (request: Request) =>
  request.headers.get('x-corridra-customer-subject') ?? undefined;
const issuer = (request: Request) => request.headers.get('x-corridra-customer-issuer') ?? undefined;

export async function POST(request: Request) {
  try {
    if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/octet-stream')
      throw new DomainError('Send the file as application/octet-stream', 415);
    const declared = Number(request.headers.get('content-length') ?? '0');
    if (declared > requestMessageFileBytesMaximum)
      throw new DomainError('Each file can be at most 4 MB', 413);
    const { s, storage } = await services();
    if (request.headers.get('origin') !== new URL(s.config.APP_ORIGIN).origin)
      throw new DomainError('Request origin is not allowed');
    const requestId = new URL(request.url).searchParams.get('request');
    if (!isRequestId(requestId)) throw new DomainError(requestNotAvailable, 404);
    const commandId = z.uuid().parse(request.headers.get('x-command-id'));
    let rawName = '';
    try {
      rawName = decodeURIComponent(request.headers.get('x-file-name') ?? '');
    } catch {
      throw new DomainError('Check the file name and type', 400);
    }
    const name = requestMessageFileName.parse(rawName);
    // Before any bytes are read or stored: is this person allowed to add a file here, and is this a retry.
    const reservation = await s.customerRequestMessages.reserveFile(
      requestId,
      commandId,
      subject(request),
      issuer(request),
    );
    if (!reservation.open) throw new DomainError(unavailable, 503);
    if (reservation.file)
      return Response.json({ file: reservation.file }, { headers: deliveryHeaders });
    const bytes = await boundedBody(request, requestMessageFileBytesMaximum);
    const mime = sniffRequestMessageFile(name, bytes);
    if (!mime)
      throw new DomainError(
        'That file type is not allowed or the file is not what its name says',
        415,
      );
    const fileId = randomUUID();
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    await storage.put(storage.storageRef, requestId, fileId, bytes);
    try {
      const recorded = await s.customerRequestMessages.recordFile(
        {
          requestId,
          commandId,
          fileId,
          name,
          mime,
          bytes: bytes.length,
          sha256,
          storageRef: storage.storageRef,
        },
        subject(request),
        issuer(request),
      );
      if ('reason' in recorded) throw new DomainError(unavailable, 503);
      // A replayed command answers the stored file; the object just written is then not the stored one, so remove it.
      if (recorded.replayed)
        await storage.delete(storage.storageRef, requestId, fileId).catch(() => undefined);
      return Response.json({ file: recorded.file }, { headers: deliveryHeaders });
    } catch (error) {
      // Nothing was recorded: take the stored bytes back out so no orphan is left. A failure here is only logged by code.
      await storage.delete(storage.storageRef, requestId, fileId).catch(() => {
        console.warn(JSON.stringify({ code: 'message_file_orphan', status: 500 }));
      });
      throw error;
    }
  } catch (error) {
    return failure(error);
  }
}
