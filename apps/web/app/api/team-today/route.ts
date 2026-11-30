import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { DomainError } from '@corridra/domain';
import {
  buildTeamToday,
  defaultTodayView,
  readTeamMeetings,
  type Read,
  type UnavailableReason,
} from '@corridra/auth/team-today-items';
import { foundations } from '../../../lib/foundations';
import { pickTodayMoney } from '../../operator/today-money';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/team-today?tenant=&view=my|team|business&scope=mine|all&after=<offset>
// The three Today views, composed from the reads the workspace already has (mission queue, Team Today counts,
// meetings, operations dashboard, and the team assignment module's count-only reads). It stores nothing and adds no authority: each read runs through its own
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
    // Membership first: a person outside the workspace gets a refusal before any read is made.
    const tenants = await s.access.tenants(identity.token);
    const member = tenants.find((t) => t.id === params.tenant);
    if (!member) throw new DomainError('Access denied', 403);
    const role = member.role ?? null;
    const view = params.view ?? defaultTodayView(role);
    const now = new Date();
    const ctx = {
      token: identity.token,
      tenantId: params.tenant,
      purpose: 'synthetic_validation',
      correlationId,
    };
    const scope = view === 'my' ? params.scope : 'all';
    // The service reads made: the mission list (my, team), the count-only mission totals (my: for the person's own
    // id; team: the totals), the Team Today counts, and a bounded walk of the meetings (1 to 5 calls).
    // The business view reads only the operations dashboard and the counts.
    const [missions, totals, counts, meetings, operations] = await Promise.all([
      view === 'business'
        ? Promise.resolve(null)
        : settle('missions', correlationId, () =>
            s.missions
              .queue(ctx, 'open', params.after, scope === 'mine' ? { mine: true } : {})
              .then((r) => ({
                role: r.role as string,
                missions: r.missions,
                total: r.total as number,
                owners: r.owners,
                offset: params.after,
              })),
          ),
      view === 'business'
        ? Promise.resolve(null)
        : settle('totals', correlationId, () => s.missions.counts(ctx)),
      settle('counts', correlationId, () => s.access.today(ctx)),
      view === 'business'
        ? Promise.resolve(null)
        : settle('meetings', correlationId, () =>
            readTeamMeetings((options) => s.meetings.workspace(ctx, options), now.getTime()),
          ),
      view === 'business'
        ? role === 'viewer' || role === 'reviewer'
          ? Promise.resolve<Read<never>>({ ok: false, reason: 'role' })
          : settle('operations', correlationId, () => s.operations.dashboard(ctx, {}))
        : Promise.resolve(null),
    ]);
    // The team assignment module (ADR-094), after the missions so its flags cover exactly the missions read: the
    // count-only Today counts (team view, no authenticator check) and the flags of up to 100 missions.
    const assignment =
      view === 'business'
        ? null
        : await settle('assignment', correlationId, async () => ({
            counts: view === 'team' ? await s.assignment.todayCounts(ctx) : null,
            flags: await s.assignment.flags(
              ctx,
              missions?.ok ? missions.value.missions.map((m: { id: string }) => m.id) : [],
            ),
          }));
    const answer = buildTeamToday({
      view,
      role,
      tenant: params.tenant,
      now,
      scope,
      actorId: totals?.ok ? (totals.value.actorId ?? null) : null,
      missions: missions as never,
      // The totals are shown only in the team view; in My Work the read gives the person's own id.
      totals: view === 'team' ? (totals as never) : null,
      counts: counts as never,
      meetings: meetings as never,
      operations: operations as never,
      assignment,
    });
    // Business Overview money (operator v3): the same dashboard read, passed through. Only for a role the read itself
    // says may see finance, per currency, and absent (no key) when there is nothing to show.
    const money = operations?.ok ? pickTodayMoney(operations.value) : null;
    return Response.json(money ? { ...answer, money } : answer, { headers });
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
