import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { DomainError } from '@corridra/domain';
import {
  buildTeamToday,
  defaultTodayView,
  type Read,
  type UnavailableReason,
} from '@corridra/auth/team-today-items';
import { foundations } from '../../../lib/foundations';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/team-today?tenant=&view=my|team|business&scope=mine|all&after=<offset>
// The three Today views, composed from the reads the workspace already has (mission queue, Team Today counts,
// meetings, operations dashboard). It stores nothing and adds no authority: each read runs through its own
// service with the person's own access. A read that cannot be answered is reported as unavailable with its
// reason, and its numbers are null, never 0 (Option D S01).
const query = z
  .object({
    tenant: z.uuid(),
    view: z.enum(['my', 'team', 'business']).optional(),
    scope: z.enum(['mine', 'all']).default('mine'),
    after: z.coerce.number().int().min(0).max(100000).default(0),
  })
  .strict();

function reasonOf(error: unknown): UnavailableReason {
  if (error instanceof DomainError && error.code === 'STEP_UP_REQUIRED') return 'needs_code';
  const code = (error as { code?: string } | null)?.code;
  if (code === '42501' || (error instanceof DomainError && error.status === 403)) return 'role';
  if (error instanceof DomainError && /access denied/i.test(error.message)) return 'role';
  return 'failed';
}
async function settle<T>(
  source: string,
  correlationId: string,
  work: () => Promise<T>,
): Promise<Read<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    const reason = reasonOf(error);
    console.warn(
      JSON.stringify({ event: 'team_today_source_unavailable', source, reason, correlationId }),
    );
    return { ok: false, reason };
  }
}

export async function GET(request: Request) {
  const correlationId = randomUUID();
  const headers = { 'Cache-Control': 'no-store', 'X-Corridra-Request-ID': correlationId };
  try {
    const s = foundations();
    if (!s) throw new DomainError('Operator workspace is unavailable', 503);
    await s.ready;
    const identity = await s.provider.getSession(request.headers);
    if (!identity) throw new DomainError('Sign in to continue', 401);
    const params = query.parse(Object.fromEntries(new URL(request.url).searchParams));
    const tenants = await s.access.tenants(identity.token);
    const member = tenants.find((t) => t.id === params.tenant);
    if (!member) throw new DomainError('Access denied', 403);
    const role = member.role ?? null;
    const view = params.view ?? defaultTodayView(role);
    const ctx = {
      token: identity.token,
      tenantId: params.tenant,
      purpose: 'synthetic_validation',
      correlationId,
    };
    const queue = (filter: 'open' | 'overdue', filters: Record<string, unknown> = {}, offset = 0) =>
      s.missions.queue(ctx, filter, offset, filters);
    const total = (filters: Record<string, unknown>, filter: 'open' | 'overdue' = 'open') =>
      settle('missions', correlationId, async () => (await queue(filter, filters)).total as number);
    const mine = view === 'my' && params.scope === 'mine';
    const wantsList = view !== 'business';
    const [missions, totals, counts, meetings, operations] = await Promise.all([
      wantsList
        ? settle('missions', correlationId, () =>
            queue('open', mine ? { mine: true } : {}, params.after).then((r) => ({
              role: r.role as string,
              missions: r.missions,
              total: r.total as number,
              owners: r.owners,
              offset: params.after,
            })),
          )
        : Promise.resolve({
            ok: true as const,
            value: { missions: [], total: 0, owners: [], offset: 0 },
          }),
      view === 'team'
        ? Promise.all([
            total({}),
            total({}, 'overdue'),
            total({ stage: 'ON_HOLD' }),
            total({ unassigned: true }),
          ]).then(([open, overdue, held, unassigned]) => ({ open, overdue, held, unassigned }))
        : Promise.resolve(undefined),
      settle('counts', correlationId, () => s.access.today(ctx)),
      view === 'business'
        ? Promise.resolve(null)
        : settle('meetings', correlationId, () => s.meetings.workspace(ctx, {})),
      view === 'business'
        ? role === 'viewer' || role === 'reviewer'
          ? Promise.resolve<Read<never>>({ ok: false, reason: 'role' })
          : settle('operations', correlationId, () => s.operations.dashboard(ctx, {}))
        : Promise.resolve(null),
    ]);
    const answer = buildTeamToday({
      view,
      role,
      tenant: params.tenant,
      now: new Date(),
      missions: missions as never,
      totals,
      counts: counts as never,
      meetings: meetings as never,
      operations: operations as never,
    });
    return Response.json(answer, { headers });
  } catch (error) {
    const status =
      error instanceof DomainError ? error.status : error instanceof z.ZodError ? 400 : 500;
    return Response.json(
      {
        error:
          error instanceof DomainError
            ? error.message
            : status === 400
              ? 'Check the request'
              : 'Today could not be loaded. Try again.',
        ...(error instanceof DomainError && error.code ? { code: error.code } : {}),
      },
      { status, headers },
    );
  }
}
