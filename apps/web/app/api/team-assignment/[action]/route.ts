import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { DomainError } from '@corridra/domain';
import { foundations } from '../../../../lib/foundations';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Team assignment (ADR-094). Every call needs a signed-in team session and goes through the workspace's own checks; the
// database decides who may act (bulk assignment: owner or admin with a fresh authenticator check; commitment: owner or
// admin; next action: the mission's owner, an owner or an admin).
//   POST /api/team-assignment/bulk         {tenant, commandId, ownerId, reason, items:[{missionId, expectedVersion}]}
//   POST /api/team-assignment/target       {tenant, commandId, missionId, expectedTargetVersion, targetAt, reason}
//   POST /api/team-assignment/next-action  {tenant, commandId, missionId, expectedVersion, nextAction, dueAt, reason}
//   GET  /api/team-assignment/history?tenant=&mission=
//   GET  /api/team-assignment/flags?tenant=&ids=<uuid,... at most 100>
//   GET  /api/team-assignment/withdrawal-flag?tenant=&mission=   a boolean only, no authenticator check (ADR-094 D4)
// A partial bulk result is 200 with one outcome per mission. A stale version is 409 with the current record.
const MAX_BODY = 16 * 1024;
const tenant = z.uuid();

function context(token: string, tenantId: string, correlationId: string) {
  return { token, tenantId, purpose: 'synthetic_validation', correlationId };
}

async function body(request: Request) {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new DomainError('Check the request', 413);
  try {
    const value: unknown = JSON.parse(text);
    if (!value || typeof value !== 'object' || Array.isArray(value))
      throw new DomainError('Check the request', 400);
    const { tenant: target, ...rest } = value as Record<string, unknown>;
    return { tenantId: tenant.parse(target), input: rest };
  } catch (error) {
    if (error instanceof DomainError || error instanceof z.ZodError) throw error;
    throw new DomainError('Check the request', 400);
  }
}

function failure(error: unknown, headers: Record<string, string>) {
  const status =
    error instanceof DomainError ? error.status : error instanceof z.ZodError ? 400 : 500;
  if (status === 500)
    console.error(
      JSON.stringify({
        event: 'team_assignment_failed',
        correlationId: headers['X-Corridra-Request-ID'],
      }),
    );
  return Response.json(
    {
      error:
        error instanceof DomainError
          ? error.message
          : status === 400
            ? (error as z.ZodError).issues?.[0]?.message
              ? `Check the request: ${(error as z.ZodError).issues[0]!.message}`
              : 'Check the request'
            : 'This could not be saved. Nothing was changed. Try again.',
      ...(error instanceof DomainError && error.code ? { code: error.code } : {}),
    },
    { status, headers },
  );
}

async function session(request: Request) {
  const s = foundations();
  if (!s) throw new DomainError('Operator workspace is unavailable', 503);
  await s.ready;
  const identity = await s.provider.getSession(request.headers);
  if (!identity) throw new DomainError('Sign in to continue', 401);
  return { s, identity };
}

export async function GET(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const headers = { 'Cache-Control': 'no-store', 'X-Corridra-Request-ID': randomUUID() };
  try {
    const { s, identity } = await session(request);
    const { action } = await params;
    const query = new URL(request.url).searchParams;
    const ctx = context(
      identity.token,
      tenant.parse(query.get('tenant')),
      headers['X-Corridra-Request-ID'],
    );
    if (action === 'history')
      return Response.json(await s.assignment.history(ctx, z.uuid().parse(query.get('mission'))), {
        headers,
      });
    if (action === 'withdrawal-flag')
      return Response.json(
        {
          requested: await s.assignment.withdrawalRequested(
            ctx,
            z.uuid().parse(query.get('mission')),
          ),
        },
        { headers },
      );
    if (action === 'flags') {
      const ids = (query.get('ids') ?? '').split(',').filter(Boolean);
      const flags = await s.assignment.flags(ctx, ids);
      return Response.json(
        flags === null ? { state: 'not_installed', flags: [] } : { state: 'ok', flags },
        { headers },
      );
    }
    throw new DomainError('Not found', 404);
  } catch (error) {
    return failure(error, headers);
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const headers = { 'Cache-Control': 'no-store', 'X-Corridra-Request-ID': randomUUID() };
  try {
    const { s, identity } = await session(request);
    // Same origin and JSON rules as the rest of the team API: a page on another origin cannot write here.
    if (request.headers.get('origin') !== new URL(s.config.APP_ORIGIN).origin)
      throw new DomainError('Request origin is not allowed', 403);
    if (!request.headers.get('content-type')?.startsWith('application/json'))
      throw new DomainError('JSON required', 415);
    const { action } = await params;
    if (!['bulk', 'target', 'next-action'].includes(action))
      throw new DomainError('Not found', 404);
    const { tenantId, input } = await body(request);
    const ctx = context(identity.token, tenantId, headers['X-Corridra-Request-ID']);
    if (action === 'bulk')
      return Response.json(await s.assignment.bulkAssign(ctx, input), { headers });
    const answer =
      action === 'target'
        ? await s.assignment.setServiceTarget(ctx, input)
        : await s.assignment.setNextAction(ctx, input);
    if (answer.state === 'stale')
      return Response.json(
        {
          error:
            action === 'target'
              ? 'The commitment changed. Check the current one and try again.'
              : 'The mission changed. Check the current next action and try again.',
          code: 'STALE',
          current: answer.current,
        },
        { status: 409, headers },
      );
    return Response.json(answer, { headers });
  } catch (error) {
    return failure(error, headers);
  }
}
