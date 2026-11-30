// The approved companies read (GET /api/customer-companies), as the list and the company page both use it: the page
// shape, its validator, the one fetch, how a response is told apart and how pages of the same company are joined. Pure
// helpers only; the privacy lifecycle (clearing, the 60 second window) is in app/account/companies/company-scope.ts.
import { customerProvenanceAllowed } from '@corridra/domain/customer-input-mode';

export type Context = {
  resourceId: string;
  targetId: string;
  missionTitle: string;
  objective: string;
  company: string;
  country: string;
  fit: string;
  rationale: string;
  uncertainty: string;
  gaps: string;
  verification: string;
  expiresAt: string;
};
export type Company = { id: string; contexts: Context[] };
export type CompanyPage = {
  companies: Company[];
  nextAfter: string | null;
  scopesRead: number;
  unavailableScopes: number;
  expiresAt: string | null;
  synthetic: boolean;
};

/** A company id is the 64 hex characters the read gives; anything else is never looked up. */
export const companyIdPattern = /^[a-f0-9]{64}$/;
/** A loaded scope is kept for at most this long (or until the read's own expiry, if that is earlier). */
export const companyScopeWindowMs = 60000;
/**
 * The company page walks at most this many pages (of five reports each) of the read; more pages than this is a failed read.
 * The read has no by-id route, so one visit costs one request per page: at most this many, and exactly one per page walked
 * (the page starts one walk per visit and a second is not started while one is in flight). Every request is counted by
 * the route's per-client hourly budget, which the Companies list and the public intake share: 6 requests an hour per client
 * in synthetic mode (app.intake_budget($1,6), packages/missions/src/index.ts) and 120 in real mode (customer.real_request_budget).
 * A read by company id would make one request; it needs ADR-096 or ADR-097 server work, not a change here.
 */
export const companyWalkPageCap = 20;

const uuid = (s: unknown): s is string =>
  typeof s === 'string' &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
const date = (s: unknown): s is string => typeof s === 'string' && Number.isFinite(Date.parse(s));

export function validCompanyPage(value: unknown): value is CompanyPage {
  if (!value || typeof value !== 'object') return false;
  const p = value as CompanyPage;
  if (
    !customerProvenanceAllowed(p.synthetic) ||
    !Array.isArray(p.companies) ||
    p.companies.length > 150 ||
    !(p.nextAfter === null || uuid(p.nextAfter)) ||
    !Number.isInteger(p.scopesRead) ||
    p.scopesRead < 0 ||
    p.scopesRead > 5 ||
    !Number.isInteger(p.unavailableScopes) ||
    p.unavailableScopes < 0 ||
    p.unavailableScopes > p.scopesRead ||
    !(p.expiresAt === null || date(p.expiresAt))
  )
    return false;
  let contexts = 0;
  const ids = new Set<string>();
  for (const company of p.companies) {
    if (
      !company ||
      typeof company.id !== 'string' ||
      !companyIdPattern.test(company.id) ||
      ids.has(company.id) ||
      !Array.isArray(company.contexts) ||
      !company.contexts.length ||
      company.contexts.length > 150
    )
      return false;
    ids.add(company.id);
    const scopes = new Set<string>();
    for (const c of company.contexts) {
      if (
        !c ||
        !uuid(c.resourceId) ||
        !uuid(c.targetId) ||
        !date(c.expiresAt) ||
        Date.parse(c.expiresAt) <= Date.now() ||
        (p.expiresAt !== null && Date.parse(p.expiresAt) > Date.parse(c.expiresAt)) ||
        ![
          'missionTitle',
          'objective',
          'company',
          'country',
          'fit',
          'rationale',
          'uncertainty',
          'gaps',
          'verification',
        ].every(
          (k) =>
            typeof c[k as keyof Context] === 'string' &&
            (c[k as keyof Context] as string).length >= 1 &&
            (c[k as keyof Context] as string).length <= 2000,
        )
      )
        return false;
      const key = c.resourceId + ':' + c.targetId;
      if (scopes.has(key)) return false;
      scopes.add(key);
      contexts++;
    }
  }
  return contexts <= 150 && (p.companies.length === 0 || p.expiresAt !== null);
}

/**
 * Is this read a page the person may be shown: well formed, not already expired, and a cursor not seen before (a
 * repeated cursor would loop). `after` is the cursor this page was asked with.
 */
export function acceptableCompanyPage(
  data: unknown,
  after: string | undefined,
  seenCursors: ReadonlySet<string>,
): data is CompanyPage {
  return (
    validCompanyPage(data) &&
    !(data.expiresAt !== null && Date.parse(data.expiresAt) <= Date.now()) &&
    !(data.nextAfter !== null && (data.nextAfter === after || seenCursors.has(data.nextAfter)))
  );
}

/** The moment a loaded page stops being shown: its own expiry or the window, whichever is earlier. */
export const companyPageDeadline = (expiresAt: string | null) =>
  expiresAt === null
    ? Date.now() + companyScopeWindowMs
    : Math.min(Date.parse(expiresAt), Date.now() + companyScopeWindowMs);

/** One page of the approved companies read, for this person only (never cached, never stored). */
export function fetchCompanyPage(
  subject: string,
  issuer: string,
  after: string | undefined,
  signal: AbortSignal,
): Promise<Response> {
  return fetch('/api/customer-companies' + (after ? '?after=' + encodeURIComponent(after) : ''), {
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      'x-corridra-customer-subject': subject,
      'x-corridra-customer-issuer': issuer,
    },
    signal,
  });
}

/** What a response says before its body is read: not allowed, module off, a failure, or a page to read. */
export function companyReadOutcome(
  response: Pick<Response, 'status' | 'ok'>,
): 'denied' | 'unavailable' | 'failed' | 'page' {
  if ([401, 403, 409].includes(response.status)) return 'denied';
  if (response.status === 503) return 'unavailable';
  return response.ok ? 'page' : 'failed';
}

/** Joins a later page into the companies already loaded: a company met again gains only the contexts it lacks. */
export function joinCompanyPages(old: readonly Company[], incoming: readonly Company[]): Company[] {
  const joined = new Map(old.map((c) => [c.id, c]));
  for (const company of incoming) {
    const prior = joined.get(company.id);
    const contexts = prior
      ? [
          ...prior.contexts,
          ...company.contexts.filter(
            (c) =>
              !prior.contexts.some(
                (p) => p.resourceId === c.resourceId && p.targetId === c.targetId,
              ),
          ),
        ]
      : company.contexts;
    joined.set(company.id, { id: company.id, contexts });
  }
  return [...joined.values()];
}
