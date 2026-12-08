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
  /** A saved, unsent request is a row of the list: this word is its status (the owner's vocabulary rule keeps "draft" off customer screens), and Continue is what the row does. */
  draft: 'Saved',
} as const;

/**
 * A segment's count on v18 (My Work): the number as is when the page holds the whole list, "N+" when the list may be
 * longer than what was read. A list nobody read has no count at all, so callers pass undefined instead of a number.
 */
export function v18Count(count: number, partial: boolean): string {
  return partial ? `${count}+` : String(count);
}

/**
 * The words of the request Room on v18 (canvas, 3 Dec 2026), English only until native review. Actions are Title Case, no
 * word has a dash, and nothing here claims a file was scanned (ADR-056: files are not scanned).
 */
export const v18RoomWords = {
  navLabel: 'Request views',
  tabs: { overview: 'Overview', results: 'Results', messages: 'Messages', details: 'Details' },
  sent: (reference: string | undefined) => `Request sent. ${reference ?? 'It'} is now in My Work.`,
  band: {
    eyebrow: 'Your next step',
    received: {
      title: 'Nothing for you to do yet.',
      body: 'We are reviewing your request. We will tell you here when something needs you.',
      action: 'Ask a Question',
    },
    inProgress: {
      body: 'The Corridra team will tell you here when something needs you.',
      action: 'Ask a Question',
    },
    report: {
      body: 'Each fact in the report shows how it is known.',
      action: 'Review Report',
      ready: 'Review the report.',
      found: (count: number, noun: string) =>
        `Review the report: ${count} ${noun}${count === 1 ? '' : 's'} found.`,
    },
    withdrawn: {
      eyebrow: 'Withdrawn',
      title: 'You withdrew this request.',
      body: 'The team has stopped work. You can undo this from My Work, Closed.',
      action: 'Undo Withdrawal',
    },
    unreadable: {
      title: 'We could not check this report just now.',
      body: 'Nothing was saved and nothing has changed.',
      action: 'Try Again',
    },
  },
  steps: {
    heading: 'What happens next',
    review: { title: 'We review your request', hint: 'This is where you are now.' },
    report: {
      title: 'We send you a report',
      hint: 'Suppliers, meetings and evidence, all in this room.',
    },
    decide: { title: 'You decide', hint: 'Visit, compare, or ask for more.' },
  },
  inReport: {
    heading: 'In the report',
    withEvidence: 'With evidence',
    delivered: 'Delivered',
  },
  meeting: {
    proposed: 'Meeting proposed',
    wantsToMeet: (company: string) => `${company} wants to meet`,
    seeAll: 'See the Meeting',
  },
  results: {
    emptyTitle: 'Nothing to review yet',
    emptyBody:
      'When the team delivers a report, suppliers, meetings and evidence appear here automatically. You do not need to save anything.',
    legend: 'What the labels mean',
    loading: 'Opening your report.',
    readyTitle: 'Your report is ready',
    readyBody: 'Open it to read it in this room.',
    inLibrary: 'Your report is in My Work, Reports.',
    library: 'See Reports',
    retry: 'Try Again',
    unreadable: 'We could not read your report. Try again.',
    none: 'The report has no companies to list yet.',
  },
  messages: {
    heading: 'Messages with the Corridra team',
    empty: 'No replies yet. Write below and the team answers here.',
    notAvailable: 'Messages are not available yet.',
    loadError: 'We could not load your messages. Try again.',
    composer: 'Write to the Corridra team',
    attach: 'Attach a File',
    send: 'Send',
    sendReason: 'Write a message to send it.',
    busy: 'Sending…',
    sent: 'Message sent.',
    sendError: 'We could not send your message. Your words are kept. Try again.',
    teamLine: 'The team replies here. You will see it on Home.',
    you: 'You',
    team: 'Corridra team',
    question: 'Question',
    remove: (name: string) => `Remove ${name}`,
    tooBig: (name: string) => `${name} is over 4 MB.`,
    wrongType: (name: string) => `${name} is not a supported file.`,
    tooMany: 'You can attach up to 5 files.',
    uploadError: (name: string) => `We could not upload ${name}. Try again.`,
    fileRule: 'PDF, PNG, JPG, DOCX, XLSX, CSV or TXT. Up to 4 MB each, 5 per message.',
    download: (name: string) => `Download ${name}`,
    ask: {
      heading: 'Ask a question',
      body: 'Questions are free. The team answers here.',
      label: 'Your question',
      action: 'Ask a Question',
      sent: 'Question sent. The answer arrives here.',
      reason: 'Write a question to ask it.',
    },
  },
  details: {
    answers: 'Your answers, as sent',
    kept: 'Your original is kept exactly as sent.',
    business: 'Business',
    notProvided: 'Not provided',
    withdrawHeading: 'Withdraw this request',
    withdrawBody: 'The team stops work on it. You can undo this from My Work, Closed.',
    withdrawAction: 'Withdraw Request',
    withdrawnOn: (date: string) => `Withdrawn on ${date}. Your reason is kept with the request.`,
    undo: 'Undo Withdrawal',
    undone: 'Withdrawal undone. The team can work on this request again.',
    notice: 'A request is not a contract, a confirmed meeting or a deal.',
  },
  sheet: {
    title: 'Withdraw this request?',
    body: 'Tell the team why, in a few words. They will stop work. You can undo this later.',
    reasonShared: 'The team will read your reason.',
    label: 'Reason (10 to 500 characters)',
    keep: 'Keep Request',
    withdraw: 'Withdraw Request',
    short: 'Add at least 10 characters.',
    long: 'Shorten to 500 characters.',
    busy: 'Withdrawing…',
    done: 'Request withdrawn. You can undo this from My Work, Closed.',
    closed: 'Withdrawing requests is not open yet.',
    notWithdrawable: 'This request is closed, so there is nothing left to withdraw.',
    denied: 'This request is not available to change.',
    checkReason: 'Check the reason: it needs 10 to 500 characters.',
    failed: 'The change was not confirmed. Try again.',
    unreachable: 'We could not reach Corridra. Try again.',
    count: (used: number) => `${used} of 500`,
  },
  help: {
    heading: 'Need hands-on help?',
    title: 'Paid local help',
    body: 'A quote lists every cost and everything left out. Nothing is charged until you accept.',
    action: 'Get Paid Local Help',
    crumb: 'Request',
    h1: 'Get paid local help',
    lead: (title: string, reference: string | undefined, business: string | undefined) =>
      `For ${title}${reference ? ` (${reference})` : ''}${business ? ` · Acting for ${business}` : ''}`,
    group: 'Which help do you need?',
    hints: {
      'managed-sourcing': 'Matched to your request. Priced for a fixed scope.',
      'managed-market-access': 'A buyer, partner or market-entry objective.',
      'managed-delegation': 'A group programme with participant objectives.',
    } as Record<string, string>,
    note: 'We reply with a quote that lists every cost and everything left out. Accepting records your order intent only. Nothing is charged.',
    send: 'Request a Quote',
    busy: 'Sending…',
    sentDone: 'Quote requested. The reply arrives in this request.',
    open: 'Open the Request',
    loadError: 'We could not load the help options. Try again.',
    retry: 'Try Again',
    none: 'No help options are offered right now.',
    noBusiness: 'We could not tell which business this request is for. Use the full help form.',
    fullForm: 'Use the Full Help Form',
    failed: 'We could not send your request for a quote. Try again.',
    unsure:
      'We could not confirm that the request was sent. Send it again; it cannot be sent twice.',
  },
} as const;

