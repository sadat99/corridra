// Customer account v18 My Businesses: the profile line of a business, read from the company profile answer the profile
// page already uses (/api/customer-organisation-profiles). A profile is typed by a member of the business and is never
// checked by Corridra (provenance SELF_REPORTED, verified false), so the one trust label it can carry is Self-declared,
// taken from the fixed list of five (lib/quote-cards.ts). A business with no profile written has no trust label at all,
// and an answer that does not read is no line: nothing is guessed.
import { factNameFor, type FactName } from '../quote-cards';

export type BusinessProfileLine = { kind: 'label'; label: FactName } | { kind: 'none' };

/** The most businesses whose profile line is read for one list, so a long list never means a long run of reads. */
export const businessProfileReadLimit = 20;

/** The line for one business, from the answer of its profile read, or null when the answer is not the expected one. */
export function businessProfileLine(
  value: unknown,
  workspaceId: string,
): BusinessProfileLine | null {
  if (!value || typeof value !== 'object') return null;
  const view = value as {
    workspaceId?: unknown;
    provenance?: unknown;
    verified?: unknown;
    profile?: unknown;
  };
  if (view.workspaceId !== workspaceId) return null;
  if (view.profile === null) return { kind: 'none' };
  if (!view.profile || typeof view.profile !== 'object') return null;
  if (view.provenance !== 'SELF_REPORTED' || view.verified !== false) return null;
  const label = factNameFor('self-declared');
  return label ? { kind: 'label', label } : null;
}

/** The words of the second line of a business row, after any count: "profile: Self-declared" or "no profile yet". */
export function businessProfileWords(line: BusinessProfileLine): string {
  return line.kind === 'label' ? `profile: ${line.label}` : 'no profile yet';
}
