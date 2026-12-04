import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { DomainError, STEP_UP_REQUIRED } from '@corridra/domain';
import { foundations } from '../../../../lib/foundations';
import { staffRefusal } from '../../../../lib/staff-db-error';
import { attachmentDisposition } from '../../../../lib/message-file-http';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// The team downloads a file a customer attached to a request in their workspace (ADR-098): GET ?tenant=<id>. The bytes come
// through this route only, as an attachment, with nosniff and a sandboxing policy, after the stored hash and size are
// checked. The file is NOT scanned (ADR-056); the team screen says so beside the link. Same session rules as the rest of
// the team API; the database decides who may read it.
export async function GET(request: Request, context: { params: Promise<{ fileId: string }> }) {
  const correlationId = randomUUID();
  const headers = { 'Cache-Control': 'no-store', 'X-Corridra-Request-ID': correlationId };
  try {
    const s = foundations();
    if (!s?.messageStorage)
      return Response.json({ error: 'Files are unavailable' }, { status: 503, headers });
    await s.ready;
    const identity = await s.provider.getSession(request.headers);
    if (!identity) throw new DomainError('Sign in to continue', 401);
    const { fileId } = await context.params;
    const url = new URL(request.url);
    const tenantId = z.uuid().parse(url.searchParams.get('tenant'));
    const id = z.uuid().parse(fileId);
    const ctx = { token: identity.token, tenantId, purpose: 'synthetic_validation', correlationId };
    const reference = await s.requestMessageStaff.fileReference(ctx, id);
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
        ...headers,
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
        'Content-Type': reference.mime,
        'Content-Length': String(body.length),
        'Content-Disposition': attachmentDisposition(reference.name),
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    });
  } catch (error) {
    const refusal = staffRefusal(error);
    const status =
      error instanceof DomainError
        ? error.status
        : error instanceof z.ZodError
          ? 400
          : (refusal?.status ?? 500);
    const message =
      error instanceof DomainError
        ? error.message
        : error instanceof z.ZodError
          ? (error.issues[0]?.message ?? 'Check the request')
          : (refusal?.message ?? 'Request failed');
    const code =
      error instanceof DomainError && error.code === STEP_UP_REQUIRED
        ? STEP_UP_REQUIRED
        : undefined;
    return Response.json(code ? { error: message, code } : { error: message }, { status, headers });
  }
}
