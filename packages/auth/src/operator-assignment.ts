import { databaseOwnWords, DomainError, stepUpRequired } from '@corridra/domain';
import {
  bulkAssignCommand,
  nextActionCommand,
  serviceTargetCommand,
  type BulkAssignResult,
} from '@corridra/domain/operator-assignment';
import {
  withTenant,
  type DatabaseClient,
  type DatabasePool,
  type RequestContext,
} from '@corridra/db';
import { z } from 'zod';

// ADR-094: team assignment (bulk assignment, service targets, next-action versions, the intake placeholder flag and the
// count-only Today reads). The database functions of the operator-assignment module decide every rule and every role;
// this service parses input, says plainly why a call was refused and maps a stale version to the current record. Where
// the module is not installed every read says so ("not_installed") and every write is refused with 503, never a guess.
export type CountValue = { n: number; reason?: undefined } | { n: null; reason: string };
export type AssignmentFlags = {
  missionId: string;
  eligibleOwner: boolean;
  intakePlaceholder: boolean;
  held: boolean;
  targetAt: string | null;
  targetBreached: boolean | null;
};
export type TodayAssignmentCounts = {
  placeholderMissions: CountValue;
  targetBreaches: CountValue;
  erasureOpen: CountValue;
  problemReportsOpen: CountValue;
  /** Missions whose customer withdrew the request, as ids only, or null with the reason. */
  withdrawalSignals: { ids: string[]; reason?: undefined } | { ids: null; reason: string };
};
export type Stale<T> = { state: 'stale'; current: T };
export type Saved<T> = { state: 'saved'; replayed: boolean } & T;
export type AssignmentHistory = {
  installed: boolean;
  /** What the server lets this person do on this mission; the screen shows only these. */
  can: { setTarget: boolean; changeNextAction: boolean };
  target: { version: number; targetAt: string | null };
  targets: { version: number; targetAt: string; reason: string; setBy: string; at: string }[];
  nextActions: {
    missionVersion: number;
    nextAction: string;
    dueAt: string;
    reason: string;
    setBy: string;
    at: string;
  }[];
  assignments: {
    batchId: string;
    actorId: string;
    at: string;
    previousOwnerId: string;
    newOwnerId: string;
    reason: string;
  }[];
};

const flagIds = z.array(z.uuid()).max(100);
const missionId = z.uuid();
const written = new Set(['42501', '23514', '23505', '22023', 'P0002']);

/**
 * A refusal from one of the module's own functions, in its own plain words; anything else, including words that read
 * like the database's own, is not passed on.
 */
function refusal(error: unknown): never {
  const e = error as { code?: unknown; message?: unknown } | null;
  const code = typeof e?.code === 'string' ? e.code : '';
  const message = typeof e?.message === 'string' ? e.message : '';
  if (!written.has(code) || !message || message.length > 200 || databaseOwnWords.test(message))
    throw error;
  if (code === '42501' && message === 'Verify your authenticator again to continue')
    throw stepUpRequired();
  const status =
    code === '42501'
      ? 403
      : code === 'P0002'
        ? 404
        : code === '22023'
          ? 400
          : code === '23514' && /after the commitment/.test(message)
            ? 422
            : 409;
  throw new DomainError(message, status);
}

async function installed(db: DatabaseClient) {
  const {
    rows: [row],
  } = await db.query<{ present: boolean }>(
    "SELECT to_regprocedure('app.operator_today_counts()') IS NOT NULL AS present",
  );
  return row?.present === true;
}
const notInstalled = () => new DomainError('Team assignment is not installed yet', 503);
const iso = (value: unknown) => (value == null ? null : new Date(String(value)).toISOString());

export class OperatorAssignmentService {
  constructor(private pool: DatabasePool) {}

  /** ADR-094 D2. Owner or admin with a fresh authenticator check; an exact result per mission, never a summary. */
  async bulkAssign(ctx: RequestContext, input: unknown): Promise<BulkAssignResult> {
    const value = bulkAssignCommand.parse(input);
    return withTenant(this.pool, ctx, 'missions.manage', async ({ db, role, freshMfa }) => {
      if (!(await installed(db))) throw notInstalled();
      if (role !== 'owner' && role !== 'admin')
        throw new DomainError('Only an owner or admin can assign missions in bulk', 403);
      if (!freshMfa) throw stepUpRequired();
      try {
        const {
          rows: [row],
        } = await db.query<{ answer: BulkAssignResult }>(
          'SELECT app.bulk_assign_missions($1,$2,$3,$4::jsonb) AS answer',
          [value.commandId, value.ownerId, value.reason, JSON.stringify(value.items)],
        );
        const answer = row!.answer;
        const tally: Record<string, number> = {};
        for (const result of answer.results)
          tally[result.outcome] = (tally[result.outcome] ?? 0) + 1;
        console.info(
          JSON.stringify({
            event: 'bulk_assign_result',
            correlationId: ctx.correlationId,
            replayed: answer.replayed,
            ...tally,
          }),
        );
        return answer;
      } catch (error) {
        refusal(error);
      }
    });
  }

