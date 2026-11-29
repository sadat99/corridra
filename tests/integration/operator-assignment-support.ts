import { randomBytes, randomUUID } from 'node:crypto';
import { fixture } from './support';
import { MissionService } from '../../packages/missions/src/index';
import { configureSyntheticIntake } from '../../packages/missions/src/bootstrap';
import { migrateCustomerRealUse } from '../../packages/db/src/customer-real-use-migrate';
import { migrateOperatorAssignment } from '../../packages/db/src/operator-assignment-migrate';
import { OperatorAssignmentService } from '../../packages/auth/src/operator-assignment';
import type { RequestContext } from '../../packages/db/src/index';

// ADR-094 test set-up: the base schema, the real-use modules and the team assignment module on one throwaway database,
// with the sample intake owned by the fixture owner (so every intake mission starts as an intake placeholder) and an
// admin added beside the fixture's owner, operator, reviewer and viewer.
export type AssignmentFixture = Awaited<ReturnType<typeof assignmentFixture>>;

export async function assignmentFixture(options: { install?: boolean; realUse?: boolean } = {}) {
  const f = await fixture();
  if (options.realUse !== false) await migrateCustomerRealUse(f.owner);
  if (options.install !== false) await migrateOperatorAssignment(f.owner);
  await configureSyntheticIntake(f.owner, f.tenantA, f.users.owner.id);
  const missions = new MissionService(f.runtime, 'operator-assignment-test-only-secret');
  const service = new OperatorAssignmentService(f.runtime);

  /** A schema-owner write attributed to the fixture's service identity, as offline set-up is. */
  async function asService(sql: string, args: unknown[] = []) {
    const db = await f.owner.connect();
    try {
      await db.query('BEGIN');
      await db.query(
        `SELECT set_config('corridra.bootstrap_actor',$1,true),set_config('corridra.correlation_id',$2,true),
         set_config('corridra.causation_id',$3,true)`,
        [f.serviceId, randomUUID(), randomUUID()],
      );
      const result = await db.query(sql, args);
      await db.query('COMMIT');
      return result;
    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    } finally {
      db.release();
    }
  }

  /** One more signed-in team member with a fresh authenticator check. */
  async function member(tenant: string, role: string, label = role) {
    const id = randomUUID();
    const identityId = randomUUID();
    const token = randomBytes(32).toString('hex');
    const sessionId = randomUUID();
    await f.owner.query(
      'INSERT INTO identity."user"(id,name,email,"emailVerified","twoFactorEnabled") VALUES($1,$2,$3,true,true)',
      [identityId, `Synthetic ${label}`, `${id}@example.invalid`],
    );
    await f.owner.query(
      "INSERT INTO identity.principal(id,identity_id,operating_country) VALUES($1,$2,'DE')",
      [id, identityId],
    );
    await f.owner.query(
      'INSERT INTO identity.session(id,"userId",token,"expiresAt") VALUES($1,$2,$3,now()+interval \'1 hour\')',
      [sessionId, identityId, token],
    );
    await f.owner.query("INSERT INTO identity.assurance VALUES($1,now(),'totp')", [sessionId]);
    await asService('INSERT INTO app.membership(tenant_id,user_id,role) VALUES($1,$2,$3)', [
      tenant,
      id,
      role,
    ]);
    const ctx: RequestContext = { token, tenantId: tenant, purpose: 'synthetic_validation' };
    return { id, sessionId, ctx };
  }

  const admin = await member(f.tenantA, 'admin');

  /** A sample intake mission: still a draft at version 1, owned by the intake owner (the fixture owner). */
  async function intakeMission(company = 'Example Test Company') {
    const made = await missions.submit(randomUUID(), {
      objective: 'Sell in a new market',
      market: 'Spain',
      attendance: 'No',
      startDate: '',
      endDate: '',
      timezone: 'Europe/Madrid',
      offer: `Sample hotel towels for distributors ${randomUUID()}`,
      website: 'https://example.invalid/catalogue',
      outcomes: ['Relevant meetings'],
      notes: 'Sample test only',
      name: 'Test Person',
      company,
      email: 'mission@example.invalid',
      acknowledged: true,
    });
    return made.id as string;
  }

  /** Stale or fresh: the authenticator check of a session, moved back past (or into) the five-minute window. */
  async function checkedAgo(sessionId: string, minutes: number) {
    await f.owner.query(
      'UPDATE identity.assurance SET verified_at=now()-make_interval(mins=>$2) WHERE session_id=$1',
      [sessionId, minutes],
    );
  }

  const mission = async (id: string) =>
    (await f.owner.query('SELECT * FROM app.mission WHERE id=$1', [id])).rows[0] as {
      id: string;
      version: number;
      owner_id: string;
      next_action: string;
      due_at: Date;
      status: string;
    };

  /** A mission command as the existing individual command takes it. */
  const command = (
    id: string,
    version: number,
    action: string,
    ownerId: string,
    dueAt = new Date(Date.now() + 86400000).toISOString(),
  ) => ({
    id,
    version,
    action,
    commandId: randomUUID(),
    reason: 'Reviewed the sample brief',
    ownerId,
    nextAction: 'Confirm target requirements',
    dueAt,
    marketCode: 'ES',
    targetProfile: 'Hospitality distributors interested in hotel towels',
  });

  return {
    f,
    missions,
    service,
    admin,
    member,
    asService,
    intakeMission,
    checkedAgo,
    mission,
    command,
  };
}

export const inDays = (days: number) => new Date(Date.now() + days * 86400000).toISOString();
