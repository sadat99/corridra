// Customer account v18 New Request dialog: the answers, the rules and the mapping to the records that already exist. Pure
// functions, no browser, so the rules are tested without a screen. Nothing here is stored beyond the existing mission
// draft (family, objective, market, outcomes, offer, requirement lines, contact) and the existing request brief; the
// choice keys below are not stored, only the words they stand for.
import type {
  DraftFormValues,
  MissionDraftFamily,
  SourcingContext,
} from '@corridra/domain/mission-drafts';
import type { MissionBrief } from '@corridra/domain/missions';
import { wizardDraftTitle, wizardGoalCopy, type WizardGoalKey } from './account-v18-wizard-words';

export type { WizardGoalKey };
export const wizardSteps = 6;
/** The requirement lines that carry the type and the outcome words, so the original request shows them as chosen. */
export const typeLabelKey = 'Type';
export const outcomesLabelKey = 'Outcomes wanted';

type Outcome = MissionBrief['outcomes'][number];
type GoalMap = {
  family: MissionDraftFamily;
  objective: MissionBrief['objective'];
  types: { key: string; context?: SourcingContext }[];
  // Each goal maps its three outcomes to three different existing outcome values, so no two collapse into one.
  outcomes: { key: string; domain: Outcome }[];
};

export const wizardGoalMap: Record<WizardGoalKey, GoalMap> = {
  source: {
    family: 'SUPPLIERS_PRODUCTS',
    objective: 'Source suppliers',
    types: [
      { key: 'fabric', context: 'MATERIALS_COMPONENTS' },
      { key: 'machinery', context: 'MACHINERY' },
      { key: 'finished', context: 'FINISHED_PRODUCTS' },
    ],
    outcomes: [
      { key: 'intros', domain: 'Relevant meetings' },
      { key: 'visits', domain: 'Supplier visits' },
      { key: 'quotes', domain: 'Something else' },
    ],
  },
  sell: {
    family: 'BUYERS_PARTNERS',
    objective: 'Sell in a new market',
    types: [{ key: 'textiles' }, { key: 'home' }, { key: 'other' }],
    outcomes: [
      { key: 'intros', domain: 'Buyers / customers' },
      { key: 'meetings', domain: 'Relevant meetings' },
      { key: 'feedback', domain: 'Market validation' },
    ],
  },
  delegation: {
    family: 'DELEGATION',
    objective: 'Run a multi-company mission',
    types: [{ key: 'visiting' }, { key: 'meeting' }, { key: 'fair' }],
    outcomes: [
      { key: 'programme', domain: 'Something else' },
      { key: 'agenda', domain: 'Local commercial intelligence' },
      { key: 'meetings', domain: 'Relevant meetings' },
    ],
  },
};

export type WizardAnswers = {
  goal: WizardGoalKey | null;
  country: string;
  type: string;
  outcomes: string[];
  details: string;
  consent: boolean;
};
export const emptyAnswers: WizardAnswers = {
  goal: null,
  country: '',
  type: '',
  outcomes: [],
  details: '',
  consent: false,
};
/** The offer must say something: the request brief needs at least this many characters. */
export const detailsMinimum = 10;
export const detailsMaximum = 1700;

/** Is this step (0 to 5) answered well enough to go on. Step 6 is answered by the consent tick. */
export function stepAnswered(a: WizardAnswers, step: number): boolean {
  switch (step) {
    case 0:
      return a.goal !== null;
    case 1:
      return a.country.trim().length >= 2;
    case 2:
      return a.goal !== null && wizardGoalMap[a.goal].types.some((t) => t.key === a.type);
    case 3:
      return a.goal !== null && a.outcomes.length > 0;
    case 4:
      return a.details.trim().length >= detailsMinimum;
    default:
      return a.consent;
  }
}

/** The first step still to answer; the last step when every one before it is answered. */
export function firstOpenStep(a: WizardAnswers): number {
  for (let step = 0; step < wizardSteps - 1; step += 1) if (!stepAnswered(a, step)) return step;
  return wizardSteps - 1;
}

/** Changing the goal clears the type and outcomes, which belong to the old goal. `cleared` says something was dropped. */
export function changeGoal(
  a: WizardAnswers,
  goal: WizardGoalKey,
): { answers: WizardAnswers; cleared: boolean } {
  if (a.goal === goal) return { answers: a, cleared: false };
  const cleared = a.goal !== null && (a.type !== '' || a.outcomes.length > 0);
  return { answers: { ...a, goal, type: '', outcomes: [] }, cleared };
}

