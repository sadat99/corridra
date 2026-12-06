import { founderActivation, type ActivationState } from '@corridra/auth/founder-activation';
import {
  customerOpenAdmission,
  customerProductionUnlocked,
  realUseEnabled,
} from '@corridra/auth/customer-production';
import { languagesWithForm, languagesWithPages } from './i18n/pages';
import { supportWhatsappHref } from './ux/support-whatsapp';

/**
 * Plain-language registry of every CORRIDRA_* setting the application reads.
 * Read-only: it describes state and never changes it. A test fails when the code reads a setting
 * that is not described here, so a new switch cannot ship without a label.
 */
export const switchGroups = [
  'Accounts and requests',
  'Programmes and delegations',
  'Money and pricing',
  'Delivery',
  'Network',
  'Safety and checks',
  'Team access',
] as const;
export type SwitchGroup = (typeof switchGroups)[number];

/**
 * module: a customer module whose real state comes from founderActivation (it also checks the
 *   switches it depends on).
 * flag: the setting is exactly "true" or not.
 * flagDefaultOn: the feature is on unless the setting is exactly "false".
 * mode: state comes from the shared helper that combines several settings.
 * setting: a value, not a switch. Only "Set" or "Not set" is ever shown, never the value.
 * planned: the switch is reserved for work that is not built yet, so it is not shown as on or off.
 */
export type SwitchKind = 'module' | 'flag' | 'flagDefaultOn' | 'mode' | 'setting' | 'planned';

export type SwitchEntry = {
  name: string;
  label: string;
  line: string;
  group: SwitchGroup;
  kind: SwitchKind;
};

export const installOnlyModules = [
  {
    name: 'customer-commercial-arrangement',
    label: 'Quote arrangement records',
    line: 'No separate application switch. Where installed, follows service-request access. Principal sales, billing and payments stay separate.',
    state: 'Installation not checked here',
    action: 'field_modules_action=commercial_arrangements (or both)',
  },
  {
    name: 'customer-problem-reports',
    label: 'Problem reports',
    line: 'No separate application switch. Installing the database module is the activation; it installs the workspace and account lifecycle modules first and leaves their controls as they are (closed on a database that never opened them). The Help menus show Report a Problem only where this module and the customer self-service word removal (migration 0003) are both installed, and keep it as Coming soon everywhere else.',
    state: 'Installation not checked here',
    action: 'field_modules_action=problem_reports',
  },
] as const;

