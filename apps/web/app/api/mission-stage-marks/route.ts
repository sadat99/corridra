import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { DomainError, STEP_UP_REQUIRED } from '@corridra/domain';
import { foundations } from '../../../lib/foundations';
import { boundedBody } from '../../../lib/delivery-http';
import { staffRefusal } from '../../../lib/staff-db-error';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ADR-097: the Corridra team reads a mission's Visit stage marks (the current one and the history with reasons) and marks
// Visit not needed or undoes that. Same session, origin and tenant rules as the rest of the team API; the database decides
// who may read and write and when a mark is refused. Nothing here is shown to a customer.
async function handle(request: Request) {
  const correlationId = randomUUID();
  const headers = { 'Cache-Control': 'no-store', 'X-Corridra-Request-ID': correlationId };
  try {
    const s = foundations();
    if (!s)
      return Response.json({ error: 'Stage marks are unavailable' }, { status: 503, headers });
    await s.ready;
    if (
      request.method === 'POST' &&
      request.headers.get('origin') !== new URL(s.config.APP_ORIGIN).origin
    )
      throw new DomainError('Request origin is not allowed');
    const identity = await s.provider.getSession(request.headers);
    if (!identity) throw new DomainError('Sign in to continue', 401);
    const url = new URL(request.url);
    const tenantId = z.uuid().parse(url.searchParams.get('tenant'));
    const ctx = { token: identity.token, tenantId, purpose: 'synthetic_validation', correlationId };
    if (request.method === 'GET')
      return Response.json(
        await s.missionStageMarks.read(ctx, z.uuid().parse(url.searchParams.get('mission'))),
        { headers },
      );
    if (!request.headers.get('content-type')?.startsWith('application/json'))
      throw new DomainError('JSON required', 415);
    const input = JSON.parse((await boundedBody(request, 4000)).toString('utf8'));
    return Response.json(await s.missionStageMarks.record(ctx, input), { headers });
  } catch (error) {
    const refusal = staffRefusal(error);
    const status =
      error instanceof DomainError
        ? error.status
        : error instanceof z.ZodError || error instanceof SyntaxError
          ? 400
          : (refusal?.status ?? 500);
    const message =
      error instanceof DomainError
        ? error.message
        : error instanceof z.ZodError
          ? (error.issues[0]?.message ?? 'Check the request')
          : error instanceof SyntaxError
            ? 'Check the request'
            : (refusal?.message ?? 'Request failed');
    const code =
      error instanceof DomainError && error.code === STEP_UP_REQUIRED
        ? STEP_UP_REQUIRED
        : undefined;
    return Response.json(code ? { error: message, code } : { error: message }, { status, headers });
  }
}
export const GET = handle;
export const POST = handle;
