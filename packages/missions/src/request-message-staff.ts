import { z } from 'zod';
import { DomainError, stepUpRequired } from '@corridra/domain';
import { withTenant, type DatabasePool, type RequestContext } from '@corridra/db';

// The Corridra team's read-only view of what a customer wrote on a request (ADR-098): messages and free questions with
// their files, labelled "Customer". The team answers with the existing reply path; nothing here writes. Files are shown
// with the scan state BYPASSED, which the screens word as "not scanned". The storage reference is for the download route
// only and never reaches a screen. Where the module is not installed the answer is simply "nothing".
const file = z.object({
  id: z.uuid(),
  name: z.string(),
  mime: z.string(),
  bytes: z.number(),
  scanStatus: z.literal('BYPASSED'),
  at: z.string(),
});
const entry = z.object({
  id: z.uuid(),
  kind: z.enum(['message', 'question']),
  author: z.literal('Customer'),
  body: z.string(),
  at: z.string(),
  files: z.array(file),
});
const list = z.object({ missionId: z.uuid(), items: z.array(entry) });
const reference = z.object({
  id: z.uuid(),
  requestId: z.uuid(),
  name: z.string(),
  mime: z.string(),
  bytes: z.number(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  storageRef: z.string(),
  scanStatus: z.literal('BYPASSED'),
});
export type StaffCustomerMessage = z.infer<typeof entry>;
export type StaffMessageFileReference = z.infer<typeof reference>;

export class RequestMessageStaffService {
  constructor(private pool: DatabasePool) {}

  // The database function reads only for owner, admin and operator after a fresh authenticator check, and refuses both the
  // same way. Say which: a reviewer or viewer is told plainly, and a lapsed check is a request to confirm the code in place.
  private async guard(
    role: string,
    freshMfa: boolean,
    db: { query: (text: string) => Promise<{ rows: { present: boolean }[] }> },
  ) {
    const installed = await db.query(
      "SELECT to_regprocedure('app.mission_customer_messages(uuid)') IS NOT NULL AS present",
    );
    if (!installed.rows[0]?.present) return false;
    if (!['owner', 'admin', 'operator'].includes(role))
      throw new DomainError('Mission access denied', 403);
    if (!freshMfa) throw stepUpRequired();
    return true;
  }

  read(ctx: RequestContext, missionId: string) {
    return withTenant(this.pool, ctx, 'missions.read', async ({ db, role, freshMfa }) => {
      if (!(await this.guard(role, freshMfa, db))) return { missionId, items: [] };
      const {
        rows: [row],
      } = await db.query('SELECT app.mission_customer_messages($1) AS r', [missionId]);
      return list.parse(row?.r);
    });
  }

  fileReference(ctx: RequestContext, fileId: string) {
    return withTenant(this.pool, ctx, 'missions.read', async ({ db, role, freshMfa }) => {
      if (!(await this.guard(role, freshMfa, db)))
        throw new DomainError('Mission access denied', 403);
      const {
        rows: [row],
      } = await db.query('SELECT app.mission_message_file($1) AS r', [fileId]);
      return reference.parse(row?.r);
    });
  }
}
