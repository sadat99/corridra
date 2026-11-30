// Saved requests under the business Acting for (customer account v18). Pure, so the rules are tested without a browser.
import { forBusiness } from '../../lib/ux/acting-for-choice';

type Saved = { id: string; workspaceId: string; withdrawn?: boolean };

/**
 * The loaded saved requests of the chosen business (all of them with none chosen) and the withdrawn count. Withdrawals
 * the person has on pages not loaded yet are counted only with no business chosen: such a withdrawal has no business to
 * count it under, so a chosen business counts the loaded ones, and the page says so.
 */
export function scopeSavedRequests<T extends Saved>(
  requests: readonly T[],
  businessId: string | null,
  withdrawnIds: readonly string[],
) {
  const ofBusiness = forBusiness(requests, businessId);
  const loadedWithdrawn = ofBusiness.filter((one) => one.withdrawn === true);
  const withdrawnCount = businessId
    ? loadedWithdrawn.length
    : new Set([...withdrawnIds, ...loadedWithdrawn.map((one) => one.id)]).size;
  return { ofBusiness, loadedWithdrawn, withdrawnCount };
}

/** The line for an empty list: it says when a chosen business has none among what is loaded, never "none yet" alone. */
export function emptySavedWords({
  showFilter,
  filter,
  business,
  anyLoaded,
  more,
}: {
  showFilter: boolean;
  filter: 'active' | 'withdrawn';
  business: boolean;
  anyLoaded: boolean;
  more: boolean;
}): string {
  if (showFilter && filter === 'withdrawn') return 'No withdrawn requests.';
  if (showFilter) return 'No active requests. The ones you withdrew are under Withdrawn.';
  if (business && anyLoaded)
    return more
      ? 'No saved requests for this business among the ones loaded. Choose Load More Saved Requests to look further.'
      : 'No saved requests for this business.';
  return 'No saved requests yet. Choose a workspace to send your first one.';
}
