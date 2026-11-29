import { z } from 'zod';
import { CustomerSessionBoundary } from './customer-session';
import { customerRequestsEnabled } from './customer-requests';
export function customerRequestDetailsEnabled(env: NodeJS.ProcessEnv = process.env) {
  return customerRequestsEnabled(env) && env.CORRIDRA_CUSTOMER_REQUEST_DETAILS_ENABLED === 'true';
}
export class CustomerRequestDetailService extends CustomerSessionBoundary {
  async detail(input: unknown, expectedSubject?: string, expectedIssuer?: string) {
    const id = z.uuid().parse(input);
    return this.transaction(
      async (db) => {
        const result = await db.query('SELECT customer.private_request_detail($1) AS result', [id]);
        return result.rows[0].result;
      },
      expectedSubject,
      expectedIssuer,
    );
  }

  // ADR-097: the same detail for the one request page, with the stages the team marked not needed when the stage marks
  // module is installed. Only an available request is asked, inside a savepoint: when the read is absent or fails for any
  // reason the detail is answered exactly as `detail` answers it, without a `stages` key. Lists keep calling `detail`.
  async detailWithStages(input: unknown, expectedSubject?: string, expectedIssuer?: string) {
    const id = z.uuid().parse(input);
    return this.transaction(
      async (db) => {
        const result = await db.query('SELECT customer.private_request_detail($1) AS result', [id]);
        const detail = result.rows[0].result;
        if (detail?.available !== true) return detail;
        await db.query('SAVEPOINT stage_marks');
        try {
          const present = await db.query<{ present: boolean }>(
            "SELECT to_regprocedure('customer.request_stage_marks(uuid)') IS NOT NULL AS present",
          );
          if (!present.rows[0]?.present) {
            await db.query('RELEASE SAVEPOINT stage_marks');
            return detail;
          }
          const marks = await db.query<{ marks: { notNeeded?: unknown } }>(
            'SELECT customer.request_stage_marks($1) AS marks',
            [id],
          );
          await db.query('RELEASE SAVEPOINT stage_marks');
          const notNeeded = stageNames.safeParse(marks.rows[0]?.marks?.notNeeded);
          return notNeeded.success ? { ...detail, stages: { notNeeded: notNeeded.data } } : detail;
        } catch {
          await db.query('ROLLBACK TO SAVEPOINT stage_marks');
          return detail;
        }
      },
      expectedSubject,
      expectedIssuer,
    );
  }
}
// The stage names the customer read may answer; anything else is not shown.
const stageNames = z.array(z.literal('visit')).max(1);
