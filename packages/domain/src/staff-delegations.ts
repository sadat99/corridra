import { z } from 'zod';
import { permits, role as roleSchema } from './index';

// The staff Delegations views (ADR-095 section 1). Pure: no read, no write. The Corridra-managed views are projections of
// the existing DeliveryService.workspace read, cut down to what Delegations shows: programme metadata, each participant's
// reference, mission and stored mission status, and the metadata of published reports and report links. Everything else
// that read carries (the delivery requests and their answers, the mission owners, the company name a participant gave,
// the publication copy and every other free-text body) is dropped here and never leaves the server. No amount, quote,
// contact or contract value is part of any view.

/** The three views of the Delegations page, and who sees each one. The server decides again on every read. */
export type DelegationView = 'corridra' | 'independent' | 'applications';

export function delegationViews(role: string | null | undefined): DelegationView[] {
  const parsed = roleSchema.safeParse(role);
  if (!parsed.success) return [];
  return [
    ...(permits(parsed.data, 'delivery.read') ? (['corridra'] as const) : []),
    ...(permits(parsed.data, 'programme.desk.read')
      ? (['independent', 'applications'] as const)
      : []),
  ];
}

// The parts of DeliveryService.workspace this file reads. Unknown keys are dropped by the parse.
const when = z.union([z.date(), z.string()]).transform((value) => new Date(value).toISOString());
const workspaceRead = z.object({
  programmes: z.array(
    z.object({ id: z.uuid(), name: z.string(), reporting_purpose: z.string(), created_at: when }),
  ),
  programmeTotal: z.number().int().min(0),
  participants: z
    .array(z.object({ reference: z.string(), mission_id: z.uuid(), status: z.string() }))
    .default([]),
  publications: z
    .array(z.object({ id: z.uuid(), mission_id: z.uuid(), created_at: when, revoked: z.boolean() }))
    .default([]),
  links: z
    .array(
      z.object({
        id: z.uuid(),
        audience: z.string(),
        expires_at: when,
        revoked: z.boolean(),
      }),
    )
    .default([]),
});

export type ManagedProgramme = {
  id: string;
  name: string;
  reportingPurpose: string;
  createdAt: string;
};

/** The workspace read returns at most this many participants, publications and links for one programme. */
export const managedRowLimit = 1000;

export type ManagedProgrammeDetail = {
  programme: ManagedProgramme;
  participants: { reference: string; missionId: string; missionStatus: string }[];
  publications: { id: string; missionId: string; createdAt: string; revoked: boolean }[];
  links: { id: string; audience: string; expiresAt: string; revoked: boolean }[];
  /** True when a list reached the read's limit, so the screen says it may not show everything. */
  capped: boolean;
};

const programmeOf = (row: z.infer<typeof workspaceRead>['programmes'][number]) => ({
  id: row.id,
  name: row.name,
  reportingPurpose: row.reporting_purpose,
  createdAt: row.created_at,
});

/** The Corridra-managed programme list: id, name, reporting purpose and created time, with the workspace's total. */
export function managedProgrammeList(workspace: unknown): {
  programmes: ManagedProgramme[];
  programmeTotal: number;
} {
  const read = workspaceRead.parse(workspace);
  return { programmes: read.programmes.map(programmeOf), programmeTotal: read.programmeTotal };
}

/**
 * One Corridra-managed programme, from a workspace read made for that programme. Null when the programme is not on the
 * page of programmes that read returned (an unknown id, or one on another page).
 */
export function managedProgrammeDetail(
  workspace: unknown,
  programmeId: string,
): ManagedProgrammeDetail | null {
  const read = workspaceRead.parse(workspace);
  const programme = read.programmes.find((row) => row.id === programmeId);
  if (!programme) return null;
  return {
    programme: programmeOf(programme),
    participants: read.participants.map((row) => ({
      reference: row.reference,
      missionId: row.mission_id,
      missionStatus: row.status,
    })),
    publications: read.publications.map((row) => ({
      id: row.id,
      missionId: row.mission_id,
      createdAt: row.created_at,
      revoked: row.revoked,
    })),
    links: read.links.map((row) => ({
      id: row.id,
      audience: row.audience,
      expiresAt: row.expires_at,
      revoked: row.revoked,
    })),
    capped: [read.participants, read.publications, read.links].some(
      (rows) => rows.length >= managedRowLimit,
    ),
  };
}

/**
 * Where an independent programme stands by the dates its organiser stated: before the start day, between the two days, or
 * after the end day. Null when no dates were stated. The organiser's own words, not a Corridra record of what happened.
 */
export type StatedDatesPhase = 'upcoming' | 'running' | 'finished';
export function statedDatesPhase(
  startsOn: string | undefined,
  endsOn: string | undefined,
  today: string,
): StatedDatesPhase | null {
  if (!startsOn || !endsOn) return null;
  if (today < startsOn) return 'upcoming';
  if (today > endsOn) return 'finished';
  return 'running';
}

export type IndependentFilter = {
  pageState?: string;
  /** Only where the lifecycle module answered: a programme with no archived field matches neither choice. */
  archived?: boolean;
  dates?: StatedDatesPhase;
};

/** The independent programmes that match every chosen filter. `today` is a calendar day, YYYY-MM-DD. */
export function filterIndependent<
  T extends { pageState: string; archived?: boolean; startsOn?: string; endsOn?: string },
>(programmes: readonly T[], filter: IndependentFilter, today: string): T[] {
  return programmes.filter(
    (programme) =>
      (filter.pageState === undefined || programme.pageState === filter.pageState) &&
      (filter.archived === undefined || programme.archived === filter.archived) &&
      (filter.dates === undefined ||
        statedDatesPhase(programme.startsOn, programme.endsOn, today) === filter.dates),
  );
}
