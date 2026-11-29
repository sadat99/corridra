import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { realStaffFixture } from './real-staff-fixture';
import { migrateCustomerInvoicingReal } from '../../packages/db/src/customer-invoicing-real-migrate';
import { configureRealBilling } from '../../packages/auth/src/customer-billing-real-configuration';
import { configureRealInvoicing } from '../../packages/auth/src/customer-invoicing-real-configuration';
import { CustomerBillingStaffService } from '../../packages/delivery/src/customer-billing-staff';
import { CustomerRealInvoicingStaffService } from '../../packages/delivery/src/customer-invoicing-real-staff';

// Option D Lane 4, PR C, on a real database: moving the plans, invoices and payments controls to Money changed where
// they are drawn, not who may read them. In one real workspace each of the five staff roles asks directly for the two
// reads the Money hub makes (the plan list and the real invoices waiting), as a hand-made request would: the owner and
// the admin are answered, the operator, reviewer and viewer are refused by the database, and an owner or admin whose
// authenticator check is older than five minutes is refused too until they confirm it again.
const issuer =
  'https://ep-lane4-money-fixture.neonauth.c-5.eu-central-1.aws.neon.tech/corridra/auth';
type Role = 'owner' | 'admin' | 'operator' | 'reviewer' | 'viewer';
let s: Awaited<ReturnType<typeof realStaffFixture>>;
let billing: CustomerBillingStaffService;
let invoices: CustomerRealInvoicingStaffService;
const members = {} as Record<
  Role,
  { sessionId: string; ctx: { token: string; tenantId: string; purpose: string } }
>;

// A staff member of the real intake workspace in the given role, signed in with a fresh authenticator check.
async function addMember(role: Role) {
  const id = randomUUID();
  const identityId = randomUUID();
  const token = randomBytes(32).toString('hex');
  const sessionId = randomUUID();
  const client = await s.f.owner.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      "SELECT set_config('corridra.bootstrap_actor',$1,true),set_config('corridra.correlation_id',$2,true),set_config('corridra.causation_id',$3,true)",
      [s.f.serviceId, randomUUID(), randomUUID()],
    );
    await client.query(
      'INSERT INTO identity."user"(id,name,email,"emailVerified","twoFactorEnabled") VALUES($1,$2,$3,true,true)',
      [identityId, 'Money ' + role, `money-${role}-${id.slice(0, 8)}@example.invalid`],
    );
    await client.query(
      "INSERT INTO identity.principal(id,identity_id,operating_country) VALUES($1,$2,'DE')",
      [id, identityId],
    );
    await client.query(
      'INSERT INTO identity.session(id,"userId",token,"expiresAt") VALUES($1,$2,$3,now()+interval \'1 hour\')',
      [sessionId, identityId, token],
    );
    await client.query("INSERT INTO identity.assurance VALUES($1,now(),'totp')", [sessionId]);
    await client.query(
      `INSERT INTO app.membership(tenant_id,user_id,role,allowed_purposes,allowed_classifications,allowed_countries)
      SELECT tenant_id,$3,$4,allowed_purposes,allowed_classifications,allowed_countries FROM app.membership WHERE tenant_id=$1 AND user_id=$2`,
      [s.intakeTenantId, s.f.users.owner.id, id, role],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  return {
    sessionId,
    ctx: { token, tenantId: s.intakeTenantId, purpose: 'commercial_qualification' },
  };
}
const verifiedAgo = (sessionId: string, minutes: number) =>
  s.f.owner.query(
    'UPDATE identity.assurance SET verified_at=now()-make_interval(mins => $2) WHERE session_id=$1',
    [sessionId, minutes],
  );
const reads = (ctx: { token: string; tenantId: string; purpose: string }) =>
  Promise.allSettled([billing.list(ctx), invoices.pending(ctx)]);

beforeAll(async () => {
  s = await realStaffFixture(issuer, 'lane4-money-fixture-secret');
  vi.stubEnv('CORRIDRA_CUSTOMER_WORKSPACES_ENABLED', 'true');
  vi.stubEnv('CORRIDRA_CUSTOMER_BILLING_ENABLED', 'true');
  vi.stubEnv('CORRIDRA_CUSTOMER_REAL_BILLING_ENABLED', 'true');
  vi.stubEnv('CORRIDRA_CUSTOMER_REAL_INVOICING_ENABLED', 'true');
  await migrateCustomerInvoicingReal(s.f.owner);
  await configureRealBilling(s.f.owner, {
    enabled: true,
    reason: 'Local fixture control for the lane 4 money role checks',
  });
  await configureRealInvoicing(s.f.owner, {
    enabled: true,
    reason: 'Local fixture control for the lane 4 money role checks',
  });
  billing = new CustomerBillingStaffService(
    s.f.runtime,
    () => process.env.CORRIDRA_CUSTOMER_REAL_BILLING_ENABLED === 'true',
  );
  invoices = new CustomerRealInvoicingStaffService(s.f.runtime);
  for (const role of ['owner', 'admin', 'operator', 'reviewer', 'viewer'] as const)
    members[role] = await addMember(role);
}, 300000);
afterAll(async () => {
  await s?.f.close();
  vi.unstubAllEnvs();
});

describe('the Money billing reads, asked for directly by each role', () => {
  it('answers the owner and the admin of the real workspace', async () => {
    for (const role of ['owner', 'admin'] as const) {
      const [plans, waiting] = await reads(members[role].ctx);
      expect(plans.status, role).toBe('fulfilled');
      expect(waiting.status, role).toBe('fulfilled');
      if (plans.status === 'fulfilled') expect(plans.value).toMatchObject({ synthetic: false });
      if (waiting.status === 'fulfilled')
        expect(waiting.value).toMatchObject({ secondApproverRequired: true });
    }
  });
  it('refuses the operator, the reviewer and the viewer, each a member of the same workspace', async () => {
    for (const role of ['operator', 'reviewer', 'viewer'] as const) {
      // A refusal for the role, not for a missing membership.
      const membership = await s.f.owner.query(
        'SELECT count(*)::int n FROM app.membership WHERE tenant_id=$1 AND role=$2',
        [s.intakeTenantId, role],
      );
      expect(membership.rows[0].n, role).toBeGreaterThan(0);
      const results = await reads(members[role].ctx);
      expect(
        results.map((r) => r.status),
        role,
      ).toEqual(['rejected', 'rejected']);
    }
  });
  it('refuses an owner and an admin whose authenticator check has lapsed, and answers again once it is confirmed', async () => {
    for (const role of ['owner', 'admin'] as const) {
      await verifiedAgo(members[role].sessionId, 6);
      expect(
        (await reads(members[role].ctx)).map((r) => r.status),
        `${role} lapsed`,
      ).toEqual(['rejected', 'rejected']);
      await verifiedAgo(members[role].sessionId, 0);
      expect(
        (await reads(members[role].ctx)).map((r) => r.status),
        `${role} confirmed`,
      ).toEqual(['fulfilled', 'fulfilled']);
    }
  });
});
