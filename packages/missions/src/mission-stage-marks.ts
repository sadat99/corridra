import { createHash, randomUUID } from 'node:crypto';
import {
  withTenant,
  type DatabaseClient,
  type DatabasePool,
  type RequestContext,
} from '@corridra/db';
import { DomainError, stepUpRequired } from '@corridra/domain';
import { missionStageMark, type MissionStageMarkInput } from '@corridra/domain/missions';

// ADR-097: the staff record that the Visit stage of a mission is not needed, and its undo, written as a new version each
// time and never rewritten. The database is the authority: its policies decide who may read and add a mark, and its guard
// refuses a mark once a visit stage was entered or the mission is cancelled, a double mark, an undo of nothing and a stale
// version. This service gives the command its shape, its permission, its fresh authenticator check and its idempotence.
// Before the module is installed every read says so and every mark is refused; nothing is guessed.
export type StageMark = 'not_needed' | 'needed';
export type StageMarkHistoryRow = {
  mark: StageMark;
  version: number;
  reason: string;
  createdBy: string;
  createdAt: string;
};
export type StageMarkState =
  | { installed: false }
  | {
      installed: true;
      current: { mark: StageMark; version: number } | null;
      history: StageMarkHistoryRow[];
    };
export type StageMarkOutcome = {
  replayed: boolean;
  id: string;
  mark: StageMark;
  version: number;
};

// Newest first; a mark and its undo each need a fresh check, so a mission gathers few rows, but a read never grows unbounded.
const historyLimit = 100;
const unavailable = 'Stage marks are unavailable';
const changedMeanwhile = 'The stage mark changed meanwhile. Reload and try again';
const commandReused = 'That command id was already used for a different mark';

const inputHash = (value: MissionStageMarkInput) =>
  createHash('sha256')
    .update(
      JSON.stringify([
        value.missionId,
        value.stage,
        value.mark,
        value.reason,
        value.expectedVersion,
      ]),
    )
    .digest('hex');

async function installed(db: DatabaseClient) {
  const row = (
    await db.query<{ present: boolean }>(
      "SELECT to_regprocedure('app.mission_stage_marks_installed()') IS NOT NULL AS present",
    )
  ).rows[0];
  return row?.present === true;
}

async function missionExists(db: DatabaseClient, tenantId: string, missionId: string) {
  const found = await db.query('SELECT 1 FROM app.mission WHERE tenant_id=$1 AND id=$2', [
    tenantId,
    missionId,
  ]);
  if (!found.rowCount) throw new DomainError('Mission not found', 404);
}

// The stored answer of one command in this workspace, or null. The same command with any other input is refused.
async function replay(
  db: DatabaseClient,
  tenantId: string,
  commandId: string,
  hash: string,
): Promise<StageMarkOutcome | null> {
  const row = (
    await db.query<{ id: string; mark: StageMark; version: number; input_hash: string }>(
      'SELECT id,mark,version,input_hash FROM app.mission_stage_mark WHERE tenant_id=$1 AND command_id=$2',
      [tenantId, commandId],
    )
  ).rows[0];
  if (!row) return null;
  if (row.input_hash !== hash) throw new DomainError(commandReused, 409);
  return { replayed: true, id: row.id, mark: row.mark, version: row.version };
}

const codeOf = (error: unknown) => (error as { code?: unknown } | null)?.code;

export class MissionStageMarkService {
  constructor(private pool: DatabasePool) {}

  read(ctx: RequestContext, missionId: string): Promise<StageMarkState> {
    return withTenant(this.pool, ctx, 'missions.read', async ({ db, tenantId }) => {
      if (!(await installed(db))) return { installed: false };
      await missionExists(db, tenantId, missionId);
      const rows = (
        await db.query<{
          mark: StageMark;
          version: number;
          reason: string;
          created_by: string;
          created_at: Date;
        }>(
          `SELECT mark,version,reason,created_by,created_at FROM app.mission_stage_mark
           WHERE tenant_id=$1 AND mission_id=$2 AND stage='visit' ORDER BY version DESC LIMIT $3`,
          [tenantId, missionId, historyLimit],
        )
      ).rows;
      const newest = rows[0];
      return {
        installed: true,
        current: newest ? { mark: newest.mark, version: newest.version } : null,
        history: rows.map((row) => ({
          mark: row.mark,
          version: row.version,
          reason: row.reason,
          createdBy: row.created_by,
          createdAt: row.created_at.toISOString(),
        })),
      };
    });
  }

  async record(ctx: RequestContext, input: unknown): Promise<StageMarkOutcome> {
    const value = missionStageMark.parse(input);
    const hash = inputHash(value);
    return withTenant(
      this.pool,
      ctx,
      'missions.manage',
      async ({ db, tenantId, actorId, freshMfa }) => {
        if (!(await installed(db))) throw new DomainError(unavailable, 503);
        if (!freshMfa) throw stepUpRequired();
        // The lock the database guard takes, taken before the replay lookup, so a retry sent while the first attempt is
        // still being written waits for it and is answered with its stored result.
        // Lower case, as the database writes a uuid into the guard's key.
        await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
          `mission-stage-mark:${tenantId.toLowerCase()}:${value.missionId}`,
        ]);
        const earlier = await replay(db, tenantId, value.commandId, hash);
        if (earlier) return earlier;
        await missionExists(db, tenantId, value.missionId);
        const id = randomUUID();
        const version = value.expectedVersion + 1;
        // A savepoint, so a command id taken meanwhile in this workspace can still be answered with its stored result.
        await db.query('SAVEPOINT stage_mark');
        try {
          await db.query(
            `INSERT INTO app.mission_stage_mark(id,tenant_id,mission_id,stage,mark,version,reason,command_id,input_hash,created_by)
             VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
            [
              id,
              tenantId,
              value.missionId,
              value.stage,
              value.mark,
              version,
              value.reason,
              value.commandId,
              hash,
              actorId,
            ],
          );
        } catch (error) {
          await db.query('ROLLBACK TO SAVEPOINT stage_mark');
          if (codeOf(error) === '40001') throw new DomainError(changedMeanwhile, 409);
          if (codeOf(error) === '23505') {
            const raced = await replay(db, tenantId, value.commandId, hash);
            if (raced) return raced;
            throw new DomainError(changedMeanwhile, 409);
          }
          throw error;
        }
        return { replayed: false, id, mark: value.mark, version };
      },
    );
  }
}