export const switchRegistry: SwitchEntry[] = [
  // Accounts and requests
  {
    name: 'CORRIDRA_NEON_AUTH_ENABLED',
    label: 'Customer sign-up and sign-in',
    line: 'Turns on customer accounts.',
    group: 'Accounts and requests',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_NEON_AUTH_PRODUCTION_READY',
    label: 'Customer sign-in on the live site',
    line: 'Lets customer sign-in run on the live site.',
    group: 'Accounts and requests',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_CUSTOMER_ISSUER',
    label: 'Sign-in issuer address',
    line: 'The identity address the customer modules trust. Its value is never shown.',
    group: 'Accounts and requests',
    kind: 'setting',
  },
  {
    name: 'CORRIDRA_CUSTOMER_OPEN_ADMISSION',
    label: 'Open sign-up',
    line: 'Admits any account with a verified email, without an offline list.',
    group: 'Accounts and requests',
    kind: 'mode',
  },
  {
    name: 'CORRIDRA_CUSTOMER_WORKSPACES_ENABLED',
    label: 'Customer workspaces',
    line: 'Lets a signed-in customer open a private workspace.',
    group: 'Accounts and requests',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_REQUESTS_ENABLED',
    label: 'Private requests',
    line: 'Lets a customer send a request and follow it.',
    group: 'Accounts and requests',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_REQUEST_DETAILS_ENABLED',
    label: 'Request detail workspace',
    line: 'Lets a customer reopen the details they sent.',
    group: 'Accounts and requests',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_MISSION_DRAFTS_ENABLED',
    label: 'Saved guided requests',
    line: 'Saves answers while a customer fills in a request.',
    group: 'Accounts and requests',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_SAVED_MISSIONS_ENABLED',
    label: 'Saved commercial reports',
    line: 'Lets a customer keep approved reports in the account.',
    group: 'Accounts and requests',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_DECISIONS_ENABLED',
    label: 'Report decisions',
    line: 'Lets a customer record a decision on a report.',
    group: 'Accounts and requests',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_SPECIFICATION_CONFIRMATION_ENABLED',
    label: 'Specification confirmation',
    line: 'Lets a customer explicitly confirm the reviewed requirements. Needs its optional database module; this never authorises a purchase.',
    group: 'Accounts and requests',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_COMPANIES_ENABLED',
    label: 'Company continuity',
    line: 'Keeps approved companies across saved reports.',
    group: 'Accounts and requests',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_ORGANISATION_PROFILES_ENABLED',
    label: 'Organisation profiles',
    line: 'Lets a customer keep a company profile.',
    group: 'Accounts and requests',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_ORGANISATION_LINKS_ENABLED',
    label: 'Company links',
    line: 'Links a customer company to one shared company record.',
    group: 'Accounts and requests',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_MEMBER_ROLES_ENABLED',
    label: 'Team roles and leaving',
    line: 'Lets a customer owner set team roles and let members leave.',
    group: 'Accounts and requests',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_WORKSPACE_LIFECYCLE_ENABLED',
    label: 'Workspace changes',
    line: 'Lets a customer owner rename, archive, restore or hand over a workspace.',
    group: 'Accounts and requests',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_ACCOUNT_LIFECYCLE_ENABLED',
    label: 'Close my account',
    line: 'Lets a customer close their own account, undo it for 30 days, and file an erasure request.',
    group: 'Accounts and requests',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_CODE_SIGNIN',
    label: 'Sign in with a code',
    line: 'Adds a second way to sign in: a six-digit code sent by email. Password sign-in stays.',
    group: 'Accounts and requests',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_CUSTOMER_AUTH_MAIL_ENABLED',
    label: 'Branded sign-in and reset emails',
    line: 'Sends the code and reset emails from Corridra. Needs its sender settings and the Neon webhook.',
    group: 'Accounts and requests',
    kind: 'flag',
  },
  // Programmes and delegations
  {
    name: 'CORRIDRA_CUSTOMER_PROGRAMMES_ENABLED',
    label: 'Delegation programmes',
    line: 'Lets an organiser create and list delegation programmes.',
    group: 'Programmes and delegations',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_PARTICIPANTS_ENABLED',
    label: 'Participant invitations and registrations',
    line: 'Lets an organiser invite participants and take registrations.',
    group: 'Programmes and delegations',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_PROGRAMME_PAGES',
    label: 'Public programme pages and applications',
    line: 'Lets an organiser who is an owner or admin publish a public page for a programme at its own address, and lets signed-in people apply to it. Only the words the organiser writes for the page are public. Needs participant invitations on, its database module installed and the recorded privacy review. A page can be taken down, but what was read cannot be recalled.',
    group: 'Programmes and delegations',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_CUSTOMER_PROGRAMME_CONTEXT_ENABLED',
    label: 'Programme context',
    line: 'Shares consented participant objectives with the organiser.',
    group: 'Programmes and delegations',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_MISSION_SHARES_ENABLED',
    label: 'Mission sharing with participants',
    line: 'Lets an organiser share a mission with a participant.',
    group: 'Programmes and delegations',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_PROGRAMME_COORDINATION_ENABLED',
    label: 'Programme coordination and reporting',
    line: 'Lets an organiser plan programme days and see reports.',
    group: 'Programmes and delegations',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_PROGRAMME_TEMPLATES_ENABLED',
    label: 'Repeatable programme templates',
    line: 'Lets an organiser reuse a programme setup.',
    group: 'Programmes and delegations',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_PROGRAMME_TERMS_ENABLED',
    label: 'Programme terms, eligibility and places',
    line: 'Lets an organiser set terms, who can join and how many places.',
    group: 'Programmes and delegations',
    kind: 'module',
  },
  // Money and pricing
  {
    name: 'CORRIDRA_CUSTOMER_PROGRAMME_PROJECTIONS_ENABLED',
    label: 'Programme companies, agenda and readiness',
    line: 'Adds explicit participant company and meeting-count sharing, readiness and timed task conflicts. Requires the existing programme modules and reviewed schema.',
    group: 'Programmes and delegations',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_PROGRAMME_ECONOMICS_ENABLED',
    label: 'Organiser programme economics',
    line: 'Lets an organiser track fees, costs and margin. No payment is taken.',
    group: 'Money and pricing',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_PROGRAMME_PRICING_ENABLED',
    label: 'Pricing, series and exports',
    line: 'Lets an organiser set prices, run a series and export results.',
    group: 'Money and pricing',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_SERVICE_REQUESTS_ENABLED',
    label: 'Paid-service requests',
    line: 'Lets a customer ask for a paid service. No payment is taken.',
    group: 'Money and pricing',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_BILLING_ENABLED',
    label: 'Sample plans and subscriptions',
    line: 'Lets a sample workspace ask for a plan. Nothing is charged and no invoice is made.',
    group: 'Money and pricing',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_REAL_BILLING_ENABLED',
    label: 'Real plans and subscriptions',
    line: 'Lets a real workspace see plans and ask for one. Needs sample plans on, the real plans install, and the real plans control opened by the install job. Nothing is charged and no invoice is made.',
    group: 'Money and pricing',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_INVOICING_ENABLED',
    label: 'Sample invoices and payment records',
    line: 'Lets the team issue sample invoices and record payments for sample workspaces. Needs sample plans. Nothing is collected.',
    group: 'Money and pricing',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_CUSTOMER_REAL_INVOICING_ENABLED',
    label: 'Real invoices and payment records',
    line: 'Lets the team issue real invoices and credit notes for real workspaces, with a second person approving each one, and lets real owners and admins read them. Needs real plans on, the real invoices install, and the real invoices control opened by the install job. Nothing is collected.',
    group: 'Money and pricing',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_INVOICE_ISSUER',
    label: 'Invoice issuer screen',
    line: 'Shows the Owner-only Invoice issuer screen, where the workspace owner types the company details printed on real invoices and confirms with an authenticator code. Needs the real invoices install. Saving there switches nothing on: real invoices keep their own switch and control.',
    group: 'Money and pricing',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_CUSTOMER_SIMULATED_PAYMENTS_ENABLED',
    label: 'Simulated payment flow (madeup)',
    line: 'Lets real owners and admins try a made-up payment provider on their real invoices, and lets the team record made-up refunds. It never moves money and never changes an invoice. Needs real invoices on, the simulated payments install, and its control opened by the install job.',
    group: 'Money and pricing',
    kind: 'module',
  },
  // Delivery
  {
    name: 'CORRIDRA_FOUNDATIONS_ENABLED',
    label: 'Team workspace',
    line: 'Turns on the protected workspace for the Corridra team.',
    group: 'Delivery',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_LIVE_ROLLOUT_ENABLED',
    label: 'Team workspace on the live site',
    line: 'Lets the team workspace run on the live site.',
    group: 'Delivery',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_DELIVERY_ENABLED',
    label: 'Delivery and reports',
    line: 'Lets the team build and send scoped reports and delivery links.',
    group: 'Delivery',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_REAL_REPORT_PUBLIC_LINK_ENABLED',
    label: 'Public report links for real workspaces',
    line: 'Lets anyone holding an unexpired, unrevoked link open a real workspace report without signing in. Off by default. Needs real use. Sample reports are not affected.',
    group: 'Delivery',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_REAL_REPORT_SIGNED_IN_ENABLED',
    label: 'Signed-in report access for real workspaces',
    line: 'Lets a verified real customer save, open and answer a shared report, see its decisions and company history, and accept an assigned report. On unless set to false. Sample reports are not affected.',
    group: 'Delivery',
    kind: 'flagDefaultOn',
  },
  {
    name: 'CORRIDRA_CUSTOMER_DELIVERY_ENABLED',
    label: 'Assigned missions',
    line: 'Lets a customer see missions the team assigned to them.',
    group: 'Delivery',
    kind: 'module',
  },
  {
    name: 'CORRIDRA_MISSION_EMAIL_ENABLED',
    label: 'Mission emails',
    line: 'Sends "We have your request" to the verified account holder. Needs the mission mail database module installed and opened, and the sender settings. "One thing needs you" waits for the Mission Road work.',
    group: 'Delivery',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_LANGUAGES_REVIEWED',
    label: 'Languages offered',
    line: "Codes of the languages shown in the language chooser, for example bn,zh,es. English is always there. Listing a language is the owner's decision to show it and does not record a native review. Needs a new deploy.",
    group: 'Accounts and requests',
    kind: 'setting',
  },
  {
    name: 'CORRIDRA_LANGUAGES_PAGES',
    label: 'Page words in the chosen language',
    line: 'Shows the home page in the language a person chose. Write true for every language, or a list such as es,de for only those. Unset, the home page reads in English whatever language is chosen. The request form has its own switch, Request form in the chosen language. Set it only after the owner has recorded a review of the page words of each language. Needs a new deploy.',
    group: 'Accounts and requests',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_LANGUAGES_FORM',
    label: 'Request form in the chosen language',
    line: 'Shows the request form at /plan in the language a person chose. Write true for every language, or a list such as es,de for only those. Unset, the form reads in English whatever language is chosen. It is separate from the home page switch: setting one never sets the other. Privacy, consent and notice sentences stay in English, and the signed-in private request form stays English. A language also needs to be in Languages offered, and that rule holds only while Show every language (CORRIDRA_LANGUAGES_PREVIEW) stays unset on the public deployment. The privacy notice says the hosting service can see which language’s words file a browser loads while this is set. Set it only after the owner has recorded a review of the form words of each language. Needs a new deploy.',
    group: 'Accounts and requests',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_LANGUAGES_PREVIEW',
    label: 'Show every language',
    line: 'Shows all six other languages in the language chooser, with no mark, including any not listed in Languages offered. No native review is recorded for them. Keep it off for the public deployment. Needs a new deploy.',
    group: 'Accounts and requests',
    kind: 'flag',
  },
  {
    name: 'MISSION_EMAIL_FOUNDER_LINE',
    label: 'Founder sentence in the first email',
    line: 'One sentence in your words, shown in the first email. Empty shows nothing. Its text is never shown here.',
    group: 'Delivery',
    kind: 'setting',
  },

  // Network
  {
    name: 'CORRIDRA_NETWORK_ENABLED',
    label: 'Corridra Network',
    line: 'Lets invited helpers see and do assigned tasks.',
    group: 'Network',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_HELPER_INTEREST',
    label: 'Helper interest form',
    line: 'Adds a short form to the Team and Network Access page where a person who has not been invited can say they would like to become a field helper (name, email, country and a few words). It says clearly that this is not an invitation, a job or a reward, sends no email and creates no account. Owners and admins can read and delete the entries; entries are removed automatically after 180 days. Needs Corridra Network on and the helper interest database module installed, and stays hidden without them. Turn it off by removing the setting in Vercel and redeploying. Do not turn it on until the privacy notice wording has been approved.',
    group: 'Network',
    kind: 'flag',
  },
  // Safety and checks
  {
    name: 'CORRIDRA_PWA_SERVICE_WORKER',
    label: 'Installed app offline page',
    line: 'Lets an installed Corridra show its own "cannot connect" page instead of the browser error. On unless set to false. It keeps no copy of any page, account or figure; setting it to false retires the worker in browsers that already have it.',
    group: 'Safety and checks',
    kind: 'flagDefaultOn',
  },
  {
    name: 'CORRIDRA_REAL_USE_ENABLED',
    label: 'Real customer use',
    line: 'On only when real data mode, this switch and the owner approval value all agree.',
    group: 'Safety and checks',
    kind: 'mode',
  },
  {
    name: 'CORRIDRA_CUSTOMER_PRODUCTION_UNLOCK',
    label: 'Live site unlock',
    line: 'The owner approval that lets customer modules run on the live site.',
    group: 'Safety and checks',
    kind: 'mode',
  },
  {
    name: 'CORRIDRA_AI_ENABLED',
    label: 'AI assistance',
    line: "Allows AI assistance for the team. A real workspace also needs the real AI install, then the real AI control opened in its own separate owner run, a provider key, its processing locations and the workspace's own AI setting. AI never decides access, money or facts.",
    group: 'Safety and checks',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_AI_FIXTURE_URL',
    label: 'AI sample service address',
    line: 'Address of the sample AI service used for tests. Its value is never shown.',
    group: 'Safety and checks',
    kind: 'setting',
  },
  {
    name: 'CORRIDRA_NEXT_DIST_DIR',
    label: 'Test build folder',
    line: 'Folder for a second test build of the site, set only by the home v4.2 server test. Never set it in Vercel: unset, the site builds as always.',
    group: 'Safety and checks',
    kind: 'setting',
  },
  {
    name: 'CORRIDRA_OPENAI_PROCESSING_LOCATIONS',
    label: 'AI processing locations',
    line: 'Where an AI provider may process data. Its value is never shown.',
    group: 'Safety and checks',
    kind: 'setting',
  },
  // Team access
  {
    name: 'CORRIDRA_OPERATOR_RECOVERY_ENABLED',
    label: 'Team password recovery email',
    line: 'Lets team members reset a password by email.',
    group: 'Team access',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_VIEW_AS_ENABLED',
    label: 'Preview as a customer',
    line: 'Lets owners and admins open a read-only preview of a customer screen with sample data. Every open is logged. It never signs in as a real person.',
    group: 'Team access',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_OWNER_PAGE_ENABLED',
    label: 'This Owner page',
    line: 'Shows this page to workspace owners and admins.',
    group: 'Team access',
    kind: 'flag',
  },
  // Planned UX work (reserved names; each lane flips its own entries to `flag` when it ships).
  {
    name: 'CORRIDRA_UX_NAV',
    label: 'New customer navigation',
    line: 'Swaps the customer navigation for Your Move, Missions, Companies, Library and More. Every page stays reachable.',
    group: 'Accounts and requests',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_MOVE',
    label: 'Your Move front door',
    line: 'A first screen that lists what is waiting for the person and who holds it.',
    group: 'Accounts and requests',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_ROAD',
    label: 'The Road on a request',
    line: 'Shows where a request stands in six steps, from the status the person may already read.',
    group: 'Accounts and requests',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_LENSES',
    label: 'Compare and Evidence views',
    line: 'Shows supplier offers as cards and the trust label on each fact.',
    group: 'Accounts and requests',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_FIRSTQ',
    label: 'Picture-first first question',
    line: 'Starts a request with one picture question. Every request type stays available.',
    group: 'Accounts and requests',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_TRIP',
    label: 'Trip view',
    line: "Adds a Trip view to a request's Room: the meetings and visits the Corridra team has reviewed, with their time and place. Needs the Road on a request and the Compare and Evidence views on. Never books anything.",
    group: 'Accounts and requests',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_MOVE_RECORDS',
    label: 'Staff-set Moves',
    line: 'Lets the Corridra team set what a person must do next. Needs its database module installed.',
    group: 'Accounts and requests',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_REPLY_PAGE',
    label: 'Supplier Reply Page',
    line: "One question at a time for a supplier who opens a private link, the full quote form with a receipt, and the team's review of supplier replies (needs its database module). A real recipient opens the same page from an emailed introduction once real outreach is on.",
    group: 'Delivery',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_REAL_OUTREACH',
    label: 'Real outreach by email',
    line: 'Lets the Corridra team email a reviewed introduction to a real company contact from a real workspace. Needs its database module, a sender address, a reply address, the mail key and the notice signing secret; with any of them missing nothing is sent. Each send still needs a staff member to create and dispatch it, with recorded consent. Sample introductions stay sample.',
    group: 'Delivery',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_REAL_OUTREACH_MODE',
    label: 'Real outreach mode',
    line: 'Test mode unless this is exactly "live". In test mode a message leaves only for an address on the test list; every other message is recorded as a test and sent nowhere. Set to live only on the owner\'s word.',
    group: 'Delivery',
    kind: 'mode',
  },
  {
    name: 'CORRIDRA_REAL_OUTREACH_TEST_RECIPIENTS',
    label: 'Real outreach test list',
    line: 'The addresses that may receive a test message while real outreach is in test mode. The value is never shown.',
    group: 'Delivery',
    kind: 'setting',
  },
  {
    name: 'CORRIDRA_REAL_OUTREACH_DAILY_WORKSPACE_LIMIT',
    label: 'Real outreach daily limit per workspace',
    line: 'The most real introductions one workspace may send in a day. Not set means 20. The database never allows more than 200.',
    group: 'Delivery',
    kind: 'setting',
  },
  {
    name: 'CORRIDRA_REAL_OUTREACH_DAILY_GLOBAL_LIMIT',
    label: 'Real outreach daily limit for all workspaces',
    line: 'The most real introductions all workspaces together may send in a day. Not set means 100. The database never allows more than 1000.',
    group: 'Delivery',
    kind: 'setting',
  },
  {
    name: 'REAL_OUTREACH_MAIL_FROM',
    label: 'Real outreach sender address',
    line: 'The verified address real introductions are sent from. The value is never shown.',
    group: 'Delivery',
    kind: 'setting',
  },
  {
    name: 'REAL_OUTREACH_MAIL_REPLY_TO',
    label: 'Real outreach reply address',
    line: 'The address a recipient reaches by replying to an introduction. The value is never shown.',
    group: 'Delivery',
    kind: 'setting',
  },
  {
    name: 'CORRIDRA_PULSE_ENABLED',
    label: 'Pulse emails',
    line: 'Email choices page and the Your Move, Update, Countdown and Complete emails to the verified account holder. Needs its database module, the privacy review and a chosen address source; sends nothing until all three exist.',
    group: 'Delivery',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_STATUS_LINK',
    label: 'Emailed status link',
    line: "The first email about a request opens that request's Room after sign-in, or the saved request page while the Room is off. Only the signed-in owner can read it. Needs mission email to be on; it adds no new email.",
    group: 'Delivery',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_SHARE_CARD',
    label: 'Decision card',
    line: 'Lets customers who are owners or admins of a workspace create read-only links to one reviewed decision. A sample workspace needs saved reports and decisions on, its database module installed and the recorded privacy review. A real workspace also needs the real decision cards install, real use open, Signed-in report access for real workspaces on and Public report links for real workspaces on; while the public links switch is off no card is offered, previewed or created there and no link opens, and listing and withdrawing still work. A link can be withdrawn, but what was seen cannot be recalled.',
    group: 'Delivery',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_OPERATOR_URLS',
    label: 'Team workspace addresses',
    line: 'Gives each team workspace section its own address. The old links keep working.',
    group: 'Team access',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_FRONT_DOORS',
    label: 'Founder and helper front doors',
    line: 'Adds a short list of cards that link to existing pages: five areas on the founder page, and the three ways in on the helper page.',
    group: 'Team access',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_ACCESS_DOORS',
    label: 'Three ways in pages',
    line: 'The three pages under /access (customer, team and network, private link) are open to everyone either way. On, search engines may list them and the footer of public pages shows three links to them for visitors who are signed out, in place of the Sign In button and the "Already working with us?" line, with the footer groups closed on phones. Off, search engines are asked to stay out and the footer is as before. Turn it off by removing the setting in Vercel and redeploying.',
    group: 'Team access',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_POCKET',
    label: 'Pocket button on phones',
    line: 'On phones and the installed app, signed-in customer pages get one button in the corner that says the next thing to do, a short list of the main places on a press and slide up or a tap on More, and a shorter header. The New Request and Help buttons move into that list. Wider screens, staff pages and public pages are unchanged. It reads nothing new and removes nothing.',
    group: 'Accounts and requests',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_JOURNEY_MODES',
    label: 'Journey switcher in the sidebar',
    line: 'Signed-in customer pages get one control named Journey at the top of the sidebar, with Everything, Sourcing, Organising and Selling. While a journey is chosen, Home, Requests, Meetings and delivered reports show that journey only, each with one line that leads back to Everything. Companies stays whole and says it is shared across all your journeys; saved, shared and members’ report lists stay whole and say they are not sorted by journey, and so does a report whose request no journey claims. A request opened from another journey offers to switch. It also shows a request’s short reference beside its title. It works only when the new signed-in frame (CORRIDRA_UX_SHELLS_V2) and Your Move (CORRIDRA_UX_MOVE) are on as well. It stores one display choice in the browser, reads nothing new and opens no access.',
    group: 'Accounts and requests',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_PROGRAMME',
    label: 'Programme Room',
    line: 'Groups every programme panel into one room per programme. Nothing is removed.',
    group: 'Programmes and delegations',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_DELEGATION_FIRST_RUN',
    label: 'Delegation guided first run',
    line: 'Lets an organiser set up a delegation in three short steps with a live preview of the public page, ending on Publish, and puts the next decision first in the programme overview. It sends the same create, template and publish commands as before and adds no new data. Needs public programme pages on. With it off the programme screens are as they were.',
    group: 'Programmes and delegations',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_DELEGATION_BOARD',
    label: 'Delegation people board and money view',
    line: 'Puts applications, invitations and registrations on one board in the programme room, the next decision first, and shows the amounts you recorded in their own currencies with the forms one tap deeper. It reads the same records and sends the same commands as before and adds no new data. Needs the programme room on. With it off the programme screens are as they were.',
    group: 'Programmes and delegations',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_DELEGATION_BUYING_TRIP',
    label: 'Delegation buying trip starter',
    line: 'Offers a generic Buying trip starter plan (six tasks, no costs, no people) in the delegation first run and in the programme templates list, and pre-fills three planned page lines in the first run. Saving it makes one private template in the workspace. Needs programme templates on. With it off both screens are as they were.',
    group: 'Programmes and delegations',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_PROGRAMME_SHARE_KIT',
    label: 'Programme page share kit',
    line: 'Adds a preview image, a QR code, a printable flyer and a calendar file to a public programme page, and a quiet line saying the page was made with Corridra Programmes. They use only the words the organiser published and the start and end days the organiser chose to state. Corridra sends nothing, records no visits and makes the QR code on its own server. Needs public programme pages on and the programme pages database module installed. With it off the page is as it was.',
    group: 'Programmes and delegations',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_FAIRS',
    label: 'Fair pages and Countdown',
    line: 'Fair pages with dates the Corridra team has checked, and the days to each date. The list stays empty until a checked entry is added.',
    group: 'Delivery',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_BOOKS',
    label: 'Trip and Supplier books',
    line: "Turns on the download route and the download panel for the Trip Book and the Supplier Book (two PDF files) of a signed-in customer's saved mission, once its database module is installed. The panel is on the saved mission page. They show no prices, offers or contact details. A downloaded file cannot be recalled.",
    group: 'Delivery',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_MEMBER_NOTICE',
    label: 'Workspace reading notice',
    line: 'Shows the ADR-087 member notice to each member of a workspace whose notice was delivered: on the saved reports and decision cards in their account, and as one inbox item with the same words and time. It tells them that owners and admins of the workspace will be able to read their saved reports and decision cards from the time it names, and each member can dismiss it. It opens no access by itself: that is a separate later change. Off by default. Shows nothing until the member notice database module is installed and the notice delivered. Turn it on before the owner delivers the notice: delivery refuses while it is off. Turning it off hides the account notice and the inbox item at once; nothing is deleted. Turn it off by removing the setting in Vercel and redeploying.',
    group: 'Accounts and requests',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_MEMBER_ACCESS',
    label: "Owners and admins read members' reports",
    line: 'Lets the owners and admins of a workspace read, without changing, the saved reports and decision cards of its current members and download the Trip Book and Supplier Book of those reports (ADR-087 U5). Each read and download is recorded with the reader. A workspace opens only 24 hours after its member notice was delivered; with no notice delivered it never opens. Members keep the only right to remove a report or withdraw a card, and a member who leaves or is removed is read by nobody. Off by default. Shows nothing until the member access database module is installed. Separate from the workspace reading notice switch, which must be on, and the notice delivered, before this is turned on. Turning it off hides the view and closes every route at once; nothing is deleted. Turn it off by removing the setting in Vercel and redeploying.',
    group: 'Accounts and requests',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_SHELLS_V2',
    label: 'One app frame per role',
    line: 'Customers, the team and helpers each get their own frame without the public header; the team gets a left sidebar.',
    group: 'Team access',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_MISSIONS_V2',
    label: 'Mission queue and mission pages',
    line: 'The team mission list becomes a compact queue, and each mission opens on its own page with tabs.',
    group: 'Team access',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_OPERATOR_DESK',
    label: 'Operator desk',
    line: 'The team sidebar groups the same places under Today, Missions, Companies, Money and Settings and checks, with Problem Reports and Erasure Requests pinned for owners and admins, and Today becomes one table of what needs a person now. No place, address or permission changes. Off by default. Needs the app frame per role switch to be on. Turn it off by removing the setting in Vercel and redeploying.',
    group: 'Team access',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_BEFORE_SEND',
    label: 'Before Send block',
    line: 'Directly above each Send on an evidence response and on the last step of a recipient reply, one block says in three short rows who can see what is sent, what is sent and until when, with the same facts the pages already state, and a missing declaration tick shows one clear message beside the box. Nothing is sent, shown or kept differently. Off by default. Turn it off by removing the setting in Vercel and redeploying.',
    group: 'Delivery',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_BUYER_STEPS',
    label: 'Buyer reply in steps',
    line: 'On the reply page a recipient opens from a private link, each step names where they are and what comes next, the three answers become large full-word rows, the facts about the introduction sit under one question, and the last step gathers the shared details, the declaration, the Before Send block and Send in one place. It only changes how the page is laid out inside the reply page, so it needs the reply page to be on. Nothing is sent, shown or kept differently. Off by default. Turn it off by removing the setting in Vercel and redeploying.',
    group: 'Delivery',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_TEAM_DESK_V41',
    label: 'Team desk v4.1',
    line: 'The team desk uses menu v3 (Work, People and companies, Results, Admin), one page pattern and the plainer desk screens. Every address, permission and payload stays the same. Off by default. Turn it off by removing the setting in Vercel and redeploying.',
    group: 'Team access',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_HOME_V42',
    label: 'Home page v4.2',
    line: 'The public home page shows the v4.2 layout (route map in the hero, the two route cards as sentences, How it works, Trust and Who it is for side by side, Plain limits) and the footer drops its repeated headline, second Start a Request, trust labels and routes line. Every address, form and payload stays the same. Off by default. Turn it off by removing the setting in Vercel and redeploying.',
    group: 'Accounts and requests',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_HOME_V43',
    label: 'Home page v4.3',
    line: 'The public home page shows the v4.3 layout (a light hero with a photo, the route choice, three solutions, a worked example that follows the chosen route, Markets, Trust, Who it is for and a request form) with a Solutions menu in the header and the new footer. It wins over Home page v4.2 while it is on. Every address, form and payload stays the same. Off by default. Turn it off by removing the setting in Vercel and redeploying.',
    group: 'Accounts and requests',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_UX_HOME_V44',
    label: 'Home page v4.4',
    line: 'Every page, signed-in pages included, shows the new footer. While the home page v4.3 is also on, the public home page also shows the redesigned home: the route chooser with maps, How it works, the request sheet and the questions. Every address, form and payload stays the same. On unless set to false. Setting it to false and redeploying gives back the v4.3 home and every earlier footer unchanged.',
    group: 'Accounts and requests',
    kind: 'flagDefaultOn',
  },
  {
    name: 'CORRIDRA_UX_ACCOUNT_V18',
    label: 'Customer account v18',
    line: 'The signed-in customer account shows Home, My Work, Companies, Delegations and More, with Meetings and Results as tabs inside My Work, the Acting for business switcher, My Businesses and the Delegations page. Every address, form and payload stays the same, and parts that need server work show Coming soon. On unless set to false. Setting it to false and redeploying restores the earlier navigation, sidebar and pages.',
    group: 'Accounts and requests',
    kind: 'flagDefaultOn',
  },
  {
    name: 'CORRIDRA_UX_ACCESS_WINDOW_V11',
    label: 'Sign-in and create-account window',
    line: 'Customer sign-in, create account, email check and password reset open in one two-pane window. The forms, their checks and their messages stay the same. On unless set to false. Setting it to false and redeploying restores the earlier account pages.',
    group: 'Accounts and requests',
    kind: 'flagDefaultOn',
  },
  {
    name: 'CORRIDRA_UX_WORK_SIGNIN_V12',
    label: 'Work sign-in window',
    line: 'Team sign-in, helper sign-in and the Team and Network Access page are one window with a choice between Team and Helper. The same work password, authenticator and checks are used, and a customer account still does not grant work access. On unless set to false. Setting it to false and redeploying restores the earlier pages.',
    group: 'Team access',
    kind: 'flagDefaultOn',
  },
  {
    name: 'CORRIDRA_UX_PLAN_V10',
    label: 'Request page window',
    line: 'The request page is a two-pane window: the request takes shape on the left and one question at a time is asked on the right, with a saved screen at the end. The fields, checks and what is sent stay the same. On unless set to false. Setting it to false and redeploying restores the earlier request page.',
    group: 'Accounts and requests',
    kind: 'flagDefaultOn',
  },
  {
    name: 'CORRIDRA_UX_START_V13',
    label: 'Start a request choice page',
    line: 'The /start page lets a person choose to create an account, sign in or send a request without an account before the request form. On unless set to false. Setting it to false and redeploying removes the page, as before, and its links go straight to the request page.',
    group: 'Accounts and requests',
    kind: 'flagDefaultOn',
  },
  {
    name: 'CORRIDRA_UX_TYPE_SCALE_V1',
    label: 'Calmer text sizes',
    line: 'Every page, public and signed in, uses a calmer text scale: smaller home and page headlines, section titles, lead text and the Compare heading, and 16 px question text in the guided request. Fonts, weights, spacing and the text size setting in the reading comfort menu stay as they are. On unless set to false. Setting it to false and redeploying gives back the earlier sizes.',
    group: 'Accounts and requests',
    kind: 'flagDefaultOn',
  },
  {
    name: 'CORRIDRA_UX_TAKING_PART_V2',
    label: 'Taking part list and programme page',
    line: 'Delegations, Taking part groups the programmes you are registered for as Needs you, Waiting and Up to date, shows the one next step on each card, and opens one page per programme with your place, fee and payment, tasks, objectives and results. Join a Delegation opens the code, link and apply cards on their own page. Every action, address and payload stays the same. On unless set to false. Setting it to false and redeploying gives back the earlier list and the Continue list.',
    group: 'Accounts and requests',
    kind: 'flagDefaultOn',
  },
  {
    name: 'CORRIDRA_UX_ORGANISING_V2',
    label: 'Organising list',
    line: 'Delegations, Organising groups the programmes you run as Needs you, On track and Finished, shows the top two of each group with See All, six stage dots, the stage the records show and one next-step button on each card, and filters by workspace and archived programmes. A card says nothing until its own records have been read. Every action, address and payload stays the same, and New Programme still opens the workspace chooser. On unless set to false. Setting it to false and redeploying gives back the earlier Organising card list.',
    group: 'Accounts and requests',
    kind: 'flagDefaultOn',
  },
  {
    name: 'CORRIDRA_UX_LIBRARY',
    label: 'Library',
    line: 'Templates, fee schedules, series and exports move out of the workspace page into one Library page, opened from the Library button on Delegations, Organising. It has four views (Templates, Fee Schedules, Series, Exports) and a workspace choice when you have several. Every action, record and amount stays the same, and the old Templates and Pricing, Series and Exports addresses and links land on the matching Library view. On unless set to false. Setting it to false and redeploying gives back the earlier tabs and addresses.',
    group: 'Accounts and requests',
    kind: 'flagDefaultOn',
  },
  {
    name: 'CORRIDRA_UX_ROOM_V2',
    label: 'Organising room',
    line: 'The programme room keeps its five views (Overview, Participants and eligibility, Programme and meetings, Terms and fees, Results) and puts each thing in one place: the public page and its share links in Overview, who can take part and how many in Participants and eligibility, reminders under Tasks, the programme report in Results, payments awaiting your check at the top of Terms and fees, and a Charge Participants entry for this programme. Views are one underlined row, Rename, Archive, Restore and Save as Template sit in a More menu, and the Reload buttons go; a Try Again appears only when a read fails. Every action, address and payload stays the same. On unless set to false. Setting it to false and redeploying gives back the earlier room.',
    group: 'Accounts and requests',
    kind: 'flagDefaultOn',
  },
  {
    name: 'CORRIDRA_UX_HOW_TRUST_V43',
    label: 'One job per page: home, How It Works and Trust',
    line: 'While the home page v4.3 is also on, the home keeps a short summary of the process and of trust, each linking to its page, How It Works carries the full process (six steps, four stages by route, fourteen stages, eight roles, process questions) and Trust carries the full proof (five evidence labels, the history ledger, outcome stages, route statuses, Plain Limits, trust questions). Both pages are shown in full, with one Start a Request at the end. Every address and action stays the same. Off by default, and it does nothing unless the home page v4.3 is on. Turn it off by removing the setting in Vercel and redeploying.',
    group: 'Accounts and requests',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_NOTIFICATIONS_V2',
    label: 'Inbox and hand-off emails',
    line: 'Every hand-off writes an inbox item and sends an email when the person has chosen email. Needs the commercial readiness database module.',
    group: 'Accounts and requests',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_SUPPORT_WHATSAPP_NUMBER',
    label: 'Support WhatsApp number',
    line: 'The number behind Chat on WhatsApp in the Help menus. Digits with an optional leading +, 8 to 15 digits, no spaces. Its value is never shown. Until a number is set the menus say Coming soon. Set it only after you approve the privacy wording: the link and the privacy lines about WhatsApp go live at the next deploy.',
    group: 'Accounts and requests',
    kind: 'setting',
  },
  {
    name: 'CORRIDRA_TEAM_INVITES',
    label: 'Team invitations in the app',
    line: 'Owners and admins invite team members by email with a role and a 7-day expiry, and can resend or cancel.',
    group: 'Team access',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_SUPPLY_SOURCES',
    label: 'Supply sources and counterparty profiles',
    line: 'Gates the staff supply source and counterparty profile screens. Unset means off: those screens answer not found and nothing is shown, and records stay. The database module and its own module control are separate, and neither starts outreach or opens a connector.',
    group: 'Team access',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_ROUTE_PACK_FORM',
    label: 'Guided route pack form',
    line: 'Route packs are added with a guided form instead of raw JSON, which stays under Advanced (developers).',
    group: 'Team access',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_AI_CONNECT_FORM',
    label: 'Guided AI connection',
    line: 'Owners and admins connect an AI provider with a guided form instead of raw JSON. It does not switch AI on.',
    group: 'Team access',
    kind: 'flag',
  },
  {
    name: 'CORRIDRA_SOURCING_WORKFLOW',
    label: 'Sourcing workflow',
    line: 'Shows the sourcing steps built on a route profile (category questions, comparison terms, sample steps) once its database module is installed and opened. Nothing is shown while it is off. Steps, in order: run the real-use install first, then the install workflow with field_modules_action sourcing_workflow_install, then sourcing_workflow_enable to open it (sourcing_workflow_pause closes it and keeps every record). Opening the module is not launch approval.',
    group: 'Delivery',
    kind: 'flag',
  },
];

