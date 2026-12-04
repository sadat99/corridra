import { createHash } from 'node:crypto';
import { DomainError } from '@corridra/domain';
import { customerRequestsEnabled } from '@corridra/auth/customer-requests';
import { isRequestId, requestNotAvailable } from '@corridra/auth/customer-request-messages';
import { foundations } from '../../../../lib/foundations';
import { deliveryError, deliveryHeaders } from '../../../../lib/delivery-http';
import { attachmentDisposition } from '../../../../lib/message-file-http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ADR-098. The person downloads a file attached to their own request: GET ?request=<id>. The bytes come through this route
// only (no provider URL), as an attachment, with nosniff and a sandboxing policy, after the stored hash and size are
// checked. Anything that is not theirs, not attached or malformed answers the same 404.
const unavailable = 'Files are not available yet';
export async function GET(request: Request, context: { params: Promise<{ fileId: string }> }) {
  try {
    if (!customerRequestsEnabled()) throw new DomainError(unavailable, 503);
    const s = foundations();
    if (!s) throw new DomainError(unavailable, 503);
    await s.ready;
    if (!s.messageStorage) throw new DomainError(unavailable, 503);
    const { fileId } = await context.params;
    const requestId = new URL(request.url).searchParams.get('request');
    if (!isRequestId(requestId) || !isRequestId(fileId))
      throw new DomainError(requestNotAvailable, 404);
    const reference = await s.customerRequestMessages.fileReference(
      requestId,
      fileId,
      request.headers.get('x-corridra-customer-subject') ?? undefined,
      request.headers.get('x-corridra-customer-issuer') ?? undefined,
    );
    const body = await s.messageStorage.get(
      reference.storageRef,
      reference.requestId,
      reference.id,
    );
    if (
      body.length !== reference.bytes ||
      createHash('sha256').update(body).digest('hex') !== reference.sha256
    ) {
      console.warn(JSON.stringify({ code: 'message_file_integrity', status: 409 }));
      throw new DomainError('The file could not be shown', 409);
    }
    return new Response(new Uint8Array(body), {
      status: 200,
      headers: {
        ...deliveryHeaders,
        'Cache-Control': 'private, no-store',
        'Content-Type': reference.mime,
        'Content-Length': String(body.length),
        'Content-Disposition': attachmentDisposition(reference.name),
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    });
  } catch (error) {
    const code = (error as { code?: string }).code ?? '';
    if (code === '42501') return deliveryError(new DomainError(requestNotAvailable, 404));
    if (['42P01', '3F000', '42883'].includes(code))
      return deliveryError(new DomainError(unavailable, 503));
    return deliveryError(error);
  }
}
