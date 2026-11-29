import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import type { DatabasePool } from './index';
import { migrateOnce } from './migration-run';

// ADR-097. Explicit optional installation of stage marks: one append-only staff record that the Visit stage of a request is
// not needed (and its undo), and one customer read that returns stage names only. It writes no mark and changes no existing
// row, policy or function. It never applies the real-use schema itself: when that schema is not current it stops with a
// plain message and writes nothing. The rollback folder is never applied here. No runtime request receives this owner
// connection.
export function migrateMissionStageMarks(pool: DatabasePool) {
  return migrateOnce(pool, 'migrateMissionStageMarks', () => migrateMissionStageMarksRun(pool));
}

async function migrateMissionStageMarksRun(pool: DatabasePool) {
  const directory = new URL('../mission-stage-mark-migrations/', import.meta.url);
  const sources = new Map<string, { sql: string; hash: string }>();
  for (const name of (await readdir(directory)).filter((name) => name.endsWith('.sql')).sort()) {
    const sql = await readFile(new URL(name, directory), 'utf8');
    sources.set(name, { sql, hash: createHash('sha256').update(sql).digest('hex') });
  }
  const realUse = new Map<string, string>();
  const realUseDirectory = new URL('../customer-real-use-migrations/', import.meta.url);
  for (const name of (await readdir(realUseDirectory)).filter((name) => name.endsWith('.sql')))
    realUse.set(
      name,
      createHash('sha256')
        .update(await readFile(new URL(name, realUseDirectory), 'utf8'))
        .digest('hex'),
    );
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    await db.query("SELECT pg_advisory_xact_lock(hashtext('corridra:migrations'))");
    const registry = await db.query<{ present: boolean }>(
      "SELECT to_regclass('customer_real_use_migrations.applied') IS NOT NULL AS present",
    );
    const done = registry.rows[0]?.present
      ? (
          await db.query<{ name: string; sha256: string }>(
            'SELECT name,sha256 FROM customer_real_use_migrations.applied',
          )
        ).rows
      : [];
    for (const [name, hash] of realUse)
      if (!done.some((row) => row.name === name && row.sha256 === hash))
        throw new Error(
          'The customer real-use schema is not current, so stage marks were not installed. Install the real-use schema first (real_use_action install).',
        );
    await db.query('CREATE SCHEMA IF NOT EXISTS mission_stage_mark_migrations');
    await db.query(
      'REVOKE ALL ON SCHEMA mission_stage_mark_migrations FROM PUBLIC,corridra_runtime,corridra_auth',
    );
    await db.query(
      'CREATE TABLE IF NOT EXISTS mission_stage_mark_migrations.applied(name text PRIMARY KEY,sha256 text NOT NULL,applied_at timestamptz NOT NULL DEFAULT now())',
    );
    const applied = await db.query<{ name: string; sha256: string }>(
      'SELECT name,sha256 FROM mission_stage_mark_migrations.applied ORDER BY name',
    );
    for (const row of applied.rows)
      if (sources.get(row.name)?.hash !== row.sha256)
        throw new Error('Stage marks migration history mismatch');
    for (const [name, source] of sources) {
      if (applied.rows.some((row) => row.name === name)) continue;
      await db.query(source.sql);
      await db.query(
        'INSERT INTO mission_stage_mark_migrations.applied(name,sha256) VALUES($1,$2)',
        [name, source.hash],
      );
    }
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}