/**
 * Delegations (canvas, 3 Dec 2026): one page with Taking part and Organising as two links (`?tab=`). English only, like
 * the other v18 words. The Start a Request link opens New Request with the goal preset (see `lib/ux/new-request-goal.ts`).
 */
export const v18DelegationWords = {
  title: 'Delegations',
  organiseAction: 'Organise a Delegation',
  leadBefore: 'Programmes you take part in or organise. Want Corridra to run one for you? ',
  startRequest: 'Start a Request',
  tabsLabel: 'Delegations',
  takingPart: 'Taking part',
  organising: 'Organising',
  emptyTakingPart: 'You are not taking part in a delegation yet.',
  emptyOrganising: 'You are not organising a delegation yet.',
  loadError: 'We could not load your delegations. Try again.',
  tryAgain: 'Try Again',
  partial: 'This list may be longer than what we could read.',
  registration: 'Registration',
  continueAction: 'Continue',
  yourProgramme: 'Your programme',
  reviewApplications: 'Review Applications',
  haveCode: 'I have an invitation code or a link',
  stepOf: (step: number, total: number, name: string) => `Step ${step} of ${total}: ${name}`,
} as const;

/**
 * Organising list (owner, 6 Dec 2026): programmes grouped as Needs you, On track and Finished. English only until native
 * review. Actions are Title Case; a line states only what the programme's own records say, and a filled stage with no
 * record is an "Earlier stage", never Done. No money and no participant detail is ever worded here.
 */
