// Customer account v18: the journey words of the canvas (owner, 29 Nov 2026, "Canvas journey words": "use Buying /
// Selling / Delegations everywhere"). Only the v18 pages use them; with CORRIDRA_UX_ACCOUNT_V18 at "false" every page
// keeps its earlier words (Sourcing, Selling, Organising and Source, Sell, Organise). The keys are the existing journey
// values, so nothing is classified differently: only the words change.
export type V18Journey = 'source' | 'sell' | 'organise';

export const v18JourneyWords: Record<V18Journey, string> = {
  source: 'Buying',
  sell: 'Selling',
  organise: 'Delegations',
};

/** The same words by work family, for lists that carry the family (lib/work-items/types.ts). */
export const v18FamilyWords: Record<'SOURCE' | 'SELL' | 'ORGANISE', string> = {
  SOURCE: v18JourneyWords.source,
  SELL: v18JourneyWords.sell,
  ORGANISE: v18JourneyWords.organise,
};

/** My Work's Requests filter on v18: the journey words, in the canvas order (All, Buying, Selling, Delegations, then Other). */
export const v18WorkFilterLabels = {
  all: 'All',
  source: v18JourneyWords.source,
  sell: v18JourneyWords.sell,
  organise: v18JourneyWords.organise,
  other: 'Other',
} as const;
export const v18WorkFilterOrder = ['all', 'source', 'sell', 'organise', 'other'] as const;

/** My Work's status filter on v18 (canvas, 3 Dec 2026), in the order drawn. The keys are `workStatusFilters`. */
export const v18StatusFilterLabels = {
  all: 'All',
  needs: 'Needs You',
  active: 'Active',
  closed: 'Closed',
} as const;

/** The words of the empty, error and filter states of Home's In progress and My Work's Requests (canvas, 3 Dec 2026). */
export const v18ListWords = {
  filterEmpty: 'Nothing here. Try another filter.',
  noRequestsTitle: 'No requests yet',
  noRequestsLine: 'Start one and it will show up here.',
  loadError: 'We could not load your work. Try again.',
  searchLabel: 'Search your requests',
  /** A draft is a row of the list: this word is its status, and Continue is what the row does. */
  draft: 'Draft',
} as const;

/**
 * A segment's count on v18 (My Work): the number as is when the page holds the whole list, "N+" when the list may be
 * longer than what was read. A list nobody read has no count at all, so callers pass undefined instead of a number.
 */
export function v18Count(count: number, partial: boolean): string {
  return partial ? `${count}+` : String(count);
}
