import { DomainError, stepUpRequired } from '@corridra/domain';
import { withTenant, type DatabasePool, type RequestContext } from '@corridra/db';

// The Corridra team's read-only view of a customer's withdrawal (CRUD G1). One mission, two facts: whether the request
// behind it is withdrawn right now and when that was recorded. read() never returns the customer's reason; only readDetail()
// can, and only under the ADR-098 cut-over. Nothing is written. Where the withdrawal module is not installed the answer is simply "not withdrawn".
export type WithdrawalSignal = { withdrawn: boolean; at: string | null };
// ADR-098: the signal plus the customer's reason, only when the database says the reason is shared (the request message
// module is installed and open, and the withdrawal was made after its cut-over). Otherwise reason is null, never an error.
export type WithdrawalDetail = WithdrawalSignal & { reason: string | null; shared: boolean };

export class RequestWithdrawalSignalService {
  constructor(private pool: DatabasePool) {}

  read(ctx: RequestContext, missionId: string): Promise<WithdrawalSignal> {
    return withTenant(this.pool, ctx, 'missions.read', async ({ db, role, freshMfa }) => {
      const installed = await db.query(
        "SELECT to_regprocedure('app.mission_request_withdrawal(uuid)') IS NOT NULL AS present",
      );
      if (!installed.rows[0]?.present) return { withdrawn: false, at: null };
      // The database function reads only for these roles and only after a fresh authenticator check, and refuses both
      // the same way. Say which: a reviewer or viewer is told plainly (and their screen does not ask), and a lapsed
      // check is a request to confirm the code in place (401 STEP_UP_REQUIRED).
      if (!['owner', 'admin', 'operator'].includes(role))
        throw new DomainError('Mission access denied', 403);
      if (!freshMfa) throw stepUpRequired();
      const {
        rows: [row],
      } = await db.query('SELECT app.mission_request_withdrawal($1) AS signal', [missionId]);
      const value = row?.signal as { withdrawn?: unknown; at?: unknown } | undefined;
      return value?.withdrawn === true && typeof value.at === 'string'
        ? { withdrawn: true, at: new Date(value.at).toISOString() }
        : { withdrawn: false, at: null };
    });
  }

  // The same checks as read(), then the reason where it is shared. Without the module's read function this is read() with no reason.
  async readDetail(ctx: RequestContext, missionId: string): Promise<WithdrawalDetail> {
    const signal = await this.read(ctx, missionId);
    if (!signal.withdrawn) return { ...signal, reason: null, shared: false };
    return withTenant(this.pool, ctx, 'missions.read', async ({ db, role, freshMfa }) => {
      const installed = await db.query(
        "SELECT to_regprocedure('app.mission_request_withdrawal_detail(uuid)') IS NOT NULL AS present",
      );
      if (!installed.rows[0]?.present) return { ...signal, reason: null, shared: false };
      if (!['owner', 'admin', 'operator'].includes(role))
        throw new DomainError('Mission access denied', 403);
      if (!freshMfa) throw stepUpRequired();
      const {
        rows: [row],
      } = await db.query('SELECT app.mission_request_withdrawal_detail($1) AS detail', [missionId]);
      const value = row?.detail as { shared?: unknown; reason?: unknown } | undefined;
      const shared = value?.shared === true && typeof value.reason === 'string';
      return { ...signal, reason: shared ? (value!.reason as string) : null, shared };
    });
  }
}