/** Names that hold a secret. They are never listed and their values are never read. */
export function isSecretName(name: string) {
  return /(KEY|SECRET|TOKEN|PASSWORD)$/.test(name);
}

export type SwitchTone = 'neutral' | 'positive' | 'caution' | 'critical' | 'info' | 'unknown';
export type SwitchState = { text: string; tone: SwitchTone };
export type SwitchRow = SwitchEntry & { state: SwitchState };
export type SwitchGroupView = { group: string; rows: SwitchRow[] };

const moduleStates: Record<ActivationState, SwitchState> = {
  ON: { text: 'On', tone: 'positive' },
  OFF: { text: 'Off', tone: 'neutral' },
  WAITING_PREREQUISITE: { text: 'Waiting for another switch', tone: 'caution' },
  LOCKED_PRODUCTION: { text: 'Locked until the live site is unlocked', tone: 'caution' },
  LOCKED_NOT_SYNTHETIC: { text: 'Locked by data mode', tone: 'caution' },
};
const on: SwitchState = { text: 'On', tone: 'positive' };
const off: SwitchState = { text: 'Off', tone: 'neutral' };
/** Settings that release languages one page at a time. Each is read by its own parser, the same way. */
const languageReleases: Partial<Record<string, (env: NodeJS.ProcessEnv) => readonly string[]>> = {
  CORRIDRA_LANGUAGES_PAGES: languagesWithPages,
  CORRIDRA_LANGUAGES_FORM: languagesWithForm,
};