export const v18OrganisingWords = {
  lead: 'Programmes you run, with what needs you first.',
  newProgramme: 'New Programme',
  library: 'Library',
  groups: {
    needs: 'Needs you',
    onTrack: 'On track',
    finished: 'Finished',
    unchecked: 'Checking',
    programmes: 'Your programmes',
  },
  seeAll: 'See All',
  showFewer: 'Show Fewer',
  seeAllFor: (group: string) => `See All, ${group}`,
  showFewerFor: (group: string) => `Show Fewer, ${group}`,
  openFor: (name: string) => `Open: ${name}`,
  open: 'Open',
  created: (date: string) => `Created ${date}`,
  datesRange: (from: string, to: string) => `${from} to ${to}`,
  endedOn: (date: string) => `Ended ${date}`,
  archived: 'Archived',
  stageOf: (step: number, total: number, name: string) => `Stage ${step} of ${total}: ${name}`,
  /** The room names the stage being viewed and, where it is another one, the stage the programme is at. */
  stageNowIs: (name: string) => `Now: ${name}`,
  /** The one Next Step card of the room, for the stage being viewed (owner boards J16 and J17, 8 Dec 2026). */
  stageNext: {
    eyebrow: 'Your next step',
    setup: {
      title: 'Publish the programme',
      line: 'Check the basics, terms and fees, then invite people.',
      button: 'Go to Invite',
    },
    invite: {
      title: 'Invite your participants',
      line: 'Create a code for each person, or share the public page.',
      button: 'Go to Register',
    },
    register: {
      title: 'Answer the applications',
      line: 'Answer each application, then see who has registered.',
      button: 'Go to Plan the Days',
    },
    plan: {
      title: 'Plan the days',
      line: 'Give each task an owner and set the agenda.',
      button: 'Go to Run',
    },
    run: {
      title: 'Record who came',
      line: 'Mark attendance and check payments people say they made.',
      button: 'Go to Report',
    },
    report: {
      title: 'Review the report',
      line: 'Check the results, then export or save as a template.',
    },
    /** Register, once the applications are read: how many wait for an answer. */
    waitingLine: (waiting: number) =>
      waiting === 0
        ? 'No applications are waiting for your answer.'
        : waiting === 1
          ? '1 application is waiting for your answer.'
          : `${waiting} applications are waiting for your answer.`,
  },
  /** The count tiles at the head of Invite, Register and Report. A count that is not read says so, never zero. */
  tiles: {
    invitations: 'Invitations',
    toAnswer: 'Applications to answer',
    registered: 'Registered',
    places: 'Places',
    placesTaken: 'Places taken',
    notMeasured: 'Not measured yet',
    noLimit: 'No limit',
  },
  stagesLabel: 'Stages of this programme',
  stagesLabelFor: (name: string) => `Stages of ${name}`,
  nextFor: (button: string, name: string) => `${button}: ${name}`,
  registeredCount: (count: number) => `${count} registered`,
  activitiesScheduled: (scheduled: number, total: number) =>
    `${scheduled} of ${total} ${total === 1 ? 'activity' : 'activities'} scheduled`,
  checkingLine: 'Checking the records of this programme.',
  failedLine: 'The records of this programme could not be read, so nothing is claimed about it.',
  tryAgain: 'Try Again',
  workspaceLabel: 'Workspace',
  allWorkspaces: 'All Workspaces',
  showArchived: 'Show Archived Programmes',
  hideArchived: 'Hide Archived Programmes',
  noneTitle: 'No programmes here',
  noneLine: 'Nothing matches this workspace. Choose All Workspaces, or start a new programme.',
  noneActiveLine: 'Every programme here is archived. Show Archived Programmes to see them.',
  emptyHelp: 'Start one to invite people and keep your plan, terms and records together.',
  summary: {
    needs: (count: number) =>
      count === 1 ? '1 programme needs you' : `${count} programmes need you`,
    nothingNeeds: 'Nothing needs you right now',
    onTrack: (count: number) => `${count} on track`,
    finished: (count: number) => `${count} finished`,
    beingChecked: (count: number) => `${count} being checked`,
  },
  next: (button: string) => `Next: ${button}`,
  why: (cause: string) => `Why: ${cause}`,
  causes: {
    applications: 'People applied and are waiting for your yes or no.',
    noInvitations: 'No invitations are recorded yet.',
    overlaps: 'Some activities in your plan overlap.',
    review: 'Some activities are waiting for your review.',
  },
  /** Spoken only: a filled segment with no record behind it is an "Earlier stage", never "Done". */
  stageStates: { done: 'Done', now: 'Now', later: 'Later', earlier: 'Earlier stage' },
  howOpen: 'See How It Works',
  howClose: 'Hide How It Works',
  howTitle: 'How organising works',
  howBody:
    'You run a programme in six stages: Set up, Invite, Register, Plan the days, Run, Report. Each programme below shows where it is and the one thing to do next. Corridra keeps your records and moves no money.',
} as const;