export function toggleOutcome(a: WizardAnswers, key: string): WizardAnswers {
  const outcomes = a.outcomes.includes(key)
    ? a.outcomes.filter((k) => k !== key)
    : [...a.outcomes, key];
  // Kept in the order the cards are drawn, so the summary and the saved list never depend on the click order.
  const order = a.goal ? wizardGoalMap[a.goal].outcomes.map((o) => o.key) : [];
  return { ...a, outcomes: order.filter((k) => outcomes.includes(k)) };
}

export type SummaryRow = {
  key: 'goal' | 'where' | 'type' | 'outcomes' | 'details';
  values: string[];
};

/** Only the rows already answered, in the order of the steps. Details is never echoed, only its presence. */
export function summaryRows(a: WizardAnswers): SummaryRow[] {
  const rows: SummaryRow[] = [];
  if (!a.goal) return rows;
  const copy = wizardGoalCopy[a.goal];
  rows.push({ key: 'goal', values: [copy.label] });
  if (a.country.trim()) rows.push({ key: 'where', values: [a.country.trim()] });
  if (copy.types[a.type]) rows.push({ key: 'type', values: [copy.types[a.type]!.label] });
  const outcomes = a.outcomes.flatMap((k) => (copy.outcomes[k] ? [copy.outcomes[k]!] : []));
  if (outcomes.length) rows.push({ key: 'outcomes', values: outcomes });
  if (a.details.trim()) rows.push({ key: 'details', values: [] });
  return rows;
}

export type WizardPerson = { name: string; email: string; business: string; timezone: string };

const clip = (text: string, max: number) => text.trim().slice(0, max);

/** The answers as the existing mission draft record. Contact and business come from the account and Acting for. */
export function toDraftDetails(a: WizardAnswers, who: WizardPerson): DraftFormValues {
  const goal = a.goal ?? 'source';
  const map = wizardGoalMap[goal];
  const copy = wizardGoalCopy[goal];
  const requirements: DraftFormValues['requirements'] = [];
  const type = copy.types[a.type];
  if (type) requirements.push({ label: typeLabelKey, value: type.label });
  const outcomeLabels = a.outcomes.flatMap((k) => (copy.outcomes[k] ? [copy.outcomes[k]!] : []));
  if (outcomeLabels.length)
    requirements.push({ label: outcomesLabelKey, value: outcomeLabels.join(', ') });
  const details = clip(a.details, detailsMaximum);
  const name = who.name.trim().length >= 2 ? who.name.trim() : who.email;
  return {
    title: wizardDraftTitle(goal, a.country.trim()),
    family: map.family,
    objective: map.objective,
    market: clip(a.country, 120),
    attendance: 'Not decided',
    startDate: '',
    endDate: '',
    timezone: who.timezone || 'UTC',
    // The server refuses a one character text in a draft, so a lone character is kept out until there are two.
    offer: details.length >= 2 ? details : '',
    website: '',
    outcomes: a.outcomes.flatMap((k) => {
      const found = map.outcomes.find((o) => o.key === k);
      return found ? [found.domain] : [];
    }),
    notes: '',
    requirements,
    contactName: clip(name, 120),
    contactEmail: who.email.trim().toLowerCase(),
    companyName: clip(who.business, 160).length >= 2 ? clip(who.business, 160) : '',
    profileVersion: null,
    sourcingContext:
      a.goal === 'source' ? (map.types.find((t) => t.key === a.type)?.context ?? null) : null,
  };
}

/** A saved draft back into answers, so a draft saved here (or by the older guided form) reopens where it left off. */
export function fromDraftDetails(d: DraftFormValues): WizardAnswers {
  const goal: WizardGoalKey | null =
    d.family === 'SUPPLIERS_PRODUCTS'
      ? 'source'
      : d.family === 'BUYERS_PARTNERS'
        ? 'sell'
        : d.family === 'DELEGATION'
          ? 'delegation'
          : null;
  if (!goal) return { ...emptyAnswers };
  const copy = wizardGoalCopy[goal];
  const map = wizardGoalMap[goal];
  const typeWord = d.requirements.find((r) => r.label === typeLabelKey)?.value;
  const type = map.types.find((t) => copy.types[t.key]?.label === typeWord)?.key ?? '';
  const outcomes = map.outcomes.filter((o) => d.outcomes.includes(o.domain)).map((o) => o.key);
  return { goal, country: d.market, type, outcomes, details: d.offer, consent: false };
}