  /** ADR-094 D3. Owner or admin; a stale target version answers the current target and writes nothing. */
  async setServiceTarget(
    ctx: RequestContext,
    input: unknown,
  ): Promise<
    | Saved<{ targetVersion: number; targetAt: string }>
    | Stale<{ targetVersion: number; targetAt: string | null }>
  > {
    const value = serviceTargetCommand.parse(input);
    return withTenant(this.pool, ctx, 'missions.manage', async ({ db }) => {
      if (!(await installed(db))) throw notInstalled();
      try {
        const {
          rows: [row],
        } = await db.query(
          'SELECT app.set_mission_service_target($1,$2,$3,$4::timestamptz,$5) AS answer',
          [
            value.commandId,
            value.missionId,
            value.expectedTargetVersion,
            value.targetAt,
            value.reason,
          ],
        );
        const answer = row!.answer as {
          state: 'saved' | 'stale';
          replayed?: boolean;
          targetVersion: number;
          targetAt: string | null;
        };
        if (answer.state === 'stale')
          return {
            state: 'stale',
            current: { targetVersion: answer.targetVersion, targetAt: iso(answer.targetAt) },
          };
        return {
          state: 'saved',
          replayed: answer.replayed === true,
          targetVersion: answer.targetVersion,
          targetAt: iso(answer.targetAt)!,
        };
      } catch (error) {
        refusal(error);
      }
    });
  }

  /** ADR-094 D3. The accountable owner, or an owner or admin; a stale mission version answers the current record. */
  async setNextAction(
    ctx: RequestContext,
    input: unknown,
  ): Promise<
    | Saved<{ version: number }>
    | Stale<{ version: number; nextAction: string; dueAt: string | null }>
  > {
    const value = nextActionCommand.parse(input);
    return withTenant(this.pool, ctx, 'missions.manage', async ({ db }) => {
      if (!(await installed(db))) throw notInstalled();
      try {
        const {
          rows: [row],
        } = await db.query(
          'SELECT app.set_mission_next_action($1,$2,$3,$4,$5::timestamptz,$6) AS answer',
          [
            value.commandId,
            value.missionId,
            value.expectedVersion,
            value.nextAction,
            value.dueAt,
            value.reason,
          ],
        );
        const answer = row!.answer as {
          state: 'saved' | 'stale';
          replayed?: boolean;
          version: number;
          nextAction?: string;
          dueAt?: string;
        };
        if (answer.state === 'stale')
          return {
            state: 'stale',
            current: {
              version: answer.version,
              nextAction: answer.nextAction ?? '',
              dueAt: iso(answer.dueAt),
            },
          };
        return { state: 'saved', replayed: answer.replayed === true, version: answer.version };
      } catch (error) {
        refusal(error);
      }
    });
  }

  /** Target, next-action and assignment versions of one mission, newest first, and what this person may change. */
  async history(ctx: RequestContext, id: string): Promise<AssignmentHistory> {
    const mission = missionId.parse(id);
    return withTenant(this.pool, ctx, 'missions.read', async ({ db, role, actorId, tenantId }) => {
      const {
        rows: [m],
      } = await db.query<{ owner_id: string; status: string }>(
        'SELECT owner_id,status FROM app.mission WHERE tenant_id=$1 AND id=$2',
        [tenantId, mission],
      );
      if (!m) throw new DomainError('Mission not found', 404);
      const lead = role === 'owner' || role === 'admin';
      const open = !['CLOSED', 'CANCELLED'].includes(m.status);
      const empty: AssignmentHistory = {
        installed: false,
        can: { setTarget: false, changeNextAction: false },
        target: { version: 0, targetAt: null },
        targets: [],
        nextActions: [],
        assignments: [],
      };
      if (!(await installed(db))) return empty;
      // One client, so the three reads run one after another.
      const targets = await db.query(
        'SELECT version,target_at,reason,set_by,created_at FROM app.mission_service_target WHERE tenant_id=$1 AND mission_id=$2 ORDER BY version DESC LIMIT 50',
        [tenantId, mission],
      );
      const nextActions = await db.query(
        'SELECT mission_version,next_action,due_at,reason,set_by,created_at FROM app.mission_next_action_version WHERE tenant_id=$1 AND mission_id=$2 ORDER BY mission_version DESC LIMIT 50',
        [tenantId, mission],
      );
      const assignments = await db.query(
        `SELECT b.id,b.actor_id,b.created_at,r.previous_owner_id,b.new_owner_id,b.reason FROM app.mission_assignment_result r
             JOIN app.mission_assignment_batch b ON b.tenant_id=r.tenant_id AND b.id=r.batch_id
             WHERE r.tenant_id=$1 AND r.mission_id=$2 AND r.outcome='ASSIGNED' ORDER BY b.created_at DESC LIMIT 50`,
        [tenantId, mission],
      );
      const head = targets.rows[0];
      return {
        installed: true,
        can: {
          setTarget: open && lead,
          changeNextAction: open && (lead || (role === 'operator' && m.owner_id === actorId)),
        },
        target: { version: head ? Number(head.version) : 0, targetAt: iso(head?.target_at) },
        targets: targets.rows.map((row) => ({
          version: Number(row.version),
          targetAt: iso(row.target_at)!,
          reason: row.reason,
          setBy: row.set_by,
          at: iso(row.created_at)!,
        })),
        nextActions: nextActions.rows.map((row) => ({
          missionVersion: Number(row.mission_version),
          nextAction: row.next_action,
          dueAt: iso(row.due_at)!,
          reason: row.reason,
          setBy: row.set_by,
          at: iso(row.created_at)!,
        })),
        assignments: assignments.rows.map((row) => ({
          batchId: row.id,
          actorId: row.actor_id,
          at: iso(row.created_at)!,
          previousOwnerId: row.previous_owner_id,
          newOwnerId: row.new_owner_id,
          reason: row.reason,
        })),
      };
    });
  }

