import { z } from 'zod';
export const classification = z.enum([
  'PUBLIC',
  'INTERNAL',
  'CONFIDENTIAL',
  'PERSONAL',
  'SENSITIVE_COMMERCIAL',
  'HIGHLY_RESTRICTED',
]);
export const role = z.enum(['owner', 'admin', 'operator', 'reviewer', 'viewer']);
export type Role = z.infer<typeof role>;
export const evidenceStatus = z.enum([
  'SUBMITTED',
  'UNDER_REVIEW',
  'VERIFIED',
  'REJECTED',
  'EXPIRED',
  'SUPERSEDED',
]);
export type EvidenceStatus = z.infer<typeof evidenceStatus>;
const transitions: Record<EvidenceStatus, readonly EvidenceStatus[]> = {
  SUBMITTED: ['UNDER_REVIEW', 'REJECTED'],
  UNDER_REVIEW: ['VERIFIED', 'REJECTED'],
  VERIFIED: ['EXPIRED', 'SUPERSEDED'],
  REJECTED: [],
  EXPIRED: ['SUPERSEDED'],
  SUPERSEDED: [],
};
export function assertTransition(from: EvidenceStatus, to: EvidenceStatus) {
  if (!transitions[from].includes(to)) throw new DomainError('Invalid evidence transition', 409);
}
export class DomainError extends Error {
  constructor(
    message: string,
    public status = 403,
    public code?: string,
  ) {
    super(message);
  }
}
/**
 * Words that come from Postgres itself (a table, a column, a constraint, a policy, a function) rather than from one of
 * Corridra's own database functions. A refusal whose message matches is never passed on to a person.
 */
export const databaseOwnWords =
  /permission denied|violates|row-level security|relation "|table "|column "|schema "|constraint|policy|\bfunction\b|\bsyntax\b/i;
/** The one code a client uses to open the in-place re-verify dialog and retry (D12). */
export const STEP_UP_REQUIRED = 'STEP_UP_REQUIRED';
/** A refused action that needs a fresh authenticator check. HTTP 401 with code STEP_UP_REQUIRED. */
export function stepUpRequired(message = 'Verify your authenticator again to continue') {
  return new DomainError(message, 401, STEP_UP_REQUIRED);
}
export const purpose = z.enum([
  'synthetic_validation',
  'commercial_qualification',
  'evidence_review',
]);
export const provenance = z.object({
  classification,
  purpose,
  retentionUntil: z.iso.datetime({ offset: true }),
  aiPolicy: z.enum(['DENY', 'PUBLIC_ONLY', 'REVIEW_REQUIRED']),
});
export const sourceInput = provenance
  .extend({
    kind: z.enum(['self_declaration', 'document', 'observation', 'public_record']),
    locator: z.string().min(1).max(500),
    observedAt: z.iso.datetime({ offset: true }),
  })
  .refine(
    (v) => new Date(v.retentionUntil) > new Date(v.observedAt),
    'Retention must follow observation',
  );
export const claimInput = z.object({
  sourceId: z.uuid(),
  statement: z.string().trim().min(1).max(2000),
});
export const permissions = {
  'delivery.read': ['owner', 'admin', 'operator', 'reviewer', 'viewer'],
  // ADR-087 U1: the words a participant, buyer or supplier typed. Every staff role except viewer; *.read stays metadata for all five.
  'delivery.read_body': ['owner', 'admin', 'operator', 'reviewer'],
  'delivery.manage': ['owner', 'admin', 'operator'],
  'delivery.share': ['owner', 'admin'],
  'opportunities.read': ['owner', 'admin', 'operator', 'reviewer', 'viewer'],
  'opportunities.manage': ['owner', 'admin', 'operator'],
  'opportunities.accounting': ['owner', 'admin'],
  'communications.read': ['owner', 'admin', 'operator', 'reviewer', 'viewer'],
  'communications.read_body': ['owner', 'admin', 'operator', 'reviewer'],
  'communications.manage': ['owner', 'admin', 'operator'],
  'communications.approve': ['owner', 'admin'],
  'meetings.read': ['owner', 'admin', 'operator', 'reviewer', 'viewer'],
  'meetings.manage': ['owner', 'admin', 'operator'],
  'research.read': ['owner', 'admin', 'operator', 'reviewer', 'viewer'],
  'research.manage': ['owner', 'admin', 'operator'],
  'research.resolve': ['owner', 'admin', 'reviewer'],
  // Hiding a private contact's details or a private note (CRUD G11). Fresh authenticator check required.
  'research.redact': ['owner', 'admin'],
  'missions.read': ['owner', 'admin', 'operator', 'reviewer', 'viewer'],
  'missions.manage': ['owner', 'admin', 'operator'],
  'trust.read': ['owner', 'admin', 'operator', 'reviewer', 'viewer'],
  'trust.write': ['owner', 'admin', 'operator', 'reviewer'],
  'trust.verify': ['owner', 'admin', 'reviewer'],
  'members.manage': ['owner'],
  'config.manage': ['owner'],
  'audit.read': ['owner', 'admin'],
  // Problem reports (ADR-078): every role may report one; owners and admins triage them with a fresh authenticator check.
  'problems.report': ['owner', 'admin', 'operator', 'reviewer', 'viewer'],
  'problems.triage': ['owner', 'admin'],
  // Reading public programme applications (ADR-080, owner decision 12 Nov 2026): read only, owners and admins with a fresh authenticator check.
  'programme.applications.read': ['owner', 'admin'],
  // The staff Delegations desk of independent organiser programmes (ADR-095 section 1, ADR-084 S6): page metadata and counts only,
  // owners and admins with a fresh authenticator check.
  'programme.desk.read': ['owner', 'admin'],
  // The helper interest register (ADR-0085): owners and admins read the entries and delete one on request, with a fresh authenticator check.
  'helper.interest.read': ['owner', 'admin'],
  'helper.interest.remove': ['owner', 'admin'],
  // Opening a read-only preview of what a customer, delegate or supplier sees. Always logged.
  'viewas.open': ['owner', 'admin'],
} satisfies Record<string, Role[]>;
export type Permission = keyof typeof permissions;
/** Whether a role holds a permission, for reads that keep metadata and drop what a role may not see. */
export function permits(role: Role, permission: Permission) {
  return (permissions[permission] as Role[]).includes(role);
}
export function authorize(role: Role, permission: Permission) {
  if (!permits(role, permission)) throw new DomainError('Access denied');
}
