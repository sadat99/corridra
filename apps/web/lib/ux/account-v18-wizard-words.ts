// Customer account v18: the words of the six-step New Request dialog (canvas wizard, owner 3 Dec 2026). English only,
// no em dashes, actions in Title Case. The keys are the choice keys of wizard-v18-model.ts; the domain values they map to
// live there, so a word can change without changing what is stored. With CORRIDRA_UX_ACCOUNT_V18 at "false" none of
// these words is read: the five-step request form keeps its own.
export type WizardGoalKey = 'source' | 'sell' | 'delegation';

type GoalCopy = {
  label: string;
  hint: string;
  whereTitle: string;
  typeTitle: string;
  detailsTitle: string;
  types: Record<string, { label: string; hint: string }>;
  outcomes: Record<string, string>;
};

export const wizardGoalCopy: Record<WizardGoalKey, GoalCopy> = {
  source: {
    label: 'Source suppliers',
    hint: 'Find and meet suppliers abroad',
    whereTitle: 'Where do you want to source from?',
    typeTitle: 'What do you need?',
    detailsTitle: 'Tell us what you need',
    types: {
      fabric: { label: 'Fabric and materials', hint: 'Yarn, denim, trims' },
      machinery: { label: 'Machinery', hint: 'Sewing, cutting, finishing' },
      finished: { label: 'Finished products', hint: 'Ready-made goods' },
    },
    outcomes: {
      intros: 'Relevant supplier introductions',
      visits: 'Supplier visits',
      quotes: 'Price quotes',
    },
  },
  sell: {
    label: 'Sell abroad',
    hint: 'Find buyers and partners in a new market',
    whereTitle: 'Where do you want to sell?',
    typeTitle: 'What do you sell?',
    detailsTitle: 'Tell us what you sell',
    types: {
      textiles: { label: 'Textiles and garments', hint: 'Clothing and fabric' },
      home: { label: 'Home goods', hint: 'Towels, linen, decor' },
      other: { label: 'Other products', hint: 'Anything else' },
    },
    outcomes: {
      intros: 'Buyer introductions',
      meetings: 'Meetings with buyers',
      feedback: 'Market feedback',
    },
  },
  delegation: {
    label: 'Run a delegation',
    hint: 'Bring a group to meet partners, run by Corridra',
    whereTitle: 'Where is the delegation going?',
    typeTitle: 'What kind of delegation?',
    detailsTitle: 'Tell us about the group',
    types: {
      visiting: {
        label: 'Buyers visiting suppliers',
        hint: 'Your buyers meet suppliers abroad',
      },
      meeting: {
        label: 'Suppliers meeting buyers',
        hint: 'Your suppliers meet buyers abroad',
      },
      fair: { label: 'Trade fair visit', hint: 'A group visit to a fair' },
    },
    outcomes: {
      programme: 'A proposed programme',
      agenda: 'Local agenda and hosts',
      meetings: 'Meetings arranged for the group',
    },
  },
};

export const wizardGoalOrder: readonly WizardGoalKey[] = ['source', 'sell', 'delegation'];

/**
 * The countries offered as cards, in the canvas order, each with its flag where the flag policy has one (nine places; India
 * and Vietnam have none, so they show the name only). Anything else is chosen from the list under the cards.
 */
export const wizardCountries: readonly { name: string; mark: 'cn' | 'gb' | null }[] = [
  { name: 'China', mark: 'cn' },
  { name: 'India', mark: null },
  { name: 'Vietnam', mark: null },
  { name: 'United Kingdom', mark: 'gb' },
];

export const wizardWords = {
  dialogLabel: 'New request',
  stepOf: (step: number) => `Step ${step} of 6`,
  close: 'Close',
  back: 'Back',
  next: 'Continue',
  send: 'Send Request',
  sending: 'Sending…',
  // The owner's vocabulary rule (23 Nov 2026) keeps the word "draft" off customer screens, so the canvas hint reads "saved".
  draftHelp: 'Closing saves your request in My Work',
  draftSaved: 'Saved in My Work.',
  draftNotSaved: 'Your answers were not saved.',
  draftSaveFailed: 'We could not save your request. Your answers are kept. Try closing again.',
  openMyWork: 'Open My Work',
  continueRequest: 'Continue Request',
  loadingDraft: 'Loading your saved request.',
  draftLoadFailed: 'We could not open your saved request. Start a new request instead.',
  draftConflict: 'This changed while you were here. We refreshed it.',
  goalTitle: 'What do you want to do?',
  goalHint: 'Pick one. You can change it before you send.',
  whereHint: 'Pick one country. More can be added later.',
  anotherCountry: 'Another country',
  chooseCountry: 'Choose a country',
  typeHint: 'Pick the closest one.',
  outcomesTitle: 'What would help most?',
  outcomesHint: 'Choose any that apply.',
  detailsHint: 'A few lines is enough. Quantity, quality, timing.',
  detailsPlaceholder: 'Type here',
  reviewTitle: 'Check and send',
  reviewHint: 'This goes to the Corridra team. Nothing is charged.',
  consent: 'I understand this is a request, not an order, a confirmed meeting or a contract.',
  fromAccount: (business: string) => `from your account · acting for ${business}`,
  goalChanged: 'Your choices were updated for the new goal.',
  reasons: {
    goal: 'Pick one to continue',
    where: 'Pick a country to continue',
    type: 'Pick one to continue',
    outcomes: 'Pick at least one to continue',
    details: 'Add a few words',
    consent: 'Tick to send',
  },
  errors: {
    send: 'We could not send your request. Your answers are kept. Try again.',
    denied: 'Pick a business in Acting for, then try again.',
    conflict: 'This request was already sent. Open it in My Work.',
    notClosed:
      'Your request was sent, but its saved copy could not be closed. Select Send Request again to finish.',
  },
  summary: {
    eyebrow: 'Your request',
    actingFor: 'Acting for',
    empty: 'Your answers appear here as you go.',
    goal: 'Goal',
    where: 'Where',
    type: 'Type',
    outcomes: 'Outcomes',
    details: 'Details',
    added: 'Added',
  },
} as const;

/** The step titles that do not depend on the goal, by step index (0 to 5); the goal-led ones come from the goal copy. */
export function wizardStepTitle(step: number, goal: WizardGoalKey | null): string {
  if (step === 0) return wizardWords.goalTitle;
  if (step === 3) return wizardWords.outcomesTitle;
  if (step === 5) return wizardWords.reviewTitle;
  // Before a goal is chosen no later step can open; the first goal's words are a safe fallback for the heading only.
  const copy = wizardGoalCopy[goal ?? 'source'];
  return step === 1 ? copy.whereTitle : step === 2 ? copy.typeTitle : copy.detailsTitle;
}

/** The title a draft carries (it is the My Work row's name). Goal first, then where, never longer than the server allows. */
export function wizardDraftTitle(goal: WizardGoalKey, country: string): string {
  const base =
    goal === 'source' ? 'Source suppliers' : goal === 'sell' ? 'Sell abroad' : 'Run a delegation';
  return (country ? `${base} in ${country}` : base).slice(0, 120);
}