/**
 * The programme room on the Organising side (owner, 6 and 7 Dec 2026), English only until native review: one line of purpose
 * under each of the five view names, the stage links and the planning note. Actions are Title Case. Nothing
 * here claims a record Corridra does not hold, and Corridra moves no money.
 */
export const v18ProgrammeRoomWords = {
  purposes: {
    overview: 'The programme at a glance: where you are, the public page and the dates.',
    people:
      'Invite people, answer applications, and set who may take part and how many places there are.',
    plan: 'Your own plan for the days: tasks, a timed agenda and attendance.',
    terms: 'What participants agree to, and the money you record. Corridra moves no money.',
    results:
      'What came out of the programme, as reported by you and by participants who chose to share.',
  },
  /** The one menu on the public page card that holds Share on WhatsApp, Share on Facebook and Take the Page Down. */
  shareAndMore: 'Share and More',
  /** Terms and fees and Results: one line each that names the only Library part that belongs there. */
  feeSchedulesLine: 'Fee Schedules are shared across your programmes.',
  feeSchedulesLink: 'Open Fee Schedules in the Library',
  exportsLink: 'Open Exports in the Library',
  /** Programme and meetings: the one task table that replaces the Tasks, Reminders and Timed agenda lists. */
  tasksTable: {
    heading: 'Tasks and schedule',
    task: 'Task',
    owner: 'Owner',
    status: 'Status',
    when: 'When',
    edit: 'Edit',
    notScheduled: 'Not scheduled',
    nothingOpen: 'Every task is done or cancelled.',
    nothingOpenYet: 'No open task among the tasks loaded so far.',
    noOwner: 'No one yet',
    addActivityTitle: 'Add an activity',
    addActivityLine:
      'Pick a task, set start, end and who attends. Opens only when you press the button.',
    addActivity: 'Add an Activity',
    closeActivity: 'Cancel Adding',
  },
  /** Programme and meetings: the accessible name of a task's owner list. */
  ownerOf: (title: string) => `Owner of ${title}`,
  /** Participants and eligibility: the counts row and the invitation card. */
  counts: 'Counts',
  inviteCard: 'Invite a participant',
  /** Programme and meetings: in place of "create a task in Plan and report", which is not a view of the organising room. */
  noTasksToSchedule: 'Add a Task on this view, then return here to schedule it.',
  /** Programme and meetings: the accessible names of a task's row controls. */
  cancelEditingTask: (seq: number) => `Cancel Editing task ${seq}`,
  /** Programme and meetings: the heading of the list that holds tasks the table does not show yet. */
  moreTasksHeading: 'Tasks not in the table yet',
  /** Terms and fees: the title of the card that holds the money records, Charge Participants and the entries. */
  moneyCardTitle: 'Money you record',
  /** Results: the closed line that holds the note on where the meeting counts come from. */
  meetingCountsSummary: 'Where These Counts Come From',
  /** Participants and eligibility: the counts row. */
  applicationsToAnswer: 'Applications to answer',
  places: 'Places',
  noLimit: 'No limit',
  stagesGroupLabel: 'Where this programme stands',
  stageChecking: 'Checking where this programme stands…',
  /** The accessible name of a stage in the room's stage bar: its name, its state and the view it opens. */
  stageLinkName: (stage: string, state: string, view: string) =>
    `${stage}, ${state}, opens ${view}`,
  planningNote:
    'This page is for planning. These are your own records. Corridra does not collect, hold or send money.',
} as const;

