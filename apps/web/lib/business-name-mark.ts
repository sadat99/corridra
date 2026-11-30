import { realCustomerInput } from '@corridra/domain/customer-input-mode';

/**
 * The name of a business as the account draws it. CQ-56: a made-up example business says so in a live account. A real
 * business, and any business while the account runs on samples, keeps its name exactly. Display only.
 */
export function markedBusinessName(name: string, synthetic: boolean | undefined): string {
  return realCustomerInput() && synthetic && !name.includes('(madeup)') ? name + ' (madeup)' : name;
}