function resolve(
  entry: SwitchEntry,
  env: NodeJS.ProcessEnv,
  modules: Map<string, ActivationState>,
) {
  if (entry.kind === 'planned') return { text: 'Planned, not built yet', tone: 'unknown' as const };
  if (entry.kind === 'setting' && entry.name === 'CORRIDRA_SUPPORT_WHATSAPP_NUMBER') {
    // A value that is not a usable number leaves the menus on Coming soon, so the row says so instead of "Set".
    if (!env[entry.name]?.trim()) return { text: 'Not set', tone: 'neutral' as const };
    return supportWhatsappHref(env)
      ? { text: 'Set', tone: 'info' as const }
      : { text: 'Set, but not a usable number', tone: 'caution' as const };
  }
  if (entry.kind === 'setting')
    return env[entry.name]
      ? { text: 'Set', tone: 'info' as const }
      : { text: 'Not set', tone: 'neutral' as const };
  if (entry.kind === 'module') return moduleStates[modules.get(entry.name) ?? 'OFF'];
  if (entry.kind === 'mode') {
    if (entry.name === 'CORRIDRA_CUSTOMER_OPEN_ADMISSION')
      return customerOpenAdmission(env) ? on : off;
    if (entry.name === 'CORRIDRA_CUSTOMER_PRODUCTION_UNLOCK')
      return customerProductionUnlocked(env) ? on : off;
    if (entry.name === 'CORRIDRA_REAL_USE_ENABLED') return realUseEnabled(env) ? on : off;
    if (entry.name === 'CORRIDRA_REAL_OUTREACH_MODE')
      return env[entry.name] === 'live'
        ? { text: 'Live', tone: 'caution' as const }
        : { text: 'Test mode', tone: 'info' as const };
    return off;
  }
  if (entry.kind === 'flagDefaultOn') return env[entry.name] === 'false' ? off : on;
  const languages = languageReleases[entry.name];
  if (languages) {
    // `true` or a list of language codes: the row names the languages the setting releases. It does not read
    // Languages offered, so a released language reaches visitors only if the language chip also offers
    // it; the form row's line tells the owner so.
    const released = languages(env);
    if (released.length === 0) return off;
    return env[entry.name]?.trim().toLowerCase() === 'true'
      ? on
      : { text: `On for ${released.join(', ')}`, tone: 'positive' as const };
  }
  return env[entry.name] === 'true' ? on : off;
}

