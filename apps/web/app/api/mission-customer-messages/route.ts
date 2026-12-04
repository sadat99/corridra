import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { DomainError, STEP_UP_REQUIRED } from '@corridra/domain';
import { foundations } from '../../../lib/foundations';
import { staffRefusal } from '../../../lib/staff-db-error';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// The Corridra team's read-only view of what the customer wrote on the request behind a mission (ADR-098): messages and
// free questions, labelled "Customer", with their files and the scan state ("BYPASSED", worded "not scanned"). The team
// answers with the existing reply path. Same session and workspace rules as the rest of the team API; the database decides
// who may read it. There is no write method, and no storage reference or hash is returned.
export async function GET(request: Request) {
  const correlationId = randomUUID();
  const headers = { 'Cache-Control': 'no-store', 'X-Corridra-Request-ID': correlationId };
  try {
    const s = foundations();
    if (!s) return Response.json({ error: 'Messages are unavailable' }, { status: 503, headers });
    await s.ready;
    const identity = await s.provider.getSession(request.headers);
    if (!identity) throw new DomainError('Sign in to continue', 401);
    const url = new URL(request.url);
    const tenantId = z.uuid().parse(url.searchParams.get('tenant'));
    const missionId = z.uuid().parse(url.searchParams.get('mission'));
    const ctx = { token: identity.token, tenantId, purpose: 'synthetic_validation', correlationId };
    return Response.json(await s.requestMessageStaff.read(ctx, missionId), { headers });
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
