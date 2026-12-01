'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { accountClient } from '../../lib/neon-auth-client';
import { accountAccessPath } from '../../lib/account-return';
import { browserStores, forgetReceipt, readReceipt, saveReceipt } from '../../lib/receipt-memory';
import { PlanActionBar } from './plan-action-bar';
import { PlanContactNote } from './plan-contact-note';
import { PlanJobFold } from './plan-job-fold';
import { PlanProgress } from './plan-progress';
import { PlanReceived } from './plan-received';
import { PlanSide } from './plan-side';
import { PlanSegments, PlanStepper } from './plan-stepper';
import { usePlanWords } from './plan-words';
import './plan-v10.css';
import { objectiveForJob, selectedPicture, pictures } from '../../lib/first-question';
import { FirstQuestion } from '../../components/mr/first-question';
import { Flagged, placeMark } from '../../components/ux/flag';
import { rememberVerifyEmail } from '../../components/verify-email-handoff';
import { fill } from '../../lib/i18n/fill';
import { formEn, type FormKey } from '../../lib/i18n/form-words/en';
import {
  isPendingSaved,
  isReceiptStatus,
  isSent,
  readFailure,
  readSuccess,
  wordsFor,
} from './send-reply';
import { issueSeparator } from '../../lib/i18n/form-words/messages';
import { useFormWords } from './form-words';
import { rememberSentRequest } from '../../lib/private-request-storage';
import { customerStatusLabel } from '../../lib/ux/customer-road';
import { formatDateTime } from '../../lib/ux/format';
import {
  countryOptions,
  euCountries,
  openMarketCodes,
  pinnedCountries,
} from '../../lib/ux/options';
import { SearchSelect } from '../../components/ux/search-select';
import { Dialog } from '../../components/ux/dialog';
import { missionCatalogue } from '@corridra/domain/commercial-missions';
import { countryCodes } from '@corridra/domain/countries';
import { currencies } from '@corridra/domain/currencies';
import { intakeExperience } from '@corridra/domain/experience';
import { originalAmountToMinor } from '@corridra/domain/locale';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useLanguage } from '../../components/language-provider';
import { LanguageSheetExtra } from '../../components/ux/language-sheet-slot';
import { subscribeToHash } from '../../lib/address-store';
import {
  briefSchema,
  realBriefSchema,
  realIntakeSteps,
  intakeSteps,
  objectiveOptions,
  outcomeOptions,
} from '@corridra/domain/missions';
type Draft = {
  companyCountry: string;
  marketCode: string;
  job: string;
  technicalPurpose: string;
  parameters: string;
  quantity: string;
  unit: string;
  preferences: string;
  budgetAmount: string;
  currency: string;
  budgetBasis: string;
  whenNeeded: string;
  worthwhile: string;
  organiser: string;
  participants: string;
  objective: string;
  market: string;
  attendance: string;
  startDate: string;
  endDate: string;
  timezone: string;
  offer: string;
  website: string;
  outcomes: string[];
  notes: string;
  name: string;
  company: string;
  email: string;
  acknowledged: boolean;
};
const empty: Draft = {
  companyCountry: '',
  marketCode: '',
  job: '',
  technicalPurpose: '',
  parameters: '',
  quantity: '',
  unit: '',
  preferences: '',
  budgetAmount: '',
  currency: '',
  budgetBasis: '',
  whenNeeded: '',
  worthwhile: '',
  organiser: '',
  participants: '',
  objective: '',
  market: '',
  attendance: 'Not decided',
  startDate: '',
  endDate: '',
  timezone: 'UTC',
  offer: '',
  website: '',
  outcomes: [],
  notes: '',
  name: '',
  company: '',
  email: '',
  acknowledged: false,
};
const groups = [
  ['objective'],
  ['market', 'attendance', 'startDate', 'endDate', 'timezone'],
  ['offer', 'website'],
  ['outcomes', 'notes'],
  ['name', 'company', 'email', 'acknowledged'],
];
const titles: readonly FormKey[] = [
  'form.step.titleGoal',
  'form.step.titleWhere',
  'form.step.titleDetails',
  'form.step.titleResults',
  'form.step.titleContact',
];
const stepWords: readonly FormKey[] = [
  'form.step.goal',
  'form.step.where',
  'form.step.details',
  'form.step.results',
  'form.step.contact',
];
// The words shown for stored values. The values themselves, and so the request, are the same in every language;
// a new domain option fails the type check here until it has words.
const objectiveWords = {
  'Sell in a new market': 'form.goal.sell',
  'Find customers or distributors': 'form.goal.customers',
  'Source suppliers': 'form.goal.source',
  'Make an upcoming business trip more productive': 'form.goal.trip',
  'Run a multi-company mission': 'form.goal.mission',
  'Something else': 'form.goal.other',
} satisfies Record<(typeof objectiveOptions)[number], FormKey>;
const outcomeWords = {
  'Relevant meetings': 'form.results.meetings',
  'Buyers / customers': 'form.results.buyers',
  'Distributor conversations': 'form.results.distributors',
  'Supplier visits': 'form.results.supplierVisits',
  'Market validation': 'form.results.validation',
  'Local commercial intelligence': 'form.results.intelligence',
  'Something else': 'form.results.other',
} satisfies Record<(typeof outcomeOptions)[number], FormKey>;
const attendanceOptions = ['Yes', 'No', 'Not decided'] as const;
const attendanceWords = {
  Yes: 'form.where.yes',
  No: 'form.where.no',
  'Not decided': 'form.where.undecided',
} satisfies Record<(typeof attendanceOptions)[number], FormKey>;
const jobWord = (key: (typeof missionCatalogue)[number]['key']): FormKey => `form.job.${key}`;
/**
 * Where a problem the structured request reports is shown (CQ-11): next to the field the person typed it in, never
 * under an unrelated optional field. A problem without its own field stays on the shared requirements line.
 */
const requirementField: Record<string, keyof Draft> = {
  product: 'offer',
  specifications: 'parameters',
  quantity: 'quantity',
  unit: 'unit',
  technicalConstraints: 'preferences',
  budgetMinor: 'budgetAmount',
  currency: 'currency',
  budgetBasis: 'budgetBasis',
  travelDates: 'whenNeeded',
  decisionCriteria: 'worthwhile',
  machinery: 'technicalPurpose',
};
function issueField(path: readonly PropertyKey[], message: string): string {
  if (path[0] === 'organiser' || path[0] === 'participants') return String(path[0]);
  if (path[0] !== 'requirements') return 'requirements';
  if (path.length === 1)
    return message.startsWith('Quantity needs')
      ? 'unit'
      : message.startsWith('Budget needs')
        ? 'budgetAmount'
        : 'requirements';
  return requirementField[String(path[1])] ?? 'requirements';
}
// The step each field is asked on, so a final check that finds a problem opens the step where it can be fixed.
const fieldStep: Record<string, number> = {
  objective: 0,
  job: 0,
  companyCountry: 1,
  marketCode: 1,
  market: 1,
  whenNeeded: 1,
  attendance: 1,
  startDate: 1,
  endDate: 1,
  timezone: 1,
  offer: 2,
  website: 2,
  technicalPurpose: 2,
  parameters: 2,
  quantity: 2,
  unit: 2,
  preferences: 2,
  budgetAmount: 2,
  currency: 2,
  budgetBasis: 2,
  organiser: 2,
  participants: 2,
  requirements: 2,
  worthwhile: 3,
  outcomes: 3,
  notes: 3,
};
const budgetFields = ['budgetAmount', 'currency', 'budgetBasis'];
// B2a (D-012): the fields the structured request is built from. The shared requirements line can name any of them.
const structuredFields: readonly string[] = [
  ...Object.values(requirementField),
  'objective',
  'job',
  'companyCountry',
  'marketCode',
  'organiser',
  'participants',
];
/**
 * The error lines that sum up other fields: the shared requirements line, the amount line (amount, currency and
 * basis are checked together) and the unit line (quantity and unit are checked together). A change to a field takes
 * away the lines that sum it up, so the banner follows the fields and does not wait for the next check.
 */
function summaryErrors(field: string): string[] {
  return [
    ...(structuredFields.includes(field) ? ['requirements'] : []),
    ...(budgetFields.includes(field) ? ['budgetAmount'] : []),
    ...(field === 'quantity' ? ['unit'] : []),
  ];
}
/**
 * The optional fields a step folds behind "More details (optional)" so the step fits the flow-step budget. Only
 * optional fields are listed: a required field is never folded. A folded field stays mounted (hidden) with its
 * own id and name, and an error in one opens its fold and puts the focus on it.
 */
const foldedFields = {
  details: ['quantity', 'unit', 'preferences', 'website'],
  results: ['worthwhile', 'notes'],
} as const;
type FoldGroup = keyof typeof foldedFields;
/**
 * The home page brief (owner board "Corridra Two Routes" 3c, LP3) can carry the visitor's own words as `?note`. They
 * fill the optional notes field of a fresh draft only, trimmed to the field's limit; a saved draft is never touched.
 */