/**
 * The sections of each stage of the organising room (owner boards J16 and J17, 8 Dec 2026): a title and one line saying why the
 * section exists. English only until native review. A section the board does not place keeps the words its panel already used.
 */
export const v18StageSectionWords = {
  overview: { title: 'Programme', why: 'The basics people see first.' },
  eligibility: {
    title: 'Who can take part and how many',
    why: 'People are checked against these rules. Places are the minimum to run and the maximum.',
  },
  terms: {
    title: 'Terms and fees',
    why: 'The rules people accept, and what you will record as fees. Each currency stays on its own line and is never added to another.',
  },
  page: {
    title: 'Public page',
    why: 'The page where people can apply. Publish it when the set up is right.',
  },
  invitations: {
    title: 'Invite a participant',
    why: "Give a label only you see. Add an email only with the person's permission. Corridra creates a one-time code, shown once.",
    cards: {
      invite:
        "Give a label only you see. Add an email only with the person's permission. Corridra creates a one-time code, shown once.",
      list: 'Every code with its state. Email Invitation sends the code only when you press it.',
    },
  },
  share: {
    title: 'Share the public page',
    why: 'People without a code can apply here. You answer each application in the next stage.',
  },
  applications: {
    title: 'Applications to answer',
    why: 'You decide who gets a place. Their words are their own statement; Corridra does not check them.',
  },
  registered: {
    title: 'Registered',
    why: 'Each person who registered, with a way to end their programme access.',
  },
  companies: {
    title: 'Companies and readiness',
    why: 'Which companies are registered and whether their terms and profile are current.',
  },
  tasks: {
    title: 'Tasks',
    why: 'Who does what, and when. One table. Choosing an owner records it; nothing is sent to them.',
  },
  agenda: {
    title: 'Agenda',
    why: 'The timed days, in the programme time zone. Each activity says who attends.',
  },
  reminders: { title: 'Reminders', why: 'Your own notes for the days. Nothing is sent.' },
  charges: {
    title: 'Charges',
    why: 'Record what each person owes, per currency. Corridra holds no money.',
  },
  attendance: {
    title: 'Attendance',
    why: 'You write down who came. Corridra does not watch the event.',
  },
  payments: {
    title: 'Payments to check',
    why: 'A participant says they paid. Check your own bank, then mark it received.',
  },
  open: { title: 'Tasks still open', why: 'What has not been done yet.' },
  totals: {
    title: 'Money',
    why: 'Per currency. Never converted or added together.',
  },
  report: {
    title: 'Programme report',
    why: 'Only what people agreed to share and what you recorded. Consent notes are kept word for word.',
  },
  results: {
    title: 'Meeting results',
    why: 'Counts only for meetings people chose to share.',
  },
  /** Plan the days: Charges draws only the button; Run: no payment waiting. */
  shareNotPublished: 'Publish the public page in Set up, then share it here.',
  /** Report: the one row of actions at the end of the stage. */
  actions: {
    exports: 'Exports',
    saveAsTemplate: 'Save as Template',
    archive: 'Archive Programme',
  },
} as const;

