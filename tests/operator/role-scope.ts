import { randomUUID } from 'node:crypto';
import { Pool } from '../../packages/db/src/index';

/**
 * A sample workspace where the browser test person has the given role, made when none exists yet under this name, so a
 * spec that needs a viewer, reviewer or admin does not depend on another spec (same rows and bootstrap settings as
 * ordinary-operator-scope.ts). Returns the workspace id.
 */
export async function ensureRoleScope(
  principalId: string,
  ownerPassword: string,
  role: 'admin' | 'operator' | 'reviewer' | 'viewer',
) {
  const name = `Option D reach ${role}`;
  const db = new Pool({
    host: '127.0.0.1',
    port: 54329,
    database: 'corridra_browser',
    user: 'postgres',
    password: ownerPassword,
  });
  try {
    const known = await db.query(
      'SELECT t.id FROM app.tenant t JOIN app.membership m ON m.tenant_id=t.id WHERE t.name=$1 AND m.user_id=$2 AND m.role=$3 AND m.revoked_at IS NULL LIMIT 1',
      [name, principalId, role],
    );
    if (known.rows[0]) return known.rows[0].id as string;
    const tenant = randomUUID();
    const actor = randomUUID();
    await db.query('BEGIN');
    try {
      await db.query(
        "INSERT INTO identity.principal(id,kind,operating_country) VALUES($1,'service','DE')",
        [actor],
      );
      await db.query(
        "SELECT set_config('corridra.bootstrap_actor',$1,true),set_config('corridra.correlation_id',$2,true),set_config('corridra.causation_id',$3,true)",
        [actor, randomUUID(), randomUUID()],
      );
      await db.query('INSERT INTO app.tenant(id,name,synthetic) VALUES($1,$2,true)', [
        tenant,
        name,
      ]);
      await db.query('INSERT INTO app.membership(tenant_id,user_id,role) VALUES($1,$2,$3)', [
        tenant,
        principalId,
        role,
      ]);
      await db.query('COMMIT');
    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    }
    return tenant;
  } finally {
    await db.end();
  }
}
