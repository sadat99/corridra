# ADR-095: Staff Delegations read projection, helper contact through Corridra, and manual records for meeting answers, invitation and delegation status

Status: Proposed, 29 November 2026 (corridra-architect draft, Option D Lane 3, stamp auth-35961e6a8215). Section 1 (the Delegations read projection) is built in Option D Lane 3 PR 2; its database module `packages/db/operator-delegations-migrations` is built and tested on a local database and is **not installed** anywhere: production install waits for the owner's word (Guardian G76 decision 12). Sections 2 to 4 are **Proposed for Lane 3 PR 4**: not built and not decided by this record yet; PR 4 amends them (Guardian G76 rulings on Q3, Q4 and Q5 of 29 November 2026 apply there). Number: `docs/adr/` on main ended at 0093 and Lane 2 takes 0094 (Guardian G76 decision 9).

Authority: owner, 28 November 2026 (Option D selected) and 29 November 2026 ("Option D: approve 5, 8, 9, 10, 12, 14, 17, 26, 30"), each row within its stated limits; Guardian G76 decisions of 29 November 2026 (lanes-guardian-decisions.md), in particular 5 (row 26 channel), 6 (row 30 inventory first), 9 (this number), 11 (records and navigation words are the Guardian's and the shell's) and 12 (migrations: test install through the reviewed installer, production install only on the owner's word).

Amends forward: ADR-084 decision 5 and its "S6 detail" (location and shape of the staff desk read, below). Everything else in ADR-084, ADR-080, ADR-085, ADR-090, ADR-018, ADR-028, ADR-057, ADR-059, ADR-078, ADR-082 and ADR-083 stays in force. Those records are not edited.

## Context

- Option D adds a staff destination, Delegations (IMPLEMENTATION.md S06 and S07). There is no staff programme overview or programme detail in source (INVENTORY.md discrepancies 2 and 3; rows S06-01, S07-01). The only staff touchpoint is the read-only programme application queue (ADR-080 amendment, `customer.staff_programme_applications`).
- There are two kinds of canonical programme, and both are rows of `app.delivery_programme` (`packages/db/migrations/0016_scoped_delivery.sql:1`; the customer lifecycle view `customer_private.programme_current` in `customer-programme-lifecycle-migrations/0001_programme_lifecycle.sql:37` reads the same table):
  1. **Corridra-managed**: a programme in the staff workspace, with participant missions, imports, publications and institutional report links, read today by `DeliveryService.workspace` (`packages/delivery/src/index.ts:73`) under `delivery.read` (owner, admin, operator, reviewer, viewer) and the existing tenant row security.
  2. **Independent organiser**: a programme in a customer workspace, run by the customer's own owners and admins under the customer identity (`/delegations`, `/programme`). Staff have no authority over it, and package row 18 (LOCK) keeps staff read-only.
- ADR-084 decision 5 (accepted, not built) designed an Operator Delegation Desk: one read function `customer.staff_programme_desk(after_id, page_size)` with metadata and counts only, owner or admin, fresh authenticator, in publication module file `0006`, with a permission row `programme.desk.read`. Since then, file numbers `0004` and `0005` of that module are still unbuilt reservations (S2, S5), the desk needs facts from optional modules other than publication (lifecycle, terms and places), and Lane 3 owns a new module folder, not the publication module.
- Package row 26 (DEFAULT/CHANGE, approved): "Direct helper contact only for explicit authorised scope, consent/confidentiality and approved channel; default staff coordination. No automatic broadening." Guardian decision 5: the approved channel is Corridra's existing outreach path (ADR-090), test mode until the owner says "live", never personal channels or exported contact details, explicit per-mission scope and recorded helper consent.
- The send path today: staff create each introduction (`introduce`) and staff dispatch each one by id (ADR-090 "Approval before each send is kept"). `app.communication_allowed` checks the communication opt-out (`app.communication_optout`, `0009_controlled_communications.sql:105`) and, where installed, the address suppression (`app.outreach_suppressed`, `outreach-real-migrations/0001_real_outreach.sql:70`). It does not read the supply do-not-contact list (`app.supply_do_not_contact`, `supply-source-migrations/0002_supply_sources_and_candidates.sql:205`); a search of every migration finds `supply_block_current` only inside the supply module. Package row 27 (LOCK) requires both source blocks and outreach opt-outs to be enforced.
- Package row 30 (LOCK/CHANGE, approved): no fake "Coming soon" for essential non-deferred work; build real meeting answers, invitation and delegation status or a real authorised manual path; inventory before promising each.

## Decision

### 1. Delegations is a staff read projection over the canonical programme services

No new programme backend, no second stage machine, no staff command on any programme. Three views:

**Corridra-managed.** Reads `DeliveryService.workspace` for the staff workspace in the session, unchanged, under `delivery.read` and the existing row security. A new pure projection (`packages/domain/src/staff-delegations.ts`) keeps only: programme id, name, reporting purpose, created time; per participant the reference, the mission id and the stored mission status; per published report the mission, created time and withdrawn state; per report link the audience, expiry and withdrawn state (the delivery read holds no creation time for a link). It drops the delivery requests and answers, the owners list, the company name a participant gave, the publication copy and every other free-text body. No amount, quote, contact or contract value is returned. Programme actions stay where they are (the Reports delivery panel and the mission room); Delegations links to them.

**Independent organiser oversight.** Implements ADR-084 decision 5 with two read functions in a new optional database module `packages/db/operator-delegations-migrations` (not publication `0006`):

- `customer_private.staff_programme_desk_actor()`: the authority, copied in shape from `customer_private.staff_application_actor()` (owner or admin of the staff workspace in the session, live session younger than 24 hours, authenticator verified within 5 minutes, membership country and purpose, sample staff workspace reads sample workspaces, real staff workspace reads real ones only while real use is allowed). Its own name and error words, so the application, support, privacy and desk authorities stay independent.
- `customer.staff_programme_desk(after_id uuid, page_size integer)` and `customer.staff_programme_desk_detail(programme uuid)`, granted to the runtime role only.
- `customer_private.staff_programme_desk_rows(boolean)` and `customer_private.staff_programme_desk_item(uuid,timestamptz)`: private helpers granted to no role (the programmes on the desk, and one programme as the desk shows it).
- Only programmes that have at least one publication are returned. The title and organiser name come from the latest published page copy (words the organiser already made public), never from the private programme name.
- List per programme: page state (`NONE` is never returned; `OPEN`, `CLOSED`, `ENDED`, `PAUSED`, `WITHDRAWN` from `customer_private.programme_publication_state`), page version, published and closing times, published start and end dates where the page schedule (publication `0003`) holds them, archived where the lifecycle module is installed, and counts: applications by status counting only applications at or after the ADR-080 staff reading moment (`customer_private.programme_application_staff_reading`), registrations, and, where the terms module is installed, the places held now (`customer_private.terms_taken`) and the place limit the organiser set (`customer_private.terms_maximum`, absent when none is set).
- Detail adds the publication history (version, published, closing, withdrawn times; the latest 50 versions). Nothing else.
- Freshness is checked twice: the service refuses a stale authenticator with `STEP_UP_REQUIRED` (the `freshMfa` of the tenant transaction, as `reply-review.ts` does) and the database authority refuses it again.
- The module installs through the reviewed installer, `field_modules_action=operator_delegations`, which needs every file of the programme pages module installed first and refuses otherwise.
- Never returned: names, statements, emails, labels, notes, ids of people, prices, fees, ledger entries, payments, economics, terms text, invitations' recipients, tasks' text, exports. A missing optional module makes its field absent, never zero.
- Writes nothing, no audit row (as ADR-078 and the comparable application queue). Rejected below: auditing each read.
- One permission row `programme.desk.read: ['owner', 'admin']` in the existing matrix (as ADR-084 S6); the matrix snapshot grows by that one row only.

**Applications.** A link to the Inbox Programme applications tab, shown only where that list is offered. No second copy of the queue.

**Screens (S06, S07).** `/operator/delegations` has the three views as tabs (Corridra-managed for every role with `delivery.read`; Independent organisers and Applications for owners and admins only, absent for anyone else). Each programme page has five tabs within the layout budget: Overview (with the Fees and costs statement), People, Schedule, Delivery and Results, History. The independent list reads and counts nothing until the person chooses Load. No Option D off switch (owner, 29 November 2026).

Status and filters use only stored states. Independent programmes filter by page state, archived and "by published dates" (upcoming, running, finished, computed from the published start and end dates and labelled as the organiser's stated dates). Corridra-managed programmes store no programme status, so they get no status filter; each participant shows its mission's own stored status. No programme cancellation state exists in source, so no "Cancelled" filter is offered; this is recorded as a gap for the owner, not shown as a control.

Money: no Delegations view shows or sums an amount. The Fees & costs tab says where money is recorded: on each participant's mission quote for Corridra-managed programmes; in the organiser's own records for independent programmes, which are never Corridra revenue (V3-02-074) and are not read by staff.

Staff never act as an organiser. An organiser action is taken only by the organiser, signed in with their customer identity; staff have no impersonation (ADR-059) and no organiser function is granted to a staff session (proved by test, as ADR-080's).

### Sections 2 to 4: Proposed for Lane 3 PR 4 (not built, not decided here)

### 2. Helper contact goes through Corridra, inside an explicit scope, with the helper's recorded consent

"Direct" contact means the helper starts it and is named in it; Corridra sends it. A helper never receives a contact address, never sends from a personal channel and never dispatches.

New optional database module (folder name for the Guardian to confirm, proposed `packages/db/helper-contact-migrations`), installed only on the owner's word, which leaves its one control closed (install, enable and pause, as the supply and sourcing modules):

1. **Scope** (`app.helper_contact_scope`, append-only, with `app.helper_contact_scope_end`). An owner or admin of the staff workspace, with a fresh authenticator check and a reason, grants one assigned network task the right to ask for contact with one counterparty of that task's mission (`app.target_account` of the same mission), for one purpose (`MEETING_REQUEST` or `FOLLOW_UP`), on the one channel `CORRIDRA_OUTREACH`, with a confidentiality wording version and an end time no later than the task's end. The task must be currently assigned to a current network profile (`app.network_task_access` rules). No scope widens itself: a new counterparty, purpose or task is a new grant.
2. **Helper consent** (`app.helper_contact_consent`, append-only, with `app.helper_contact_consent_withdrawal`). Only the assignee, signed in as a contributor, records consent to the confidentiality wording (stored as the hash of the exact words shown) and to being named in the message. Withdrawal stops every later request at once.
3. **Request** (`app.helper_contact_request`, append-only, idempotent by command id). The helper, inside a current scope and with current consent, chooses one approved template of the workspace and writes a short note (at most 500 characters; addresses, phone numbers and links are refused). The database refuses the request when the scope is ended or expired, the consent is missing or withdrawn, the control is closed, the counterparty's organisation has a current supply block (where the supply module is installed), or its contact is covered by a communication opt-out or an outreach suppression.
4. **Send.** Staff with `communications.manage` open the request in Helpers and use the existing `introduce` command (ADR-090, consent basis and policy as today); a new function links the created introduction to the request and refuses a link whose target is not the scope's target. Dispatch is unchanged: one staff approval per message. In test mode the send is a test receipt; live needs the owner's word "live" (ADR-090), nothing here changes the mode.
5. **What the helper sees.** Their scopes, consent state and each request's status in plain words (waiting for Corridra, sent by Corridra, not sent, declined by Corridra), never the address, the opt-out reason or the reply text.
6. Every command writes one domain event, its audit row and its outbox row, ids only (the ADR-085 shape). Staff coordination stays the default: with no scope, nothing changes for anyone.

### 3. Row 30 manual records reuse existing record paths; no new persistence

- **Meeting answers**: recorded by the existing meeting `transition` command (`packages/domain/src/access.ts:244`: status, reason, optional acceptance words, optional `responseId` naming a recorded recipient answer, expected version). The Meetings board gains a Record Answer action over it.
- **Invitation status**: shown from existing stored states: introduction delivery and answer state for meeting invitations, `app.network_invitation` and its revocation for helper invitations, and the counts of the independent desk for programme invitations (counts only).
- **Delegation status**: section 1.
- If the inventory finds an essential answer or status with no stored record path, the build stops for that item, the screen states the exact gap in plain words with no control, and a later amendment of this ADR decides any new record.

### 4. Do-not-contact and suppression stay separate lists

The supply do-not-contact list, the communication opt-out and the outreach address suppression are never merged, matched by name or shown as one list. Helper contact checks all three (section 2.3). The Supply page shows the supply blocks and states, in plain words, that opt-outs and suppressions are a separate list enforced when a message is sent. Whether staff `introduce` should also refuse a supply-blocked organisation (row 27) is a change to `app.communication_allowed`, an ADR-090 object outside Lane 3; it is raised to the Guardian and not decided here.

## Consequences

- Staff get one Delegations destination without a new programme engine, a new role or a staff command on any organiser's programme.
- Two new optional modules, each installed separately on the owner's word; installing either changes nothing visible until its read or control is used; with them absent, the screens say the part is unavailable (never zero).
- The independent desk shows counts of private organiser data to owners and admins of the staff workspace, as ADR-084 already accepted; no row of a person leaves the organiser's workspace.
- Helper contact adds a fourth enforcement point that reads all three blocking lists; the staff introduce path keeps its current checks until the Guardian decides section 4.
- The permission matrix grows by `programme.desk.read`, and the helper contact grant reuses existing roles (owner and admin grant; owner, admin and operator act through `communications.manage`).

## Blast radius and rollback

- Auth and roles: one permission row; no role added or widened; contributor and staff identities stay separate (a contributor session is refused on every staff route and a staff session on every helper command).
- RLS: new tables have row security on and no grant to the runtime role; reads and writes only through `SECURITY DEFINER` functions with `search_path=pg_catalog`, granted to the runtime role. No existing function, policy, grant or row changes (module tests compare definitions, grants, owners, policies, row-security flags, constraints and row digests before and after install, the ADR-080 shape).
- Money: none. No money column, no amount read.
- Events: helper contact writes domain events, audit and outbox rows, ids only. The desk writes nothing.
- Rollback: application code reverts by a normal revert (the screens fall back to "unavailable"); the helper contact control is paused without deleting a record; the modules are never dropped in production (forward-only correction files).
- Privacy: no new personal data stored by the desk; helper contact stores the helper's consent hash and short note, inside the staff workspace, under the existing retention of network records.

## Rejected options

- **Publication module file 0006 for the desk (as ADR-084 wrote).** Rejected: the desk reads lifecycle and terms modules too, files 0004 and 0005 are unbuilt reservations, and it would tie the desk's install to the public pages option.
- **One combined "staff programme" engine copying programme rows into staff tables.** Rejected: a duplicate engine, and private organiser data would leave its workspace.
- **Staff acting on independent programmes, or viewing as the organiser.** Rejected: row 18 LOCK and ADR-059.
- **Auditing each desk read.** Rejected for consistency with ADR-078 and the application queue; counts only, no body.
- **Giving the helper the contact address, or letting the helper dispatch.** Rejected: Guardian decision 5 and ADR-090's one staff approval per send; a contributor is never staff.
- **One merged do-not-contact list.** Rejected: row 27 LOCK and S11; the lists have different writers, lifters and scopes.
- **A "Coming soon" placeholder for missing statuses.** Rejected: row 30 LOCK.