/**
 * Library (owner, 6 Dec 2026): templates, fee schedules, series and exports of one workspace, on one page under
 * Delegations, Organising. English only until native review. Actions are Title Case; nothing here is money or a promise.
 */
export const v18LibraryWords = {
  title: 'Library',
  contextHere: 'Organising',
  lead: 'Your templates, fee schedules, series and exports. Everything here is a record you keep.',
  viewsLabel: 'Library views',
  views: {
    templates: 'Templates',
    'fee-schedules': 'Fee Schedules',
    series: 'Series',
    exports: 'Exports',
  },
  workspaceLabel: 'Workspace',
  noWorkspaceTitle: 'No workspace to show',
  noWorkspaceLine: 'The Library belongs to a workspace you organise in. Add a workspace first.',
  noWorkspaceAction: 'Go to Organising',
  loadError: 'Your Library could not be read. Nothing has changed.',
  tryAgain: 'Try Again',
} as const;

/**
 * Taking part list and programme page (owner, 6 Dec 2026, "build it exactly like the prototype"). English only until
 * native review. Actions are Title Case; every line states only what the registration's own reads say.
 */
export const v18TakingPartWords = {
  lead: 'Programmes you are registered for, with what needs you first.',
  joinAction: 'Join a Delegation',
  groups: {
    needs: 'Needs you',
    waiting: 'Waiting',
    upToDate: 'Up to date',
    unchecked: 'Not checked yet',
    registrations: 'Your registrations',
  },
  seeAll: 'See All',
  showFewer: 'Show Fewer',
  seeAllFor: (group: string) => `See All, ${group}`,
  showFewerFor: (group: string) => `Show Fewer, ${group}`,
  endedLink: (count: number) =>
    `${count} ${count === 1 ? 'ended registration' : 'ended registrations'}`,
  endedNote: '(not eligible, or you gave up the place)',
  endedHide: 'Hide Ended Registrations',
  open: 'Open',
  registeredOn: (date: string) => `Registered ${date}`,
  taskDue: (date: string) => `Task due ${date}`,
  uncheckedLine: 'Details of this registration are not shown yet.',
  next: {
    termsTitle: 'Read and accept the changed terms',
    termsLine: 'The organiser changed the programme terms.',
    termsButton: 'Read the Terms',
    placeTitle: 'Confirm your place',
    placeOpenLine: 'A place is open for you in the organiser’s records.',
    placeWaitlistLine: 'The waiting list is open for you in the organiser’s records.',
    placeButton: 'Confirm Your Place',
    feeTitle: 'Review the recorded fee',
    feeButton: 'Review the Fee',
    taskButton: 'Open the Task',
    taskNoDue: 'No due date is recorded.',
    waitingTitle: 'Nothing for you to do yet',
    waitingLine: 'The organiser decides.',
    fullLine: 'The programme is full and has no waiting list.',
    doneTitle: 'Nothing is waiting on you',
    doneLine: 'Everything the records ask of you is done.',
  },
  taskAlso: (due: string | null) =>
    due ? `A task is also due on ${due}.` : 'A task is also open.',
  taskDueLine: (due: string) => `Due ${due}.`,
  programme: {
    back: 'Taking part',
    contextHere: 'Taking part',
    nextEyebrow: 'Your next step',
    trackerLabel: 'Your way through this programme',
    placeTitle: 'Your place',
    feeTitle: 'Fee and payment',
    feeLead: 'As recorded by the organiser. Amounts stay in the currency they were recorded in.',
    outstanding: 'Outstanding',
    nothingOutstanding: 'Nothing is outstanding as recorded by the organiser.',
    noFeeRecorded: 'The organiser has not recorded a fee for you yet.',
    tasksTitle: 'Tasks',
    taskDueOn: (date: string) => `Due ${date}`,
    objectivesTitle: 'Objectives and results',
    aboutTitle: 'About this registration',
    registeredOn: (date: string) => `Registered ${date}`,
    purpose: (purpose: string) => `Purpose of the report: ${purpose}`,
    notTracked: 'Not tracked yet',
    checking: 'Checking your place…',
    readFailed: 'Your place could not be read, so no step is shown. Reload the page to try again.',
    notFound: 'This registration is not on your account.',
    loadError: 'We could not load this registration. Try again.',
    backToList: 'Back to Taking Part',
    withdrawn: 'You withdrew from this programme.',
    read: 'Read',
    objectivesRow: 'Your objectives for this programme',
    openObjectives: 'Open Objectives',
    resultsRow: 'My feedback and results',
    openResults: 'Open Results',
    feeAmounts: 'Fee, recorded and outstanding by currency',
    changeLabel: 'Change Label',
    labelChanged: 'Label changed by the organiser',
    labelSelf: 'Registered, self-declared',
    reloadFailed: 'Reload My Place',
  },
  join: {
    title: 'Join a Delegation',
    lead: 'Use the code or link the organiser sent you.',
    seeTakingPart: 'See Taking Part',
    registered: 'You are registered. It now appears under Taking part.',
  },
} as const;

