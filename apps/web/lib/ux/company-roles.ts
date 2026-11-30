// Customer account v18 Companies (gap spec 7.2 and 7.3): the role of a company and its trust words, read from what the
// approved report contexts already hold. Nothing is guessed: a role comes only from `classifyObjective` (an objective
// that names exactly one family), and a trust word only from the five fixed trust labels.
import { classifyObjective } from '../work-items/classify';
import { factNameFor, type FactName } from '../quote-cards';

export type CompanyRole = 'source' | 'sell';
export type CompanyRoleFilter = 'all' | CompanyRole;

/** The words of the role cell, and of the filter segments (plural), in the canvas order. */
export const companyRoleWords: Record<CompanyRole, string> = { source: 'Supplier', sell: 'Buyer' };
export const companyFilterWords: Record<CompanyRoleFilter, string> = {
  all: 'All',
  source: 'Suppliers',
  sell: 'Buyers',
};
export const companyFilterOrder: readonly CompanyRoleFilter[] = ['all', 'source', 'sell'];
/** What the role cell says when no context names a role. */
export const companyRoleUnknown = 'Not stated';

/** The roles a company's contexts name: SOURCE is a supplier, SELL is a buyer, anything else names nothing. */
export function companyRoles(contexts: readonly { objective: string }[]): CompanyRole[] {
  const found = new Set<CompanyRole>();
  for (const context of contexts) {
    const family = classifyObjective(context.objective);
    if (family === 'SOURCE') found.add('source');
    if (family === 'SELL') found.add('sell');
  }
  return (['source', 'sell'] as const).filter((role) => found.has(role));
}

/** The role cell: the real roles in words, or "Not stated" when no context classifies. */
export function companyRoleText(roles: readonly CompanyRole[]): string {
  return roles.length ? roles.map((role) => companyRoleWords[role]).join(', ') : companyRoleUnknown;
}

/** How far checked: the stored words as one of the five trust labels, or null (never a new label). */
export function companyTrustLabel(verification: string): FactName | null {
  return factNameFor(verification);
}