  /** ADR-094 D1: booleans and the commitment time of up to 100 missions, or null when the module is not installed. */
  async flags(ctx: RequestContext, ids: string[]): Promise<AssignmentFlags[] | null> {
    const list = flagIds.parse(ids);
    return withTenant(this.pool, ctx, 'missions.read', async ({ db }) => {
      if (!(await installed(db))) return null;
      if (!list.length) return [];
      try {
        const { rows } = await db.query('SELECT * FROM app.mission_assignment_flags($1::uuid[])', [
          list,
        ]);
        return rows.map((row) => ({
          missionId: row.mission_id,
          eligibleOwner: row.eligible_owner === true,
          intakePlaceholder: row.intake_placeholder === true,
          held: row.held === true,
          targetAt: iso(row.target_at),
          targetBreached: row.target_breached ?? null,
        }));
      } catch (error) {
        refusal(error);
      }
    });
  }

  /**
   * ADR-094 D4 and Guardian G76 Q7: whether the customer withdrew the request behind one mission, as a boolean only and
   * with no authenticator check. Null when it cannot be said: a module not installed, a role that does not read it, or
   * an operator on a mission someone else owns (never "not withdrawn" in its place). The date and the detail stay
   * behind the fresh check of the existing withdrawal read.
   */
  async withdrawalRequested(ctx: RequestContext, id: string): Promise<boolean | null> {
    const mission = missionId.parse(id);
    return withTenant(this.pool, ctx, 'missions.read', async ({ db }) => {
      if (!(await installed(db))) return null;
      try {
        const {
          rows: [row],
        } = await db.query<{ requested: boolean | null }>(
          'SELECT app.mission_withdrawal_requested($1) AS requested',
          [mission],
        );
        return typeof row?.requested === 'boolean' ? row.requested : null;
      } catch (error) {
        refusal(error);
      }
    });
  }

  /** ADR-094 D1 and D4: whole-team counts for Today, with no authenticator check and no words or identities. */
  async todayCounts(ctx: RequestContext): Promise<TodayAssignmentCounts | null> {
    return withTenant(this.pool, ctx, 'missions.read', async ({ db }) => {
      if (!(await installed(db))) return null;
      try {
        const {
          rows: [row],
        } = await db.query('SELECT app.operator_today_counts() AS counts', []);
        const c = row!.counts as Record<string, unknown>;
        const count = (value: unknown, fallback: string): CountValue => {
          if (typeof value === 'number') return { n: value };
          const record = value as { n?: unknown; reason?: unknown } | null;
          if (record && typeof record.n === 'number') return { n: record.n };
          return {
            n: null,
            reason: typeof record?.reason === 'string' ? record.reason : fallback,
          };
        };
        const signals = c.withdrawalSignals as { ids?: unknown; reason?: unknown } | null;
        return {
          placeholderMissions: count(c.placeholderMissions, 'role'),
          targetBreaches: count(c.targetBreaches, 'failed'),
          erasureOpen: count(c.erasureOpen, 'failed'),
          problemReportsOpen: count(c.problemReportsOpen, 'failed'),
          withdrawalSignals: Array.isArray(signals?.ids)
            ? { ids: signals.ids.map(String) }
            : {
                ids: null,
                reason: typeof signals?.reason === 'string' ? signals.reason : 'failed',
              },
        };
      } catch (error) {
        refusal(error);
      }
    });
  }
}
