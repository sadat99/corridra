import { z } from 'zod';
import { withTenant, type DatabasePool, type RequestContext } from '@corridra/db';
import { DomainError, stepUpRequired } from '@corridra/domain';

// The staff Delegations desk of independent organiser programmes (ADR-095 section 1, amending ADR-084 S6). Read only: a
// page of public programmes and one programme with its page history, as page metadata and counts. Owners and admins of the
// staff workspace with a fresh authenticator check (programme.desk.read); the database repeats the session, the role and
// the check, and decides sample or real from the staff workspace, so no scope is accepted. Every answer is parsed against
// the exact shape below, so a field the database might add later never reaches a screen unreviewed. Until the optional
// module operator-delegations-migrations is installed the read answers 503 and nothing else happens.
export const staffProgrammeDeskQuery = z.strictObject({
  after: z.uuid().optional(),
  pageSize: z.coerce.number().int().min(1).max(25).default(25),
});

export const deskPageStates = ['OPEN', 'CLOSED', 'ENDED', 'PAUSED', 'WITHDRAWN'] as const;
const count = z.number().int().min(0);
const time = z.iso.datetime({ offset: true });

const deskProgramme = z.strictObject({
  programmeId: z.uuid(),
  workspaceId: z.uuid(),
  title: z.string(),
  organiser: z.string(),
  address: z.string(),
  pageState: z.enum(deskPageStates),
  pageVersion: z.number().int().min(1),
  publishedAt: time,
  closesAt: time,
  /** The dates the organiser stated for the latest page version. Absent when none were stated. */
  startsOn: z.iso.date().optional(),
  endsOn: z.iso.date().optional(),
  /** Absent when the programme lifecycle module is not installed: unknown, never false. */
  archived: z.boolean().optional(),
  counts: z.strictObject({
    /** Applications by live status, only those made after staff could read applications (ADR-080). */
    applications: z.record(z.string(), count),
    /** Registrations that are still current. */
    registrations: count,
    /** Places held now. Absent when the programme terms module is not installed. */
    places: count.optional(),
    /** The place limit the organiser set. Absent when none is set or the module is not installed. */
    capacity: count.optional(),
  }),
});
export type DeskProgramme = z.infer<typeof deskProgramme>;

const deskPage = z.strictObject({
  programmes: z.array(deskProgramme),
  total: count,
  nextAfter: z.uuid().nullable(),
});
export type DeskPage = z.infer<typeof deskPage>;

const deskDetail = deskProgramme.extend({
  history: z.array(
    z.strictObject({
      version: z.number().int().min(1),
      publishedAt: time,
      closesAt: time,
      withdrawnAt: time.optional(),
    }),
  ),
});
export type DeskDetail = z.infer<typeof deskDetail>;

export const deskUnavailable =
  'Independent programmes are unavailable until the desk module is installed.';

export class StaffProgrammeDesk {
  constructor(private readonly pool: DatabasePool) {}

  /** Whether the desk module is installed: both reads exist. Any failure means no. */
  async offered(): Promise<boolean> {
    try {
      const row = (
        await this.pool.query<{ installed: boolean }>(
          "SELECT to_regprocedure('customer.staff_programme_desk(uuid,integer)') IS NOT NULL AND to_regprocedure('customer.staff_programme_desk_detail(uuid)') IS NOT NULL AS installed",
        )
      ).rows[0];
      return row?.installed === true;
    } catch {
      return false;
    }
  }

  list(ctx: RequestContext, query: unknown): Promise<DeskPage> {
    const q = staffProgrammeDeskQuery.parse(query);
    return this.read(
      ctx,
      'SELECT customer.staff_programme_desk($1,$2) AS result',
      [q.after ?? null, q.pageSize],
      deskPage,
    );
  }

  detail(ctx: RequestContext, programmeId: unknown): Promise<DeskDetail> {
    const id = z.uuid().parse(programmeId);
    return this.read(
      ctx,
      'SELECT customer.staff_programme_desk_detail($1) AS result',
      [id],
      deskDetail,
    );
  }

  private async read<T>(
    ctx: RequestContext,
    statement: string,
    values: unknown[],
    shape: z.ZodType<T>,
  ): Promise<T> {
    try {
      return await withTenant(this.pool, ctx, 'programme.desk.read', async ({ db, freshMfa }) => {
        if (!freshMfa) throw stepUpRequired();
        const answer = (await db.query<{ result: unknown }>(statement, values)).rows[0]?.result;
        const parsed = shape.safeParse(answer);
        // Not a ZodError on purpose: a database answer of the wrong shape is a server fault, never "check your input".
        if (!parsed.success) throw new Error('Programme desk answer does not match its contract');
        return parsed.data;
      });
    } catch (error) {
      const { code } = error as { code?: string };
      if (code === '42883' || code === '3F000')
        throw new DomainError(deskUnavailable, 503, 'unavailable');
      if (code === '42501')
        throw new DomainError('You cannot read independent programmes from this account.', 403);
      if (code === '22023') throw new DomainError('Check the submitted values.', 400);
      throw error;
    }
  }
}