export function linkNote(query: URLSearchParams): string {
  return wholeCharacters((query.get('note') ?? '').trim(), 1000);
}
/** At most `limit` UTF-16 units, cut between whole characters so no character is split in half. */
function wholeCharacters(text: string, limit: number): string {
  let out = '';
  for (const character of text) {
    if (out.length + character.length > limit) break;
    out += character;
  }
  return out;
}
// The saved-draft prompt for a link that brings notes but no job of its own (no job is named).
const noteOnlyChoice = '#note';
/** The choices a link can make (`?job`, `?companyCountry`, `?marketCode` and `?note`), applied to a draft. */
function withLinkChoices(base: Draft): Draft {
  const query = new URLSearchParams(window.location.search);
  const next = { ...base };
  const note = linkNote(query);
  if (note && !next.notes) next.notes = note;
  const job = query.get('job');
  if (job && missionCatalogue.some((t) => t.key === job)) {
    next.job = job;
    next.objective = objectiveForJob(job);
  }
  const companyCountry = query.get('companyCountry'),
    marketCode = query.get('marketCode');
  if (
    companyCountry &&
    countryCodes.includes(companyCountry as (typeof countryCodes)[number]) &&
    marketCode &&
    (marketCode === 'EU' || countryCodes.includes(marketCode as (typeof countryCodes)[number]))
  ) {
    next.companyCountry = companyCountry;
    next.marketCode = marketCode;
    next.market =
      marketCode === 'EU'
        ? 'European Union'
        : (new Intl.DisplayNames(['en'], { type: 'region' }).of(marketCode) ?? marketCode);
  }
  return next;
}
// The receipt's sentences on who can read it and how long it lasts stay English (Lane 11).
const receiptReaders = 'Anyone with this code can read the mission status and replies.';
const receiptExpiry = 'It expires after 30 days.';
/**
 * The direction of a field's text when the form is translated: addresses, the timezone and amounts read left to
 * right, typed text keeps the direction it is written in, and dates keep the browser's own.
 */
function inputDirection(name: string, type: string) {
  if (type === 'date') return undefined;
  if (type === 'email' || type === 'url' || name === 'timezone' || name === 'budgetAmount')
    return 'ltr';
  return 'auto';
}
/** True when the draft holds an answer worth keeping; a cleared draft says nothing is saved. */
function hasDraftContent(v: Draft) {
  return [
    v.objective,
    v.job,
    v.companyCountry,
    v.marketCode,
    v.offer,
    v.notes,
    v.name,
    v.company,
    v.email,
  ].some((value) => String(value).trim() !== '');
}
function saveDraft(draft: Draft, step: number, key: string, storageKey: string) {
  sessionStorage.setItem(
    storageKey,
    JSON.stringify({ version: 2, draft, step, key, at: Date.now() }),
  );
}
export type PrivateIntakeSubmission = {
  draftStorageKey: string;
  submit: (commandId: string, brief: unknown) => Promise<void>;
};

