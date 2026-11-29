import type { DeskDetail, DeskPage, DeskProgramme } from '@corridra/auth/staff-programme-desk';
import type { ManagedProgramme, ManagedProgrammeDetail } from '@corridra/domain/staff-delegations';
import { programmePagesWords } from '../../../lib/i18n/programme-pages-words';
import { wsLane3En as words } from '../../../lib/i18n/ws/ws-lane3';
import {
  ActionError,
  isStepUpRequired,
  readJson,
  stepUpReadMessage,
  withStepUp,
} from '../../../lib/ux/step-up';
import { workspaceQuery } from '../../../lib/ux/shells';

// The browser side of the staff Delegations reads (ADR-095 section 1). Reads only: there is no write in this file. The
// server and the database decide who may read; a refusal is only told. The independent reads need a fresh
// authenticator check, so they ask for the code in place (withStepUp) and read again once it is given.
export type ManagedOverview = {
  view: 'corridra';
  role: string;
  programmes: ManagedProgramme[];
  programmeTotal: number;
};
export type IndependentOverview = { view: 'independent' } & DeskPage;
export type ManagedProgrammeAnswer = { kind: 'corridra' } & ManagedProgrammeDetail;
export type IndependentProgrammeAnswer = { kind: 'independent' } & DeskDetail;

const route = '/api/team-delegations';
const url = (action: string, params: Record<string, string>) =>
  `${route}/${action}?${new URLSearchParams(params).toString()}`;
const get = (fetcher: typeof fetch, address: string) =>
  fetcher(address, { cache: 'no-store', credentials: 'same-origin' });

/** The Delegations page of a workspace, and the address of one programme on it. */
export const delegationsHref = (tenant: string) => '/operator/delegations' + workspaceQuery(tenant);
export function programmeHref(
  kind: 'corridra' | 'independent',
  tenant: string,
  id: string,
  offset = 0,
) {
  const query = new URLSearchParams({ workspace: tenant });
  if (offset > 0) query.set('page', String(offset));
  return `/operator/delegations/${kind}/${encodeURIComponent(id)}?${query.toString()}`;
}

export async function readManaged(
  tenant: string,
  offset: number,
  fetcher: typeof fetch = fetch,
): Promise<ManagedOverview> {
  const answer = await readJson<ManagedOverview>(
    await get(fetcher, url('overview', { tenant, view: 'corridra', offset: String(offset) })),
  );
  if (!Array.isArray(answer?.programmes) || typeof answer.programmeTotal !== 'number')
    throw new ActionError(words['l3.del.managed.failed'], 502);
  return answer;
}

export async function readIndependent(
  tenant: string,
  after: string | null,
  fetcher: typeof fetch = fetch,
): Promise<IndependentOverview> {
  const params: Record<string, string> = { tenant, view: 'independent' };
  if (after) params.after = after;
  const answer = await withStepUp(async () =>
    readJson<IndependentOverview>(await get(fetcher, url('overview', params))),
  );
  if (!Array.isArray(answer?.programmes) || typeof answer.total !== 'number')
    throw new ActionError(words['l3.del.independent.failed'], 502);
  return answer;
}

export async function readManagedProgramme(
  tenant: string,
  id: string,
  offset: number,
  fetcher: typeof fetch = fetch,
): Promise<ManagedProgrammeAnswer> {
  const answer = await readJson<ManagedProgrammeAnswer>(
    await get(fetcher, url('programme', { tenant, kind: 'corridra', id, offset: String(offset) })),
  );
  if (!answer?.programme || !Array.isArray(answer.participants))
    throw new ActionError(words['l3.del.detail.failed'], 502);
  return answer;
}

export async function readIndependentProgramme(
  tenant: string,
  id: string,
  fetcher: typeof fetch = fetch,
): Promise<IndependentProgrammeAnswer> {
  const answer = await withStepUp(async () =>
    readJson<IndependentProgrammeAnswer>(
      await get(fetcher, url('programme', { tenant, kind: 'independent', id })),
    ),
  );
  if (!answer?.counts || !Array.isArray(answer.history))
    throw new ActionError(words['l3.del.detail.failed'], 502);
  return answer;
}

/**
 * A list after a read of more rows: a row already shown is replaced in place by its fresh copy, and a row not seen
 * before is added at the end. A keyset page read after the list moved can repeat a row; it is never shown twice.
 */
export function mergeById<T, K extends keyof T>(
  current: readonly T[],
  fresh: readonly T[],
  key: K,
): T[] {
  const latest = new Map(fresh.map((row) => [row[key], row] as const));
  const merged = current.map((row) => latest.get(row[key]) ?? row);
  const seen = new Set(current.map((row) => row[key]));
  for (const row of fresh)
    if (!seen.has(row[key])) {
      seen.add(row[key]);
      merged.push(latest.get(row[key]) ?? row);
    }
  return merged;
}

/** The status of a failed read and the sentence to show: the server's own words when it sent some. */
export function readFailure(error: unknown, fallback: string): { status: number; text: string } {
  // The person closed the authenticator check: a read changes nothing, so it says so.
  if (isStepUpRequired(error)) return { status: 401, text: stepUpReadMessage };
  if (error instanceof ActionError)
    return { status: error.status, text: error.message || fallback };
  return { status: 0, text: fallback };
}

/** A calendar day (YYYY-MM-DD) as "12 Apr 2027", read as that day wherever the reader is. */
export const dayOf = (day: string) => day + 'T00:00:00Z';

/** The organiser's page state in the words the organiser reads on their own page. */
export const pageStateWords = (state: string) =>
  programmePagesWords[`pp.state.${state}` as keyof typeof programmePagesWords] ?? state;

/** The total of an independent programme's applications, from its counts by status. */
export const applicationTotal = (programme: Pick<DeskProgramme, 'counts'>) =>
  Object.values(programme.counts.applications).reduce((sum, n) => sum + n, 0);