/** Companies (canvas, 3 Dec 2026): one card of rows, the evidence label on each, the labels explained once. */
export const v18CompanyWords = {
  title: 'Companies',
  lead: 'Companies from reports the Corridra team delivered. They appear once a report has been reviewed.',
  emptyTitle: 'No companies yet',
  emptyLine: 'Companies appear here once the Corridra team has delivered a report to you.',
  from: 'From',
  moreReports: (count: number) => `+${count} more`,
  labelsSummary: 'What the labels mean',
  loadError: 'We could not load your companies. Try again.',
  evidenceNone: 'Not stated',
} as const;

/** More and My businesses (canvas, 3 Dec 2026). */
export const v18MoreWords = {
  title: 'More',
  business: 'Your business',
  you: 'You',
  preferences: 'Preferences',
  privacyGroup: 'Privacy and data',
  deviceDisclosure: 'This device, close account, erasure',
  help: 'Help',
  myBusinesses: 'My businesses',
  plan: 'Plan and invoices',
  resetPassword: 'Reset your password',
  language: 'Language',
  emailChoices: 'Email choices',
  notifications: 'Notifications',
  whatsapp: 'Help on WhatsApp',
  privacy: 'Privacy notice',
  footerNote: 'How we label facts and the privacy and request notice stay in the footer.',
  signOut: 'Sign Out',
  comingSoon: 'Coming soon',
  unreadSuffix: ' unread',
} as const;

export const v18BusinessWords = {
  title: 'My businesses',
  crumb: 'More',
  lead: 'The businesses you act for. Pick one in the top bar to work as that business.',
  add: 'Add a Business',
  join: 'Join a Business',
  listLabel: 'Your businesses',
  noRequests: 'No requests yet',
  noActiveRequests: 'No active requests',
  activeRequests: (count: number) => `${count} active ${count === 1 ? 'request' : 'requests'}`,
  defaultPill: 'Default',
  teamHeading: 'Team',
  inviteTitle: 'Invite a colleague',
  inviteLine: 'Shown here only when it works.',
  comingSoon: 'Coming soon',
  emptyTitle: 'No businesses yet',
  loadError: 'We could not load your businesses. Try again.',
} as const;
