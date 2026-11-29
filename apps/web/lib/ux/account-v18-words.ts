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