async function claimSavedRequest(storageKey: string, navigate: (path: string) => void) {
  const response = await fetch('/api/intake/pending/claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? formEn['form.message.claimFailed']);
  if (typeof body.id !== 'string' || !/^[a-f0-9-]{36}$/.test(body.id))
    throw new Error(formEn['form.message.claimUnreadable']);
  try {
    sessionStorage.removeItem(storageKey);
    // The account request page can say "Request sent" for this id once (CQ-58).
    rememberSentRequest(sessionStorage, body.id);
  } catch {
    /* Navigation still works when tab storage is blocked. */
  }
  navigate('/account/requests/' + encodeURIComponent(body.id));
}
type IntakeProps = {
  privateSubmission?: PrivateIntakeSubmission;
  realMode?: boolean;
  /** From CORRIDRA_CUSTOMER_CODE_SIGNIN on the server. Adds a code sign-in link where a request lives in an account. */
  codeSignIn?: boolean;
  /** From CORRIDRA_UX_FIRSTQ on the server. The first question is five pictures; every job type stays selectable. Off is the page as it was. */
  firstQuestion?: boolean;
  /**
   * From CORRIDRA_UX_PLAN_V10 on the server (live by default): the request page is the two-pane window of the owner's
   * canvas board v10. Off is the page as it was. Same fields, checks and payload either way.
   */
  windowDesign?: boolean;
};
export function Intake(props: IntakeProps = {}) {
  return props.realMode && !props.privateSubmission ? (
    <RegisteredIntake {...props} />
  ) : (
    <IntakeForm {...props} />
  );
}
function RegisteredIntake(props: IntakeProps) {
  const router = useRouter();
  return <IntakeForm {...props} navigate={router.replace} />;
}
function missingNavigation() {
  throw new Error(formEn['form.message.navigationMissing']);
}
function IntakeForm({
  privateSubmission,
  realMode = false,
  codeSignIn = false,
  firstQuestion = false,
  windowDesign = false,
  navigate = missingNavigation,
}: IntakeProps & { navigate?: (path: string) => void }) {
  const privateMode = privateSubmission !== undefined;
  const {
    translated,
    tag,
    dir,
    say,
    sayWith,
    english,
    englishIsland,
    withEnglish,
    showMessage,
    englishProps,
    wsa,
  } = useFormWords();
  // The language button exists only when more than one language is offered (language-sheet.tsx).
  const { word } = usePlanWords();
  const languageChip = useLanguage().offered.length > 1;
  const draftStorageKey =
    privateSubmission?.draftStorageKey ??
    (realMode ? 'corridra-real-mission-draft' : 'corridra-mission-draft');
  const [password, setPassword] = useState('');
  const [account, setAccount] = useState<{ email: string; emailVerified: boolean } | null>(null);
  const [accountChecked, setAccountChecked] = useState(!realMode || privateMode);
  const [pendingReady, setPendingReady] = useState(false);
  const [intakeAvailable, setIntakeAvailable] = useState(true);
  const [draft, setDraft] = useState<Draft>(empty),
    [step, setStep] = useState(0),
    [errors, setErrors] = useState<Record<string, string[]>>({}),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [receipt, setReceipt] = useState(''),
    [receiptChoice, setReceiptChoice] = useState<boolean | null>(null),
    [checkCode, setCheckCode] = useState(''),
    [result, setResult] = useState<{
      status: string;
      replies: { body: string; createdAt: string }[];
    } | null>(null),
    [finished, setFinished] = useState(false),
    [deviceSaved, setDeviceSaved] = useState(false),
    [forgotten, setForgotten] = useState(false),
    [ready, setReady] = useState(false),
    [draftNotice, setDraftNotice] = useState(''),
    // A link asked for another job than the saved draft has (CQ-14): the person chooses which to keep.
    [jobChoice, setJobChoice] = useState(''),
    // The person's own open or close choice for the exact job disclosure; without one it is open when a job is set.
    [jobFoldChoice, setJobFoldChoice] = useState<boolean | undefined>(undefined),
    // A draft of this request is saved in this tab (UI/UX.v4 reassurance line); it is only claimed once one exists.
    [draftSaved, setDraftSaved] = useState(false),
    // Clear Answers asks first (B2a, D-009): the confirm is open.
    [clearAsking, setClearAsking] = useState(false),
    [checkEmpty, setCheckEmpty] = useState(false),
    // The person's own open or close choice for each fold; without one a fold is open when it holds a value.
    [foldChoice, setFoldChoice] = useState<Partial<Record<FoldGroup, boolean>>>({});
  const key = useRef(''),
    submitted = useRef(false),
    heading = useRef<HTMLHeadingElement>(null),
    errorSummary = useRef<HTMLDivElement>(null),
    // The error summary takes focus once, when a check finds problems; typing in a field never moves focus.
    focusSummary = useRef(false),
    // A field to focus after an error opened its fold (a fold's own error replaces the summary focus).
    focusField = useRef(''),
    budgetDetails = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (windowDesign && finished)
      document.querySelector('.pv-window')?.scrollIntoView({ block: 'start' });
  }, [windowDesign, finished]);
  useEffect(() => {
    // A message (for example a save that failed) is brought into view so a submit never looks silent.
    if (windowDesign && message && !finished)
      document.querySelector('.guide-status')?.scrollIntoView({ block: 'center' });
  }, [windowDesign, message, finished]);
  useEffect(() => {
    Promise.resolve().then(() => {
      try {
        let restored = false;
        let saved;
        try {
          saved = JSON.parse(sessionStorage.getItem(draftStorageKey) ?? 'null');
        } catch {
          setDraftNotice(
            realMode
              ? formEn['form.message.draftLostReal']
              : formEn['form.message.draftLostSample'],
          );
        }
        if (
          saved &&
          Date.now() - saved.at < 86400000 &&
          typeof saved.key === 'string' &&
          typeof saved.draft?.offer === 'string' &&
          Array.isArray(saved.draft.outcomes)
        ) {
          restored = true;
          setDraftNotice(formEn['form.message.draftResumed']);
          key.current = saved.key;
          setDraft({ ...empty, ...saved.draft });
          setDraftSaved(true);
          setStep(saved.version === 2 ? Math.max(0, Math.min(4, Number(saved.step) || 0)) : 0);
        }
        if (saved && !restored)
          setDraftNotice(
            `${formEn['form.message.draftNotResumed']} Answers are kept in this tab for 24 hours.`,
          );
        const query = new URLSearchParams(window.location.search);
        const suggestedJob = query.get('job');
        if (
          restored &&
          suggestedJob &&
          missionCatalogue.some((t) => t.key === suggestedJob) &&
          saved.draft.job !== suggestedJob
        )
          setJobChoice(suggestedJob);
        const note = linkNote(query);
        // A link that carries new words (the home page brief) and a saved draft: offer the same choice as a new job,
        // continue the saved request (its notes kept) or start a new one, which takes the link's job and words. The
        // prompt names a job only when the link chose it; otherwise it speaks of the link's notes.
        const linkJob =
          suggestedJob && missionCatalogue.some((t) => t.key === suggestedJob) ? suggestedJob : '';
        if (restored && note && saved.draft.notes !== note)
          setJobChoice((current) => current || linkJob || noteOnlyChoice);
        if (!restored && note)
          setDraft((current) => (current.notes ? current : { ...current, notes: note }));
        if (!restored && suggestedJob && missionCatalogue.some((t) => t.key === suggestedJob))
          setDraft((current) => ({
            ...current,
            job: suggestedJob,
            objective: objectiveForJob(suggestedJob),
          }));
        const companyCountry = query.get('companyCountry'),
          marketCode = query.get('marketCode');
        if (
          !restored &&
          companyCountry &&
          countryCodes.includes(companyCountry as (typeof countryCodes)[number]) &&
          marketCode &&
          (marketCode === 'EU' ||
            countryCodes.includes(marketCode as (typeof countryCodes)[number]))
        ) {
          setDraft((current) => ({
            ...current,
            companyCountry,
            marketCode,
            market:
              marketCode === 'EU'
                ? 'European Union'
                : (new Intl.DisplayNames(['en'], { type: 'region' }).of(marketCode) ?? marketCode),
          }));
        }
        const remembered = privateMode || realMode ? null : readReceipt(browserStores());
        if (remembered) {
          setReceipt(remembered.receipt);
          setCheckCode(remembered.receipt);
          setDeviceSaved(remembered.place === 'device');
          setFinished(true);
          submitted.current = true;
        }
      } catch {
        setDraftNotice(
          realMode ? formEn['form.message.draftLostReal'] : formEn['form.message.draftLostSample'],
        );
      } finally {
        setReady(true);
      }
    });
  }, [draftStorageKey, privateMode, realMode]);
  useEffect(() => {
    if (!realMode || privateMode) return;
    let active = true;
    const controller = new AbortController();
    Promise.all([
      accountClient.getSession(),
      fetch('/api/intake/pending', { cache: 'no-store', signal: controller.signal }),
    ])
      .then(async ([identity, response]) => {
        if (!active) return;
        if (identity.error) throw new Error(formEn['form.message.accountUnchecked']);
        if (!response.ok) throw new Error(formEn['form.message.pendingUnchecked']);
        const user = identity.data?.user;
        setAccount(user ? { email: user.email, emailVerified: user.emailVerified } : null);
        if (user)
          setDraft((previous) => ({
            ...previous,
            email: previous.email || user.email,
            name: previous.name || user.name || '',
          }));
        const pending = await response.json();
        if (!active) return;
        setPendingReady(pending.pending === true);
        setIntakeAvailable(pending.available !== false);
        if (pending.available === false) setMessage(formEn['form.message.paused']);
        if (pending.pending === true && user?.emailVerified) {
          setMessage(formEn['form.message.opening']);
          await claimSavedRequest(draftStorageKey, navigate);
        }
      })
      .catch((error) => {
        if (active)
          setMessage(error instanceof Error ? error.message : formEn['form.message.accountFailed']);
      })
      .finally(() => {
        if (active) setAccountChecked(true);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [realMode, privateMode, draftStorageKey, navigate]);
  // A budget problem opens the budget section so its field is visible; the person can close it again.
  const budgetProblem = budgetFields.some((name) => errors[name]?.length);
  useEffect(() => {
    if (budgetProblem && budgetDetails.current) budgetDetails.current.open = true;
  }, [budgetProblem]);
  useEffect(() => {
    if (focusField.current) {
      const name = focusField.current;
      focusField.current = '';
      focusSummary.current = false;
      document.getElementById(`brief-${name}`)?.focus();
      return;
    }
    if (!focusSummary.current) return;
    focusSummary.current = false;
    if (Object.values(errors).some((messages) => messages.length)) errorSummary.current?.focus();
  }, [errors]);
  function persist(v: Draft, n: number) {
    if (!key.current) key.current = crypto.randomUUID();
    try {
      saveDraft(v, n, key.current, draftStorageKey);
      setDraftSaved(hasDraftContent(v));
    } catch {
      setDraftNotice(
        realMode
          ? formEn['form.message.draftUnsavedReal']
          : formEn['form.message.draftUnsavedSample'],
      );
    }
  }
  function change(field: keyof Draft, value: string | boolean | string[], openJob = false) {
    const v = { ...draft, [field]: value };
    if (field === 'job' && value) v.objective = objectiveForJob(String(value));
    if (field === 'objective')
      v.job = openJob
        ? ''
        : (
            {
              'Sell in a new market': 'buyers',
              'Find customers or distributors': 'distributors',
              'Source suppliers': 'sourcing',
              'Make an upcoming business trip more productive': 'business_trips',
              'Run a multi-company mission': 'delegations',
              'Something else': 'market_validation',
            } as Record<string, string>
          )[String(value)];
    if (v.job !== draft.job)
      for (const k of [
        'technicalPurpose',
        'parameters',
        'quantity',
        'unit',
        'preferences',
        'budgetAmount',
        'currency',
        'budgetBasis',
        'organiser',
        'participants',
      ] as const)
        v[k] = '';
    if (field === 'marketCode')
      v.market =
        String(value) === 'EU'
          ? 'European Union'
          : (new Intl.DisplayNames(['en'], { type: 'region' }).of(String(value)) ?? String(value));

    if (field === 'attendance' && value !== 'Yes') {
      v.startDate = '';
      v.endDate = '';
    }
    setDraft(v);
    persist(v, step);
    // Every field this change touched, and the lines that sum those fields up, lose their error (B2a, D-012).
    const touched = [
      field,
      ...(Object.keys(v) as (keyof Draft)[]).filter((name) => v[name] !== draft[name]),
    ];
    const names = [...new Set<string>([...touched, ...touched.flatMap(summaryErrors)])];
    setErrors((e) =>
      names.some((name) => e[name]?.length)
        ? { ...e, ...Object.fromEntries(names.map((name) => [name, []])) }
        : e,
    );
  }
  function canonicalDraft() {
    const {
      objective,
      market,
      attendance,
      startDate,
      endDate,
      timezone,
      offer,
      website,
      outcomes,
      notes,
      name,
      company,
      email,
      acknowledged,
    } = draft;
    return {
      objective,
      market,
      attendance,
      startDate,
      endDate,
      timezone,
      offer,
      website,
      outcomes,
      notes,
      name,
      company,
      email,
      acknowledged,
      experience: experience(),
    };
  }
  function validate(fields: string[]) {
    const p = (
      fields.length === groups.flat().length
        ? realMode
          ? realBriefSchema
          : briefSchema
        : (realMode ? realIntakeSteps : intakeSteps)[step]
    ).safeParse(fields.length === groups.flat().length && realMode ? canonicalDraft() : draft);
    const next: Record<string, string[]> = {};
    if (!p.success)
      for (const e of p.error.issues) {
        const f = String(e.path[0]);
        if (fields.includes(f)) next[f] = [e.message];
      }
    if (step === 0 || fields.length === groups.flat().length) {
      if (!draft.job) next.job = [formEn['form.message.chooseJob']];
    }
    if (step === 1 || fields.length === groups.flat().length) {
      if (!countryCodes.includes(draft.companyCountry as (typeof countryCodes)[number]))
        next.companyCountry = [formEn['form.message.chooseCountry']];
      if (
        draft.marketCode !== 'EU' &&
        !countryCodes.includes(draft.marketCode as (typeof countryCodes)[number])
      )
        next.marketCode = [formEn['form.message.chooseMarket']];
    }
    const all = fields.length === groups.flat().length;
    if (step >= 2 || all) {
      // The structured request is checked on the details step and after it; each problem is shown on its field.
      const shown = (field: string) => all || fieldStep[field] === step;
      let structured;
      try {
        structured = intakeExperience.safeParse(experience());
      } catch (err) {
        if (shown('budgetAmount'))
          next.budgetAmount = [
            err instanceof Error ? err.message : formEn['form.message.checkAmount'],
          ];
      }
      if (structured && !structured.success) {
        const shared: string[] = [];
        for (const issue of structured.error.issues) {
          const target = issueField(issue.path, issue.message);
          if (!shown(target)) continue;
          if (target === 'requirements') shared.push(issue.message);
          else if (!next[target]) next[target] = [issue.message];
        }
        if (shared.length) next.requirements = [shared.join(issueSeparator)];
      }
    }
    focusSummary.current = Object.keys(next).length > 0;
    // An error in a folded field opens its fold. When every problem is in a fold, the first problem's field
    // takes the focus instead of the summary, so the person lands on the field to fix.
    const problems = Object.keys(next).filter((name) => next[name]?.length);
    const folded = (name: string) =>
      (Object.keys(foldedFields) as FoldGroup[]).find((group) =>
        (foldedFields[group] as readonly string[]).includes(name),
      );
    const opened = problems.map(folded).filter((group): group is FoldGroup => !!group);
    if (opened.length)
      setFoldChoice((current) => ({
        ...current,
        ...Object.fromEntries(opened.map((g) => [g, true])),
      }));
    focusField.current =
      problems.length > 0 && problems.every((name) => folded(name)) ? problems[0]! : '';
    setErrors(next);
    if (all && Object.keys(next).length) {
      // Open the first step that has a problem, so the person sees the field to fix.
      const first = Math.min(...Object.keys(next).map((f) => fieldStep[f] ?? 4));
      if (first !== step) {
        setStep(first);
        persist(draft, first);
      }
    }
    return Object.keys(next).length === 0;
  }
  function move(n: number) {
    setStep(n);
    setErrors({});
    persist(draft, n);
    queueMicrotask(() => heading.current?.focus());
  }
  function experience() {
    const sourcing = ['sourcing', 'supplier_evaluation', 'factory_visits'].includes(draft.job);
    const machinery = draft.job === 'machinery_procurement';
    const optional = (value: string) => value.trim() || undefined;
    return {
      schemaVersion: 1,
      companyCountry: draft.companyCountry,
      marketCode: draft.marketCode,
      job: draft.job,
      requirements: {
        objective: missionCatalogue.find((t) => t.key === draft.job)?.label ?? draft.objective,
        role:
          draft.job === 'delegations'
            ? 'INSTITUTION'
            : machinery
              ? 'BUYER'
              : sourcing
                ? 'IMPORTER'
                : 'EXPORTER',
        product: draft.offer,
        specifications: optional(draft.parameters),
        quantity: optional(draft.quantity),
        unit: optional(draft.unit),
        technicalConstraints: optional(draft.preferences),
        budgetMinor: optional(draft.budgetAmount)
          ? originalAmountToMinor(draft.budgetAmount, draft.currency)
          : undefined,
        currency: optional(draft.currency),
        budgetBasis: optional(draft.budgetBasis),
        travelDates: optional(draft.whenNeeded),
        decisionCriteria: optional(draft.worthwhile) ? [draft.worthwhile] : undefined,
        machinery:
          machinery && optional(draft.technicalPurpose)
            ? { application: draft.technicalPurpose }
            : undefined,
      },
      organiser: draft.job === 'delegations' ? optional(draft.organiser) : undefined,
      participants: draft.job === 'delegations' ? optional(draft.participants) : undefined,
    };
  }
  // The receipt check opens by itself when it is needed (see the panel below); the person's own
  // open or close choice wins after that.
  const hash = useSyncExternalStore(
    subscribeToHash,
    () => window.location.hash,
    () => '',
  );
  const receiptOpen =
    receiptChoice ?? (!!receipt || !!result || hash === '#receipt-check' || checkEmpty);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || submitted.current) return;
    if (step < 4) {
      if (validate(groups[step])) move(step + 1);
      return;
    }
    if (!validate(groups.flat())) return;
    setBusy(true);
    setMessage('');
    persist(draft, step);
    try {
      if (realMode && !privateSubmission) {
        if (!intakeAvailable) throw new Error(formEn['form.message.pausedSubmit']);
        if (!accountChecked) throw new Error(formEn['form.message.accountLoading']);
        if (account && draft.email.trim().toLowerCase() !== account.email.trim().toLowerCase())
          throw new Error(formEn['form.message.emailMismatch']);
        if (!account && password.length < 14) throw new Error(formEn['form.message.passwordShort']);
        const response = await fetch('/api/intake/pending', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            key: key.current,
            brief: realBriefSchema.parse(canonicalDraft()),
          }),
        });
        if (!response.ok) {
          const saved = await readFailure(response);
          throw new Error(wordsFor(response.status, saved.error, formEn['form.message.notSaved']));
        }
        await readSuccess(response, isPendingSaved);
        setPendingReady(true);
        submitted.current = true;
        if (account?.emailVerified) {
          await claimSavedRequest(draftStorageKey, navigate);
          return;
        }
        if (!account) {
          try {
            const result = await accountClient.signUp.email({
              name: draft.name,
              email: draft.email,
              password,
            });
            if (result.error)
              throw new Error(
                `Your request is saved for 24 hours. ${formEn['form.message.accountNotCreated']}`,
              );
            rememberVerifyEmail(draft.email);
          } finally {
            setPassword('');
          }
        }
        navigate(accountAccessPath('/verify-email', '/plan'));
        return;
      }
      if (privateSubmission) {
        await privateSubmission.submit(
          key.current,
          (realMode ? realBriefSchema : briefSchema).parse(
            realMode ? canonicalDraft() : { ...draft, experience: experience() },
          ),
        );
        submitted.current = true;
        return;
      }
      const r = await fetch('/api/intake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: key.current,
          brief: briefSchema.parse({ ...draft, experience: experience() }),
          websiteCheck: '',
        }),
      });
      if (!r.ok) {
        const failed = await readFailure(r);
        setErrors(failed.fields ?? {});
        throw new Error(wordsFor(r.status, failed.error));
      }
      const data = await readSuccess(r, isSent);
      submitted.current = true;
      setFinished(true);
      setMessage(
        data.duplicate
          ? formEn['form.message.duplicate']
          : `${formEn['form.message.recorded']} No real customer mission has been accepted.`,
      );
      if (data.receipt) {
        setReceipt(data.receipt);
        setCheckCode(data.receipt);
        const place = saveReceipt(browserStores(), data.receipt);
        setDeviceSaved(place === 'device');
        try {
          sessionStorage.removeItem('corridra-mission-draft');
        } catch {
          /* The draft only expires sooner when tab storage is blocked. */
        }
        if (place === 'none') setDraftNotice(formEn['form.message.receiptUnsaved']);
      }
    } catch (e) {
      setMessage(e instanceof Error && e.message ? e.message : formEn['form.message.unableToSave']);
    } finally {
      setBusy(false);
    }
  }
  async function copyReceipt() {
    try {
      await navigator.clipboard.writeText(receipt);
      setMessage(formEn['form.message.copied']);
    } catch {
      setMessage(formEn['form.message.copyFailed']);
    }
  }
  async function check(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!checkCode.trim()) {
      setCheckEmpty(true);
      return;
    }
    setResult(null);
    setBusy(true);
    setMessage('');
    try {
      const r = await fetch('/api/intake/receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receipt: checkCode }),
      });
      if (!r.ok) {
        const failed = await readFailure(r);
        throw new Error(wordsFor(r.status, failed.error, formEn['form.message.unableToCheck']));
      }
      setResult(await readSuccess(r, isReceiptStatus));
    } catch (e) {
      setMessage(
        e instanceof Error && e.message ? e.message : formEn['form.message.unableToCheck'],
      );
    } finally {
      setBusy(false);
    }
  }
  const field = (name: keyof Draft, label: string, type = 'text', autoComplete?: string) => (
    <div className="field" key={name}>
      <label htmlFor={`brief-${name}`}>{label}</label>
      <input
        id={`brief-${name}`}
        type={type}
        autoComplete={autoComplete}
        dir={translated ? inputDirection(name, type) : undefined}
        value={String(draft[name])}
        onChange={(e) => change(name, e.target.value)}
        aria-invalid={!!errors[name]?.length}
        aria-describedby={errors[name]?.length ? `${name}-error` : undefined}
      />
      {!!errors[name]?.length && (
        <span id={`${name}-error`} className="field-error">
          {showMessage(errors[name][0])}
        </span>
      )}
    </div>
  );
  const foldOpen = (group: FoldGroup) =>
    foldChoice[group] ??
    (foldedFields[group] as readonly (keyof Draft)[]).some(
      (name) => String(draft[name]).trim() !== '',
    );
  const foldToggle = (group: FoldGroup) => (
    <button
      type="button"
      className="text-link ux-fold-toggle"
      aria-expanded={foldOpen(group)}
      aria-controls={`fold-${group}`}
      onClick={() => setFoldChoice((current) => ({ ...current, [group]: !foldOpen(group) }))}
    >
      {english(foldOpen(group) ? 'Fewer Details' : 'More Details (Optional)')}
    </button>
  );
  const error = (name: string) =>
    errors[name]?.length ? (
      <p role="alert" className="field-error" id={`${name}-error`}>
        {showMessage(errors[name][0])}
      </p>
    ) : null;
  const regionNames = new Intl.DisplayNames([tag], { type: 'region' });
  const chosenJob = missionCatalogue.find((item) => item.key === draft.job);
  // Countries by name in the shown language (CQ-15): the open-route countries first, then the EU, then the rest.
  const countries = countryOptions(tag);
  const countryGroupLabel = (option: (typeof countries)[number]) =>
    option.value === 'EU' || (pinnedCountries as readonly string[]).includes(option.value)
      ? wsa('wsa.plan.countries.pinned')
      : option.hint === 'EU'
        ? wsa('wsa.plan.countries.eu')
        : wsa('wsa.plan.countries.other');
  const delegation = draft.job === 'delegations';
  // UI/UX.v4: progress as words ("Step 1 of 5: Goal · Next: Where"), one template in the form words (B2a, D-008). A
  // template that is still the English one says so; the step names are the form's own words in the shown language.
  const stepNames = stepWords.map((word) => say(word));
  const stepName = (index: number) =>
    translated ? (
      <span lang={tag} dir={dir}>
        {stepNames[index]}
      </span>
    ) : (
      stepNames[index]
    );
  const lineKey: FormKey = step + 1 < stepWords.length ? 'form.step.line' : 'form.step.lineLast';
  const lineWords = sayWith(lineKey, {
    step: String(step + 1),
    total: String(groups.length),
    name: stepName(step),
    next: step + 1 < stepWords.length ? stepName(step + 1) : '',
  });
  const progressLine = say(lineKey) === formEn[lineKey] ? english(lineWords) : lineWords;
  // The job disclosure is open when a job is set, when the job has an error, or when the person opened it.
  // A job error forces it open (the field must be visible); "Something else" has no default job, so it opens too.
  const jobFoldOpen =
    !!errors.job?.length ||
    (jobFoldChoice ?? (draft.job !== '' || draft.objective === 'Something else'));
  const nothingChosen = draft.objective === '' && draft.job === '';
  // One privacy line under the choices. The account sentence lives in the page heading (owner 2a, 18 Nov 2026).
  const privacyLine = englishIsland('Nothing is sent until you check it.');
  // The Bangla guidance (board screen 10: it lives in the language button's sheet, W1-A's language sheet `extra` slot).
  // The same words stay on the page as a disclosure only when no language button is offered.
  const bengaliBody = (
    <>
      <p>
        আপনি কী অর্জন করতে চান, প্রতিষ্ঠান কোন দেশে এবং কোন বাজারে কাজ করতে চান তা জানান। পণ্য,
        যন্ত্রপাতির প্রয়োজন, সময় এবং প্রত্যাশিত ফল সংক্ষেপে লিখুন। প্রতিটি প্রতিষ্ঠানের কাজ ও গোপন
        তথ্য আলাদা রাখা হয়।
      </p>
      <p>
        {realMode
          ? 'শেষ ধাপে আপনার যোগাযোগের তথ্য দিন এবং অ্যাকাউন্ট তৈরি করুন বা সাইন ইন করুন। ইমেইল যাচাই করার পরে আপনার ব্যক্তিগত অ্যাকাউন্টে অনুরোধ এবং উত্তর দেখতে পারবেন। এখন নথি আপলোড করতে হবে না।'
          : 'শুধু কাল্পনিক পরীক্ষামূলক তথ্য এবং @example.invalid ঠিকানা ব্যবহার করুন। প্রকৃত গ্রাহকের কাজ এখানে গ্রহণ করা হচ্ছে না। নথি এখন আপলোড করতে হবে না।'}
      </p>
    </>
  );
  const bengaliGuidance = useMemo(
    () => (
      <section lang="bn" dir="ltr" className="language-sheet-guide" data-plan-guidance="">
        <h3>বাংলায় সংক্ষিপ্ত নির্দেশনা</h3>
        {bengaliBody}
      </section>
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the body only changes with realMode
    [realMode],
  );
  // The summary line counts the three answers the summary shows, out of three.
  const chosenCount =
    (chosenJob ? 1 : 0) +
    (countryCodes.includes(draft.companyCountry as (typeof countryCodes)[number]) ? 1 : 0) +
    (draft.marketCode === 'EU' ||
    countryCodes.includes(draft.marketCode as (typeof countryCodes)[number])
      ? 1
      : 0);
  // The words the left pane and the saved screen show for the answers still in this tab.
  const goalWords = chosenJob ? say(jobWord(chosenJob.key)) : '';
  const companyName = countryCodes.includes(draft.companyCountry as (typeof countryCodes)[number])
    ? (regionNames.of(draft.companyCountry) ?? '')
    : '';
  const marketName =
    draft.marketCode === 'EU'
      ? say('form.where.eu')
      : countryCodes.includes(draft.marketCode as (typeof countryCodes)[number])
        ? (regionNames.of(draft.marketCode) ?? '')
        : '';
  const answersKept = [
    draft.job,
    draft.companyCountry,
    draft.marketCode,
    draft.whenNeeded,
    draft.offer,
    draft.notes,
    draft.name,
    draft.company,
    draft.email,
  ].filter((value) => String(value).trim() !== '').length;
  return (
    // Without real use (a preview or local copy) everything entered here is made up, and the page says so.
    <div
      className="ux-intake-layout"
      data-madeup-panel={realMode ? undefined : ''}
      data-plan-v10={windowDesign ? '' : undefined}
    >
      <div className="guide-plan-top">
        {/* UI/UX.v4 (owner 2a, 18 Nov 2026): the "Your Request" callout box is gone. Real mode keeps its one useful
            line in the page heading and the privacy line under the choices; the sample notice keeps its availability
            sentence in view and the rest of it one toggle away. */}
        {!realMode && (
          <div className="plan-sample-note" data-plan-sample="">
            {/* One short line under the heading (G29 round 1, D2): the availability sentence and the way to the whole
                notice, which holds the old lead and the rest. */}
            <details>
              <summary>
                <strong>{say('form.notice.sampleLead')}</strong>{' '}
                <span className="plan-sample-link">{english('Read the Test Notice')}</span>
              </summary>
              <p>{say('form.head.sampleLead')}</p>
              <p>
                {sayWith('form.notice.sampleUse', { domain: english('@example.invalid') })}{' '}
                {privateMode
                  ? 'Sample requests stay private to this account. '
                  : `${say('form.notice.sampleReceipt')} `}
                {say('form.notice.sampleEmail')}{' '}
                {englishIsland(
                  <>
                    <Link prefetch={false} href="/privacy">
                      Read the test intake notice
                    </Link>
                    .
                  </>,
                )}
              </p>
            </details>
            {translated && <p>{say('form.notice.englishParts')}</p>}
          </div>
        )}
        {languageChip ? (
          <LanguageSheetExtra>{bengaliGuidance}</LanguageSheetExtra>
        ) : (
          // Only English is offered, so there is no language button to hold the Bangla guidance: it stays here.
          <details lang="bn" className="guide-bn" data-plan-guidance="" dir="ltr">
            <summary>বাংলায় সংক্ষিপ্ত নির্দেশনা</summary>
            {bengaliBody}
          </details>
        )}
        <p role="status" aria-live="polite" className="guide-status" hidden={!message}>
          {showMessage(message)}
        </p>
        {draftNotice && (
          <p className="ux-draft-notice" aria-live="polite">
            {showMessage(draftNotice)}
          </p>
        )}
      </div>
      <div className={windowDesign ? 'guide-plan-body pv-window' : 'guide-plan-body'}>
        {windowDesign && (
          <PlanSide
            goal={goalWords}
            company={companyName}
            companyCode={draft.companyCountry}
            market={marketName}
            marketCode={draft.marketCode}
            when={draft.whenNeeded}
            note={draft.notes}
            budget={draft.budgetAmount ? `${draft.budgetAmount} ${draft.currency}`.trim() : ''}
          />
        )}
        <div className={windowDesign ? 'guide-plan-main pv-main' : 'guide-plan-main'}>
          {windowDesign && !realMode && finished && (
            <section className="receipt-saved" aria-labelledby="test-request-title">
              <PlanReceived
                test
                goal={goalWords}
                company={companyName}
                market={marketName}
                answers={answersKept}
                signedIn={false}
              />
              <h2 id="test-request-title">{word('home.v44.plan.saved.title')}</h2>
              <p>{english(message)}</p>
            </section>
          )}
          {realMode && pendingReady && (
            <section className="receipt-saved" aria-labelledby="pending-request-title">
              {windowDesign ? (
                <>
                  <PlanReceived
                    goal={goalWords}
                    company={companyName}
                    market={marketName}
                    answers={answersKept}
                    signedIn={!!account}
                  />
                  <h2 id="pending-request-title">{word('home.v44.plan.saved.title')}</h2>
                </>
              ) : (
                <h2 id="pending-request-title">{say('form.pending.title')}</h2>
              )}
              {translated ? (
                <p>
                  {say('form.pending.sameDevice')}
                  {englishIsland(
                    'Your request is saved privately for 24 hours while you activate your account and sign in.',
                  )}
                </p>
              ) : (
                <p>
                  Your request is saved privately for 24 hours while you activate your account and
                  sign in. Use this same device and browser. It is submitted to Corridra after that
                  step.
                </p>
              )}
              <div className="guide-actions">
                {account?.emailVerified ? (
                  <button
                    className="primary-link"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await claimSavedRequest(draftStorageKey, navigate);
                      } catch (error) {
                        setMessage(
                          error instanceof Error
                            ? error.message
                            : formEn['form.message.openFailed'],
                        );
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    {say('form.pending.open')}
                  </button>
                ) : (
                  <Link
                    prefetch={false}
                    className="primary-link"
                    href={accountAccessPath(account ? '/verify-email' : '/signin', '/plan')}
                  >
                    {account ? say('form.pending.activate') : say('form.pending.signIn')}
                  </Link>
                )}
                {!account && (
                  <Link
                    prefetch={false}
                    className="text-link"
                    href={accountAccessPath('/signup', '/plan')}
                  >
                    {say('form.pending.create')}
                  </Link>
                )}
                {!account && codeSignIn && (
                  <Link
                    prefetch={false}
                    className="text-link"
                    href={accountAccessPath('/signin', '/plan', 'code')}
                  >
                    {say('form.pending.codeSignIn')}
                  </Link>
                )}
                <button
                  className="button-secondary"
                  onClick={() => {
                    key.current = crypto.randomUUID();
                    submitted.current = false;
                    setPendingReady(false);
                    setPassword('');
                    setMessage('');
                    persist(draft, step);
                  }}
                >
                  {say('form.pending.return')}
                </button>
              </div>
            </section>
          )}
          {jobChoice && !finished && !pendingReady && (
            <section className="ux-job-choice" role="group" aria-labelledby="job-choice-text">
              <p id="job-choice-text">
                {jobChoice === noteOnlyChoice
                  ? wsa('wsa.plan.noteChoice')
                  : fill(wsa('wsa.plan.jobChoice'), {
                      job: say(jobWord(jobChoice as (typeof missionCatalogue)[number]['key'])),
                    })}
              </p>
              <div className="guide-actions">
                <button type="button" className="button-secondary" onClick={() => setJobChoice('')}>
                  {wsa('wsa.plan.jobChoice.continue')}
                </button>
                <button
                  type="button"
                  className="primary-link"
                  onClick={() => {
                    const fresh = withLinkChoices(empty);
                    key.current = crypto.randomUUID();
                    setDraft(fresh);
                    setDraftNotice('');
                    setJobChoice('');
                    setErrors({});
                    setStep(0);
                    persist(fresh, 0);
                    queueMicrotask(() => heading.current?.focus());
                  }}
                >
                  {wsa('wsa.plan.jobChoice.start')}
                </button>
              </div>
            </section>
          )}
          {!finished && !pendingReady && (
            <form className="intake-form" onSubmit={submit} noValidate inert={!ready || busy}>
              <PlanProgress
                line={progressLine}
                names={stepWords.map((word) => say(word))}
                current={step}
                listLabel={say('form.step.journey')}
                progressLabel={say('form.step.progress')}
              />
              {windowDesign && (
                <PlanStepper names={stepNames} current={step} onGo={(index) => move(index)} />
              )}
              {windowDesign && <PlanSegments count={stepWords.length} current={step} />}
              <h2 ref={heading} tabIndex={-1} className={step === 0 ? 'sr-only' : undefined}>
                {say(titles[step])}
              </h2>
              {Object.values(errors).some((messages) => messages.length) && (
                <div ref={errorSummary} className="ux-error-summary" tabIndex={-1} role="alert">
                  <strong>{say('form.summary.title')}</strong>
                  <p>{say('form.summary.body')}</p>
                </div>
              )}
              {step === 0 && (
                <fieldset>
                  <legend className="sr-only">{say('form.goal.legend')}</legend>
                  {firstQuestion ? (
                    <FirstQuestion
                      value={selectedPicture(draft.objective, draft.job)}
                      onChoose={(key) => {
                        const picture = pictures.find((item) => item.key === key);
                        if (picture?.defaultJob) change('job', picture.defaultJob);
                        // "Something else" has no default job: the person picks one from the list. The
                        // older objective handler would fill in "Validate a market", so it is not used.
                        else if (selectedPicture(draft.objective, draft.job) !== key)
                          change('objective', 'Something else', true);
                      }}
                    />
                  ) : (
                    <>
                      <p className="guide-hint">{english('Pick one. You can change it later.')}</p>
                      <div className="guide-options">
                        {objectiveOptions.map((v) => (
                          <label className="choice" key={v}>
                            <input
                              type="radio"
                              name="objective"
                              value={v}
                              checked={draft.objective === v}
                              onChange={() => change('objective', v)}
                            />
                            {say(objectiveWords[v])}
                          </label>
                        ))}
                      </div>
                    </>
                  )}
                  {error('objective')}
                  <PlanJobFold
                    id="plan-job-fold"
                    open={jobFoldOpen}
                    onToggle={() => setJobFoldChoice(!jobFoldOpen)}
                    label={english('Know the Exact Job? Choose It')}
                  >
                    <label className="field guide-more">
                      {say('form.goal.job')}
                      <select
                        value={draft.job}
                        onChange={(e) => change('job', e.target.value)}
                        required
                        aria-describedby="job-hint"
                      >
                        <option value="">{say('form.goal.choose')}</option>
                        {missionCatalogue.map((job) => (
                          <option key={job.key} value={job.key}>
                            {say(jobWord(job.key))}
                          </option>
                        ))}
                      </select>
                    </label>
                    <p id="job-hint" className="guide-hint">
                      {say('form.goal.hint')}
                    </p>
                  </PlanJobFold>
                  {error('job')}
                  <p className="guide-hint plan-privacy-line">
                    {privacyLine}
                    {realMode && (
                      <>
                        {' '}
                        {englishIsland(
                          <Link prefetch={false} href="/privacy">
                            Read the privacy and request notice
                          </Link>,
                        )}
                      </>
                    )}
                  </p>
                  {realMode && translated && (
                    <p className="guide-hint">{say('form.notice.englishParts')}</p>
                  )}
                </fieldset>
              )}
              {step === 1 && (
                <>
                  <SearchSelect
                    id="brief-companyCountry"
                    name="companyCountry"
                    label={say('form.where.company')}
                    options={countries}
                    pinned={pinnedCountries}
                    groupLabel={countryGroupLabel}
                    value={draft.companyCountry || null}
                    onChange={(value) => change('companyCountry', value ?? '')}
                    placeholder={say('form.where.chooseCountry')}
                    required
                    error={
                      errors.companyCountry?.[0] ? showMessage(errors.companyCountry[0]) : undefined
                    }
                  />
                  <SearchSelect
                    id="brief-marketCode"
                    name="marketCode"
                    label={say('form.where.market')}
                    options={[{ value: 'EU', label: say('form.where.eu') }, ...countries]}
                    pinned={['EU', ...pinnedCountries]}
                    groupLabel={countryGroupLabel}
                    value={draft.marketCode || null}
                    onChange={(value) => change('marketCode', value ?? '')}
                    placeholder={say('form.where.chooseMarket')}
                    required
                    error={errors.marketCode?.[0] ? showMessage(errors.marketCode[0]) : undefined}
                  />
                  <p className="guide-hint">
                    {say('form.where.hint')}{' '}
                    {draft.companyCountry &&
                      draft.marketCode &&
                      !(
                        draft.companyCountry === 'BD' &&
                        ([...openMarketCodes, ...euCountries] as string[]).includes(
                          draft.marketCode,
                        )
                      ) &&
                      (realMode ? say('form.where.realOther') : say('form.where.sampleOther'))}
                  </p>
                  {field('whenNeeded', say('form.where.when'), 'date')}
                  <fieldset>
                    <legend>{say('form.where.attendance')}</legend>
                    <div className="guide-options guide-options-row">
                      {attendanceOptions.map((v) => (
                        <label className="choice" key={v}>
                          <input
                            type="radio"
                            name="attendance"
                            checked={draft.attendance === v}
                            onChange={() => change('attendance', v)}
                          />
                          {say(attendanceWords[v])}
                        </label>
                      ))}
                    </div>
                    {error('attendance')}
                  </fieldset>
                  {draft.attendance === 'Yes' && (
                    <>
                      <div className="guide-pair">
                        {field('startDate', say('form.where.from'), 'date')}
                        {field('endDate', say('form.where.to'), 'date')}
                      </div>
                      {field('timezone', say('form.where.timezone'))}
                    </>
                  )}
                </>
              )}
              {step === 2 && (
                <>
                  <label className="field">
                    {delegation ? wsa('wsa.plan.trip.offer') : say('form.details.offer')}
                    <textarea
                      rows={4}
                      dir={translated ? 'auto' : undefined}
                      maxLength={1000}
                      value={draft.offer}
                      onChange={(e) => change('offer', e.target.value)}
                      placeholder={
                        delegation
                          ? wsa('wsa.plan.trip.offerExample')
                          : say('form.details.offerExample')
                      }
                      aria-invalid={!!errors.offer?.length}
                      aria-describedby={
                        errors.offer?.length ? 'offer-hint offer-error' : 'offer-hint'
                      }
                    />
                    {error('offer')}
                  </label>
                  <p id="offer-hint">
                    {delegation ? wsa('wsa.plan.trip.offerHint') : say('form.details.offerHint')}
                  </p>
                  {draft.job === 'machinery_procurement' && (
                    <div className="guide-pair">
                      {field('technicalPurpose', say('form.details.technicalPurpose'))}
                      {field('parameters', say('form.details.technicalParameters'))}
                    </div>
                  )}
                  {['sourcing', 'supplier_evaluation', 'factory_visits'].includes(draft.job) && (
                    <>{field('parameters', say('form.details.specifications'))}</>
                  )}
                  {[
                    'buyers',
                    'distributors',
                    'customers',
                    'market_entry',
                    'export_market_access',
                  ].includes(draft.job) && (
                    <>{field('parameters', say('form.details.targetBuyer'))}</>
                  )}
                  {draft.job === 'delegations' && (
                    <>
                      <div className="guide-pair">
                        {field('organiser', say('form.details.organiser'))}
                        {field('participants', say('form.details.participants'))}
                      </div>
                      <p className="guide-hint">
                        {withEnglish(
                          'form.details.delegationHint',
                          'Private offers and contacts are not shared with the organiser automatically.',
                        )}
                      </p>
                    </>
                  )}
                  {['sourcing', 'machinery_procurement'].includes(draft.job) && (
                    <details ref={budgetDetails}>
                      <summary>{say('form.budget.summary')}</summary>
                      {field('budgetAmount', say('form.budget.amount'))}
                      <label className="field">
                        {say('form.budget.currency')}
                        <select
                          value={draft.currency}
                          onChange={(e) => change('currency', e.target.value)}
                          aria-invalid={!!errors.currency?.length}
                          aria-describedby={errors.currency?.length ? 'currency-error' : undefined}
                        >
                          <option value="">{say('form.budget.none')}</option>
                          {Object.entries(currencies).map(([code, places]) => (
                            <option value={code} key={code}>
                              {fill(say('form.budget.option'), { code, places })}
                            </option>
                          ))}
                        </select>
                      </label>
                      {error('currency')}
                      {field('budgetBasis', say('form.budget.basis'))}
                      <p className="guide-hint">
                        {sayWith('form.budget.hint', {
                          cny: english('CNY 12.00'),
                          bhd: english('BHD 1.234'),
                        })}
                      </p>
                    </details>
                  )}
                  {error('requirements')}
                  <div className="ux-fold">
                    {foldToggle('details')}
                    <div id="fold-details" hidden={!foldOpen('details')}>
                      {['sourcing', 'supplier_evaluation', 'factory_visits'].includes(
                        draft.job,
                      ) && (
                        <div className="guide-pair">
                          {field('quantity', say('form.details.quantity'))}
                          {field('unit', say('form.details.unit'))}
                        </div>
                      )}
                      {draft.job === 'machinery_procurement' &&
                        field('preferences', say('form.details.siteConstraints'))}
                      {['sourcing', 'supplier_evaluation', 'factory_visits'].includes(draft.job) &&
                        field('preferences', say('form.details.supplierPreferences'))}
                      {[
                        'buyers',
                        'distributors',
                        'customers',
                        'market_entry',
                        'export_market_access',
                      ].includes(draft.job) && field('preferences', say('form.details.readiness'))}
                      {field('website', say('form.details.website'), 'url')}
                      <p className="guide-hint">{say('form.details.websiteHint')}</p>
                    </div>
                  </div>
                </>
              )}
              {step === 3 && (
                <>
                  <fieldset
                    aria-describedby={
                      errors.outcomes?.length ? 'outcomes-hint outcomes-error' : 'outcomes-hint'
                    }
                  >
                    <legend>
                      {say('form.results.legend')}{' '}
                      <span className="ux-required">({wsa('wsa.plan.required')})</span>
                    </legend>
                    <p id="outcomes-hint" className="guide-hint">
                      {wsa('wsa.plan.outcomesHint')}
                    </p>
                    <div className="guide-options">
                      {outcomeOptions.map((v) => (
                        <label className="choice" key={v}>
                          <input
                            type="checkbox"
                            checked={draft.outcomes.includes(v)}
                            onChange={(e) =>
                              change(
                                'outcomes',
                                e.target.checked
                                  ? [...draft.outcomes, v]
                                  : draft.outcomes.filter((o) => o !== v),
                              )
                            }
                          />
                          {say(outcomeWords[v])}
                        </label>
                      ))}
                    </div>
                    {error('outcomes')}
                  </fieldset>
                  <div className="ux-fold">
                    {foldToggle('results')}
                    <div id="fold-results" hidden={!foldOpen('results')}>
                      {field('worthwhile', say('form.results.worthwhile'))}
                      <label className="field">
                        {say('form.results.notes')}
                        <textarea
                          id="brief-notes"
                          rows={3}
                          dir={translated ? 'auto' : undefined}
                          maxLength={1000}
                          value={draft.notes}
                          onChange={(e) => change('notes', e.target.value)}
                          aria-invalid={!!errors.notes?.length}
                          aria-describedby={
                            errors.notes?.length
                              ? 'request-context-hint notes-error'
                              : 'request-context-hint'
                          }
                        />
                        {error('notes')}
                      </label>
                      <p id="request-context-hint">{say('form.results.contextHint')}</p>
                    </div>
                  </div>
                </>
              )}
              {step === 4 && (
                <>
                  {field('name', say('form.contact.name'), 'text', 'name')}
                  {field('company', say('form.contact.company'), 'text', 'organization')}
                  {field('email', say('form.contact.email'), 'email', 'email')}
                  <label className="choice" {...englishProps}>
                    <input
                      type="checkbox"
                      checked={draft.acknowledged}
                      onChange={(e) => change('acknowledged', e.target.checked)}
                    />
                    {realMode
                      ? 'I have read the privacy and request notice and agree to Corridra handling this request.'
                      : 'I have read the test intake notice and am submitting invented test details.'}
                  </label>
                  {error('acknowledged')}
                  {realMode && !privateMode && !account && (
                    <label className="field">
                      {say('form.contact.password')}
                      <input
                        type="password"
                        dir={translated ? 'ltr' : undefined}
                        autoComplete="new-password"
                        minLength={14}
                        maxLength={128}
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        aria-describedby="intake-password-help"
                      />
                      <span id="intake-password-help" className="guide-hint">
                        {withEnglish(
                          'form.contact.passwordHint',
                          'Your password goes only to the account provider.',
                        )}
                      </span>
                    </label>
                  )}
                  {realMode && !privateMode && (
                    <p className="guide-hint">
                      {account
                        ? sayWith('form.contact.signedInAs', { email: english(account.email) })
                        : `${say('form.contact.haveAccount')} `}{' '}
                      {!account && (
                        <Link
                          prefetch={false}
                          className="text-link"
                          href={accountAccessPath('/signin', '/plan')}
                        >
                          {say('form.contact.signInReturn')}
                        </Link>
                      )}
                    </p>
                  )}
                  <PlanContactNote realMode={realMode} account={account} />
                </>
              )}
              {windowDesign && (
                <p className="guide-hint plan-promise-line">
                  {englishIsland('Nothing here is an offer, a quote or a promise.')}
                </p>
              )}
              <PlanActionBar
                waiting={step === 0 && nothingChosen}
                note={
                  <>
                    {draftSaved && <>{english('Saved in this tab for up to 24 hours.')} </>}
                    <button
                      className="text-link"
                      type="button"
                      onClick={() => setClearAsking(true)}
                    >
                      {say('form.action.clearDraft')}
                    </button>
                  </>
                }
              >
                {step > 0 && (
                  <button
                    type="button"
                    className="button-secondary"
                    onClick={() => move(step - 1)}
                    disabled={busy}
                  >
                    {say('form.action.back')}
                  </button>
                )}
                <button
                  className="primary-link"
                  disabled={
                    !ready ||
                    busy ||
                    (realMode &&
                      !privateMode &&
                      step === 4 &&
                      (!accountChecked || !intakeAvailable))
                  }
                >
                  {busy
                    ? say('form.action.saving')
                    : step === 4
                      ? realMode && !privateMode && !account
                        ? say('form.action.createAccount')
                        : say('form.action.submit')
                      : step === 0 && nothingChosen && !translated
                        ? 'Pick One to Continue'
                        : say('form.action.continue')}
                </button>
              </PlanActionBar>
            </form>
          )}
          {!finished && !pendingReady && (
            <Dialog
              open={clearAsking}
              onClose={() => setClearAsking(false)}
              title={say('form.clear.title')}
              closeLabel={say('form.action.close')}
            >
              <p>
                {say('form.clear.body') === formEn['form.clear.body']
                  ? english(say('form.clear.body'))
                  : say('form.clear.body')}
              </p>
              <div className="ux-dialog-actions">
                <button
                  type="button"
                  className="button button-secondary"
                  data-autofocus=""
                  onClick={() => setClearAsking(false)}
                >
                  {say('form.action.cancel')}
                </button>
                <button
                  type="button"
                  className="primary-link"
                  onClick={() => {
                    // Cleared answers start again from what the link asked for (CQ-14).
                    const fresh = withLinkChoices(empty);
                    key.current = crypto.randomUUID();
                    setDraft(fresh);
                    setDraftNotice('');
                    setJobChoice('');
                    setStep(0);
                    setErrors({});
                    persist(fresh, 0);
                    setClearAsking(false);
                  }}
                >
                  {say('form.action.clearDraft')}
                </button>
              </div>
            </Dialog>
          )}
          {receipt && (
            <section className="receipt-panel" aria-labelledby="plan-receipt-title">
              <p className="label">{say('form.receipt.label')}</p>
              <h2 id="plan-receipt-title">{say('form.receipt.title')}</h2>
              <p>
                {translated ? (
                  <>
                    {!deviceSaved && say('form.receipt.saveBeforeClosing')}
                    {englishIsland(`${receiptReaders} ${receiptExpiry}`)}
                  </>
                ) : deviceSaved ? (
                  `${receiptReaders} ${receiptExpiry}`
                ) : (
                  `${receiptReaders} ${say('form.receipt.saveBeforeClosing')} ${receiptExpiry}`
                )}
              </p>
              {deviceSaved ? (
                <p className="guide-hint">
                  {english(
                    'Your request is saved on this device. You do not need to copy a code. Use another device? Copy the code first.',
                  )}{' '}
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => {
                      forgetReceipt(browserStores());
                      setDeviceSaved(false);
                      setForgotten(true);
                    }}
                  >
                    {say('form.receipt.forget')}
                  </button>
                </p>
              ) : (
                forgotten && (
                  <p className="guide-hint" {...englishProps}>
                    This device no longer remembers your request. Copy the code now if you still
                    need it.
                  </p>
                )
              )}
              <label className="field">
                {say('form.receipt.code')}
                <input
                  readOnly
                  dir={translated ? 'ltr' : undefined}
                  value={receipt}
                  autoComplete="off"
                  spellCheck={false}
                  onFocus={(event) => event.currentTarget.select()}
                />
              </label>
              <button type="button" className="button-secondary" onClick={copyReceipt}>
                {say('form.receipt.copy')}
              </button>
            </section>
          )}
          {finished && (
            <button
              type="button"
              className="button-secondary guide-receipt-reset"
              onClick={() => {
                submitted.current = false;
                key.current = crypto.randomUUID();
                setFinished(false);
                setDraftNotice('');
                setReceipt('');
                setDraft(empty);
                setStep(0);
                setMessage('');
                setErrors({});
                setDeviceSaved(false);
                setForgotten(false);
                forgetReceipt(browserStores());
                persist(empty, 0);
              }}
            >
              {say('form.receipt.another')}
            </button>
          )}
          <section id="receipt-check" tabIndex={-1} className="receipt-panel" hidden={privateMode}>
            {/* V-57: one open form per page. The receipt check stays folded until it is needed: it
                opens by itself when a receipt exists, a check has an answer, or the page was opened
                at #receipt-check (the account page and the tools list link there). */}
            <details
              className="receipt-disclosure"
              open={receiptOpen}
              onToggle={(event) => setReceiptChoice(event.currentTarget.open)}
            >
              <summary>
                <h2>{realMode ? say('form.check.realTitle') : say('form.check.sampleTitle')}</h2>
              </summary>
              <form className="operator-form" onSubmit={check} noValidate>
                <label className="field">
                  {say('form.check.code')}
                  <input
                    required
                    dir={translated ? 'ltr' : undefined}
                    value={checkCode}
                    onChange={(e) => {
                      setCheckCode(e.target.value);
                      setCheckEmpty(false);
                    }}
                    autoComplete="off"
                    maxLength={64}
                    aria-invalid={checkEmpty}
                    aria-describedby={checkEmpty ? 'check-hint check-error' : 'check-hint'}
                  />
                </label>
                <p id="check-hint" className="guide-hint">
                  {realMode ? wsa('wsa.plan.check.hintReal') : wsa('wsa.plan.check.hintSample')}
                </p>
                {checkEmpty && (
                  <p id="check-error" role="alert" className="field-error">
                    {wsa('wsa.plan.check.empty')}
                  </p>
                )}
                <button className="primary-link" disabled={!ready || busy}>
                  {say('form.check.submit')}
                </button>
              </form>
              {result && (
                <div>
                  <p>
                    {sayWith('form.check.status', {
                      // A request with a receipt was sent, so it is never shown as a draft (D6).
                      status: (
                        <strong {...englishProps}>
                          {customerStatusLabel(result.status, true).label}
                        </strong>
                      ),
                    })}
                  </p>
                  {result.replies.length ? (
                    result.replies.map((r, i) => (
                      <article className="detail-card" key={i}>
                        <p dir={translated ? 'auto' : undefined}>{r.body}</p>
                        <time dateTime={r.createdAt}>
                          {formatDateTime(r.createdAt, translated ? { locale: tag } : {})}
                        </time>
                      </article>
                    ))
                  ) : (
                    <p>{say('form.check.noReply')}</p>
                  )}
                </div>
              )}
            </details>
            {realMode && !privateMode && !account && codeSignIn && (
              <p className="guide-hint">
                <Link
                  prefetch={false}
                  className="text-link"
                  href={accountAccessPath('/signin', '/account', 'code')}
                >
                  {say('form.pending.codeSignIn')}
                </Link>
              </p>
            )}
          </section>
        </div>
        {!windowDesign && !finished && (
          <aside
            className="ux-brief-summary"
            aria-label={realMode ? say('form.side.realLabel') : say('form.side.sampleLabel')}
          >
            {/* B2a (D-006): the wide-screen heading sits inside the panel, so the panel is one sticky box. */}
            <details className="ux-brief-details">
              <summary>
                <span>
                  <span className="plan-summary-heading">
                    {realMode ? say('form.side.realHeading') : say('form.side.sampleHeading')}
                  </span>
                  <span className="ux-brief-count">{english(`, ${chosenCount} of 3 chosen`)}</span>
                </span>
              </summary>
              <p className="plan-summary-heading ux-brief-heading">
                {realMode ? say('form.side.realHeading') : say('form.side.sampleHeading')}
              </p>
              <dl>
                <div>
                  <dt>{say('form.side.objective')}</dt>
                  <dd>{chosenJob ? say(jobWord(chosenJob.key)) : say('form.side.notChosen')}</dd>
                </div>
                <div>
                  <dt>{say('form.side.country')}</dt>
                  <dd>
                    {countryCodes.includes(
                      draft.companyCountry as (typeof countryCodes)[number],
                    ) ? (
                      <Flagged code={placeMark(draft.companyCountry)}>
                        {regionNames.of(draft.companyCountry)}
                      </Flagged>
                    ) : (
                      say('form.side.notChosen')
                    )}
                  </dd>
                </div>
                <div>
                  <dt>{say('form.side.market')}</dt>
                  <dd>
                    {draft.marketCode === 'EU' ? (
                      <Flagged code="eu">{say('form.where.eu')}</Flagged>
                    ) : countryCodes.includes(draft.marketCode as (typeof countryCodes)[number]) ? (
                      <Flagged code={placeMark(draft.marketCode)}>
                        {regionNames.of(draft.marketCode)}
                      </Flagged>
                    ) : (
                      say('form.side.notChosen')
                    )}
                  </dd>
                </div>
                {/* The budget row shows only once a budget is given; most jobs never ask for one (CQ-49). */}
                <div hidden={!draft.budgetAmount}>
                  <dt>{say('form.side.budget')}</dt>
                  <dd>
                    {!draft.budgetAmount ? (
                      say('form.side.notSupplied')
                    ) : !translated ? (
                      `${draft.budgetAmount} ${draft.currency || say('form.side.noCurrency')}`
                    ) : draft.currency ? (
                      english(`${draft.budgetAmount} ${draft.currency}`)
                    ) : (
                      <>
                        {english(draft.budgetAmount)} {say('form.side.noCurrency')}
                      </>
                    )}
                  </dd>
                </div>
              </dl>
              <p>
                {englishIsland(
                  'Nothing is sent until you check it. Nothing here is an offer, a quote or a promise.',
                )}
              </p>
            </details>
          </aside>
        )}
      </div>
    </div>
  );
}
