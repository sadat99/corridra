import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { DomainError } from '@corridra/domain';
import { managedProgrammeDetail, managedProgrammeList } from '@corridra/domain/staff-delegations';
import { deliveryEnabled, deliveryError, deliveryHeaders } from '../../../../lib/delivery-http';
import { foundations } from '../../../../lib/foundations';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Staff Delegations (ADR-095 section 1). GET only: there is no other method, so nothing here can change a programme.
// overview   view=corridra     the Corridra-managed programmes of the staff workspace (DeliveryService.workspace, delivery.read)
//            view=independent  one page of the independent organisers' public programmes (the desk, programme.desk.read)
// programme  kind=corridra     one Corridra-managed programme, cut down to metadata, references and mission status
//            kind=independent  one independent programme with its page history, metadata and counts only
// The session is checked first, before any input is read; the services check the role and the database checks it again.
// Nothing is read from the request but the address, and every answer carries the private no-store headers.
const tenant = z.uuid();
const offset = z.coerce.number().int().min(0).max(100000).default(0);
const overview = z.discriminatedUnion('view', [
  z.strictObject({ tenant, view: z.literal('corridra'), offset }),
  z.strictObject({ tenant, view: z.literal('independent'), after: z.uuid().optional() }),
]);
const programme = z.discriminatedUnion('kind', [
  z.strictObject({ tenant, kind: z.literal('corridra'), id: z.uuid(), offset }),
  z.strictObject({ tenant, kind: z.literal('independent'), id: z.uuid() }),
]);
const actions = new Set(['overview', 'programme']);

export async function GET(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const correlationId = randomUUID();
  try {
    const s = foundations();
    if (!s) throw new DomainError('Delegations are unavailable', 503);
    await s.ready;
    const identity = await s.provider.getSession(request.headers);
    if (!identity) throw new DomainError('Sign in to continue', 401);
    const { action } = await params;
    if (!actions.has(action)) throw new DomainError('Unknown Delegations read', 400);
    const query = Object.fromEntries(new URL(request.url).searchParams);
    const context = (workspace: string) => ({
      token: identity.token,
      tenantId: workspace,
      purpose: 'synthetic_validation',
      correlationId,
    });
    if (action === 'overview') {
      const q = overview.parse(query);
      if (q.view === 'corridra') {
        deliveryEnabled();
        const read = await s.delivery.workspace(context(q.tenant), undefined, q.offset);
        return Response.json(
          { view: 'corridra', role: read.role, ...managedProgrammeList(read) },
          { headers: deliveryHeaders },
        );
      }
      return Response.json(
        {
          view: 'independent',
          ...(await s.staffProgrammeDesk.list(
            context(q.tenant),
            q.after ? { after: q.after } : {},
          )),
        },
        { headers: deliveryHeaders },
      );
    }
    const q = programme.parse(query);
    if (q.kind === 'corridra') {
      deliveryEnabled();
      const detail = managedProgrammeDetail(
        await s.delivery.workspace(context(q.tenant), q.id, q.offset),
        q.id,
      );
      if (!detail) throw new DomainError('Programme not found', 404);
      return Response.json({ kind: 'corridra', ...detail }, { headers: deliveryHeaders });
    }
    return Response.json(
      { kind: 'independent', ...(await s.staffProgrammeDesk.detail(context(q.tenant), q.id)) },
      { headers: deliveryHeaders },
    );
  } catch (error) {
    // A step-up request and the module-not-installed answer keep their code, so the screen can ask for the code in place
    // or say the part is unavailable.
    if (error instanceof DomainError && error.code)
      return Response.json(
        { error: error.message, code: error.code },
        { status: error.status, headers: deliveryHeaders },
      );
    const answer = deliveryError(error);
    if (answer.status >= 500)
      console.error(JSON.stringify({ event: 'team_delegations_read_failed', correlationId }));
    return answer;
  }
}

/** Every other method: Delegations has no command. */
function noCommand() {
  return Response.json(
    { error: 'Delegations are read only' },
    { status: 405, headers: { ...deliveryHeaders, Allow: 'GET' } },
  );
}
export const POST = noCommand;
export const PUT = noCommand;
export const PATCH = noCommand;
export const DELETE = noCommand;