/**
 * Switch rows grouped for display. Settings that are present but not described above are shown in
 * their own group, so nothing is hidden. Secret names are skipped before their value is read.
 */
export function describeSwitches(env: NodeJS.ProcessEnv = process.env): SwitchGroupView[] {
  const modules = new Map(founderActivation(env).modules.map((m) => [m.flag, m.state]));
  const groups: SwitchGroupView[] = switchGroups.map((group) => ({
    group,
    rows: switchRegistry
      .filter((entry) => entry.group === group)
      .map((entry) => ({ ...entry, state: resolve(entry, env, modules) })),
  }));
  const known = new Set(switchRegistry.map((entry) => entry.name));
  const extra = Object.keys(env)
    .filter((name) => name.startsWith('CORRIDRA_') && !known.has(name) && !isSecretName(name))
    .sort()
    .map((name): SwitchRow => ({
      name,
      label: name,
      line: 'Found in the settings but not described yet. Only its state is shown.',
      group: 'Team access',
      kind: 'flag',
      state:
        env[name] === 'true'
          ? on
          : env[name]
            ? { text: 'Set', tone: 'info' }
            : { text: 'Not set', tone: 'neutral' },
    }));
  if (extra.length) groups.push({ group: 'Not described yet', rows: extra });
  return groups;
}
