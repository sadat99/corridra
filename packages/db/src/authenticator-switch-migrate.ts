import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import type { DatabasePool } from './index';
import { migrateOnce } from './migration-run';

// ADR-100. Explicit optional installation of the staff authenticator switch. Installing changes no behaviour: the switch
// starts as "required". Changing it is a database owner call to identity.set_authenticator_required(boolean,text).
export function migrateAuthenticatorSwitch(pool: DatabasePool) {
  return migrateOnce(pool, 'migrateAuthenticatorSwitch', () => migrateAuthenticatorSwitchRun(pool));
}

async function migrateAuthenticatorSwitchRun(pool: DatabasePool) {
  const directory = new URL('../authenticator-switch-migrations/', import.meta.url);
  const names = (await readdir(directory)).filter((name) => name.endsWith('.sql')).sort();
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    await db.query("SELECT pg_advisory_xact_lock(hashtext('corridra:migrations'))");
    await db.query('CREATE SCHEMA IF NOT EXISTS authenticator_switch_migrations');
    await db.query(
      'REVOKE ALL ON SCHEMA authenticator_switch_migrations FROM PUBLIC,corridra_runtime,corridra_auth',
    );
    await db.query(
      'CREATE TABLE IF NOT EXISTS authenticator_switch_migrations.applied(name text PRIMARY KEY,sha256 text NOT NULL,applied_at timestamptz NOT NULL DEFAULT now())',
    );
    const applied = await db.query<{ name: string; sha256: string }>(
      'SELECT name,sha256 FROM authenticator_switch_migrations.applied',
    );
    for (const name of names) {
      const sql = await readFile(new URL(name, directory), 'utf8');
      const hash = createHash('sha256').update(sql).digest('hex');
      const done = applied.rows.find((row) => row.name === name);
      if (done && done.sha256 !== hash)
        throw new Error('Authenticator switch migration history mismatch');
      if (done) continue;
      await db.query(sql);
      await db.query(
        'INSERT INTO authenticator_switch_migrations.applied(name,sha256) VALUES($1,$2)',
        [name, hash],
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
