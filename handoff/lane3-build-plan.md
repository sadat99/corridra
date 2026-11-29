# Option D Lane 3 build plan (Delegations, Inbox, Network; approved rows 5, 26, 30)

STAMP: auth-35961e6a8215 (checked with `node scripts/authority.mjs stamp` at main 878f889, 29 Nov 2026)

Author: corridra-architect. Inputs: lane3-authority-brief.md, lanes-guardian-decisions.md, IMPLEMENTATION.md §3, §4 S04-S12, §5 rows 5/18/26/27/30, §6; INVENTORY.csv S04*-S12*; INVENTORY.md discrepancies 1-3, 7, 10, 11; team-desk-v4-1.md decision 5 and Preserve; ui-direction.md (amendments, Option D row, How to build a new screen, Definition of done); ADR-084 (S6 detail), ADR-080 amendment migration, ADR-085, ADR-090; quality-bar.md. Every path below was found with `rg --files` / `ls` on 878f889. "New" means the file does not exist yet.

Companion: adr-0095-draft.md (same folder). ADR number: main ends at 0093, Lane 2 takes 0094, no open PR holds an ADR (REST read of open PRs: 685, 601, 527), so 0095 is free now; recheck at merge.

---

## Facts found that shape the plan (read at the line)

1. Inbox today: `apps/web/app/operator/inbox/page.tsx` (owner/admin via `canOpenInbox` in `lib/ux/team-inbox.ts:16`, shell-owned), `inbox-lists.tsx` builds four `SubTabs` (reports, erasure, applications, helpers) and `inbox-check.tsx` loads the open tab only after one list has passed the fresh check. `inboxTabIds` is in the shell file `lib/ux/team-inbox.ts:12`.
2. Paid services: `customer-service-requests.tsx` (`CustomerServiceRequests({tenant})`) auto-reads on mount through `useStepUpRead` (`:172`, `:253-279`); without a `StepUpReads` provider every read is allowed. Endpoint `app/api/workspace/customer-service-requests/route.ts`: session, `customerServiceRequestsEnabled()` (`CORRIDRA_CUSTOMER_WORKSPACES_*` + `CORRIDRA_CUSTOMER_SERVICE_REQUESTS_ENABLED`), `deliveryEnabled()` (`CORRIDRA_DELIVERY_ENABLED`), owner/admin + fresh MFA in SQL. Mounted today in Reports (`delivery-experience.tsx:631`, Business lane).
3. `customer-billing.tsx` is plan and subscription commands, not a request queue (INVENTORY S05e-03: "Staff billing is not an inbox queue today", destination Business: Money). Plan: NOT an Inbox tab (open question Q1).
4. Company link requests: `company-link-review.tsx` (`CompanyLinkReview({tenant})`, reads only on its Load button, clears on hide, 60 s expiry, uses `useOperatorFlags`). Endpoint `app/api/workspace/customer-organisation-links/route.ts`: owner/admin/reviewer + fresh MFA in SQL. Mounted in Companies (`workspace.tsx:807`, Lane 2). Reviewers cannot open the Inbox (owner/admin), so they keep the Companies mount.
5. Two canonical programme kinds, both `app.delivery_programme` rows (`migrations/0016_scoped_delivery.sql:1`; `customer_private.programme_current` view, `customer-programme-lifecycle-migrations/0001_programme_lifecycle.sql:37`): Corridra-managed in the staff workspace (read by `DeliveryService.workspace`, `packages/delivery/src/index.ts:73`, `delivery.read` = all five staff roles, exposed today by `GET /api/workspace/delivery`), and independent organiser programmes in customer workspaces (no staff read except ADR-080 applications).
6. ADR-084 S6 (accepted, not built) already designs the independent desk read: `customer.staff_programme_desk`, owner/admin, fresh, counts only, permission `programme.desk.read`. Its file location (publication `0006`) is amended by ADR-095 to a new module (reasons in the ADR).
7. Programme status in source: publication page state `NONE|OPEN|CLOSED|ENDED|PAUSED|WITHDRAWN` (`customer-programme-publication-migrations/0001...sql:210-218`), `archived` (lifecycle), published `starts_on/ends_on` (publication `0003`). No programme cancellation state. No status for Corridra-managed programmes.
8. Meetings: statuses `PROPOSED, ACCEPTED, SCHEDULED, HELD, DECLINED, CANCELLED, NO_SHOW, RESCHEDULE_REQUIRED` (`migrations/0010_meetings_and_followup.sql:3`); `transition` takes `reason`, optional `acceptance`, optional `responseId`, expected `version` (`packages/domain/src/access.ts:244`). A real manual answer path exists.
9. Blocking lists: `app.communication_optout` (checked by `app.communication_allowed`, `0009:105`), `app.outreach_suppression` (`outreach-real-migrations/0001:43,70`), `app.supply_do_not_contact` (`supply-source-migrations/0002:205`). The communication path does not read the supply list (no `supply_block_current` outside the supply module). Row 27 LOCK says enforce both. Raised as Q4.
10. Network tasks: `app.network_task`, `app.network_event` (`ASSIGN ... CANCEL`), `app.network_task_access` requires a current assignment with `relationshipDisclosure` (`migrations/0027_restricted_execution_network.sql:22-32`); contributor commands go through `app.network_contributor_command` (`packages/network/src/index.ts:152`) and the contributor UI lives in `apps/web/app/contributor/**`. Neither `packages/network/src/**` nor `app/contributor/**` is in Lane 3's ownership (Q3).
11. Test runners: vitest includes only `tests/integration/**/*.test.ts` (`vitest.config.ts`), operator Playwright uses `tests/operator` (`playwright.operator.config.ts`, auto-sharded, `tests/operator-shards.test.mjs`), UX gate `tests/ux`. A `tests/operator-lane3/**` folder would run in no CI job (Q2). Plan uses `tests/integration/lane3-*.test.ts`, `tests/operator/lane3-*.spec.ts`, `tests/ux/lane3-*.spec.ts`.
12. Word files register in `apps/web/lib/i18n/messages.ts` (one import per block, e.g. `wsEEn` at `:17`). New `lib/i18n/ws/ws-lane3.ts` needs a one-line registration there (Guardian).
13. Services are wired in `apps/web/lib/foundations.ts` (`staffProgrammeApplications: new StaffProgrammeApplications(runtimePool)` at `:660`); the runtime pool is not exported. A new staff desk service needs a one-line wiring diff (Guardian).
14. Option D ships with no off switch (ui-direction.md Option D row; Guardian G76). New screens therefore carry no `CORRIDRA_UX_*` switch; capability gates (module installed, existing service switches, ADR-090 mode) stay.

---

## APPROACH

Lane 3 adds no engine, no role and no second permission system. PR 1 mounts the two existing staff queues (Paid services, Company link requests) as Inbox tabs five and six, behind the same owner/admin page gate and each endpoint's own SQL fresh check, through thin Inbox adapters that read nothing until the tab is open and the person has passed the check or pressed Load. PR 2 builds Delegations as a staff read projection: Corridra-managed programmes through the existing `DeliveryService.workspace` read (projected down, no bodies, no amounts), independent organiser programmes through ADR-084 S6's count-only desk read implemented as a new optional module `operator-delegations-migrations` with its own authority function, and Applications as a link to the Inbox. PR 3 is presentation inside the owned Network components (Companies, Sources, Evidence, Supply/DNC, Helpers) with no new backend and no change to ids, payloads or role gates. PR 4 delivers row 30 first (inventory, then a Record Answer dialog over the existing meeting `transition` and honest status words over existing stored states), then row 26 as a separate helper contact module: scope granted per task and counterparty by owner/admin, helper consent recorded by the helper, helper-started request checked against all three blocking lists, staff introduce and dispatch through ADR-090 unchanged, test mode until "live".

Rejected alternatives: (a) a new staff "programme operations" backend copying organiser programme rows into staff tables (duplicate engine, private organiser data leaving its workspace, row 18 LOCK); (b) adding the desk read to publication module `0006` as ADR-084 wrote (cross-module dependencies, unbuilt reservations 0004/0005, outside ownership); (c) moving the Paid services and link review controls out of Reports and Companies into the Inbox (removes existing entries, touches Business and Lane 2 files; Phase 4 owns Reports mounts); (d) helper dispatches or receives the address (Guardian decision 5, ADR-090).

---

## PR 1: Inbox tabs Paid services and Company link requests (row 5)

### FILES

| path | create or change | why | owner |
| --- | --- | --- | --- |
| apps/web/app/operator/inbox/inbox-lists.tsx | change | append tabs `services` ("Paid services") and `links` ("Company link requests") after the four existing, each only when offered; order of the four unchanged | corridra-builder |
| apps/web/app/operator/inbox/page.tsx | change | compute two server-side offers (env switches only; no data read, no count) and pass them in | corridra-builder |
| apps/web/app/operator/inbox/inbox-offers.ts | create | `paidServicesOffered()` = `customerServiceRequestsEnabled() && process.env.CORRIDRA_DELIVERY_ENABLED === 'true'`; `companyLinksOffered()` = `customerOrganisationLinksEnabled() && delivery on`. Server only. Mirrors the route's own first checks so a tab never appears for a 503 | corridra-builder |
| apps/web/app/operator/inbox/inbox-tabs.ts | create | pure `inboxTabOrder(offers)` returning tab ids in order; the order rule lives in one tested place | corridra-builder |
| apps/web/app/operator/inbox/service-requests-tab.tsx | create | adapter: renders the tab's Load line; mounts `<StepUpReads what="paid services"><CustomerServiceRequests tenant tabbed/></StepUpReads>` only after Load or after `useInboxOpenLoad` fires (tab open and check passed). Before that, zero requests | corridra-builder |
| apps/web/app/operator/inbox/company-links-tab.tsx | create | adapter: mounts `CompanyLinkReview` with `tabbed`; hooks `useInboxOpenLoad` to its existing load (component already reads only on Load) | corridra-builder |
| apps/web/app/operator/customer-service-requests.tsx | change | optional `tabbed?: boolean` (heading becomes `sr-only` as `programme-application-queue.tsx:77`); nothing else; Reports mount unchanged | corridra-builder |
| apps/web/app/operator/company-link-review.tsx | change | optional `tabbed?: boolean` and optional `onReadPassed` callback called after a successful queue read (feeds the Inbox check); default behaviour unchanged | corridra-builder |
| apps/web/app/operator/inbox/inbox.css | change | only if the two panels need spacing tokens; tokens only | corridra-builder |
| apps/web/lib/i18n/ws/ws-lane3.ts | create | `l3.inbox.services`, `l3.inbox.links`, load and empty words (English source) | corridra-builder |
| tests/integration/lane3-inbox-tabs.test.ts | create | unit and route tests below | corridra-builder |
| tests/operator/lane3-inbox-tabs.spec.ts | create | browser tests below | corridra-builder |

Hand-off diffs (not edited by the builder): `apps/web/lib/ux/team-inbox.ts` add `'services', 'links'` to `inboxTabIds` after `'helpers'` (shell); `apps/web/lib/i18n/messages.ts` register `ws-lane3` (Guardian). Not touched: `delivery-experience.tsx`, `workspace.tsx`, `customer-billing.tsx`.

### REUSE

| existing | path |
| --- | --- |
| SubTabs | apps/web/components/ux/sub-tabs.tsx |
| Inbox check | apps/web/app/operator/inbox/inbox-check.tsx |
| StepUpReads / useStepUpRead / ReverifyLine | apps/web/components/ux/step-up-reads.tsx |
| Paid services panel and route | apps/web/app/operator/customer-service-requests.tsx, apps/web/app/api/workspace/customer-service-requests/route.ts |
| Link review panel and route | apps/web/app/operator/company-link-review.tsx, apps/web/app/api/workspace/customer-organisation-links/route.ts |
| Service switches | packages/auth/src/customer-service-requests.ts:11, packages/auth/src/customer-organisation-links.ts:8, apps/web/lib/delivery-http.ts:25 |
| AccessState denied | apps/web/components/access-state.tsx |

### API contracts

None new. The tabs call the existing endpoints unchanged: `GET /api/workspace/customer-service-requests?tenant=&scope=list|detail|catalogue`, `POST` same (origin, JSON, 16 KiB); `GET /api/workspace/customer-organisation-links?tenant=&scope=open|closed&after=` and `&claim=`, `POST` decide (origin, JSON, 8 KiB). 401 `STEP_UP_REQUIRED` drives the in-place check.

### RLS and role checks

Page: `canOpenInbox` (owner, admin); others get the existing denied state, and no tab component mounts, so no request leaves the browser. Data: each endpoint's SQL check (service requests owner/admin + `app.fresh_mfa()`; links owner/admin/reviewer + `app.fresh_mfa()`). No tab label carries a count; the menu shows no count (team-desk decision 5).

### BLAST RADIUS

auth none (no new check, no new route) | RLS none | roles none (the Inbox stays owner/admin; reviewers keep link review in Companies) | money: the Paid services panel can record a quote, exactly as in Reports; no new money path; rollback = revert | events none new | migrations none | privacy: customer request bodies now readable from a second staff place by the same roles, only after the fresh check; the link panel's hide-clear and 60 s expiry are kept.

### TEST PLAN (each "new" test fails on 878f889 unless marked guard)

| acceptance check | test file and case | kind | suite |
| --- | --- | --- | --- |
| Six tabs in order, the four first unchanged | lane3-inbox-tabs.test.ts "the Inbox orders Problem reports, Erasure, Applications, Helper interest, Paid services, Company link requests" | positive | unit (integration runner) |
| A tab not offered is absent | same file "a switch off or delivery off removes only its tab" | denial | unit |
| No request before the tab is open and checked | lane3-inbox-tabs.spec.ts "opening the Inbox sends no request to the paid services or link endpoints" (route spy) | positive | operator |
| No count or body before auth | lane3-inbox-tabs.spec.ts "a stale authenticator shows the re-verify line, no request list and no number in any tab or menu" | denial | operator |
| Recovery after check | lane3-inbox-tabs.spec.ts "after the code is accepted the open tab loads once and the typed quote is kept" | recovery | operator |
| Operator, reviewer, viewer cannot open the tabs | lane3-inbox-tabs.spec.ts "operator, reviewer and viewer see the denied Inbox and no request is sent" | denial | operator |
| Direct API denial | lane3-inbox-tabs.test.ts "operator, reviewer, viewer, contributor and customer sessions get 403 or 401 with no body from customer-service-requests; operator, viewer, contributor and customer from customer-organisation-links" | denial, guard (passes on old code; pins what the tabs rely on) | integration |
| Reports and Companies mounts unchanged | existing tests/operator specs for Reports billing and Companies stay green | guard | operator |
| Phone, widths, axe | tests/ux/lane3-inbox.spec.ts "Inbox with six tabs at 320 to 1920 has no page overflow and is axe clean" | positive | ux |

### Page acceptance card items (S05)

Page ID S05; URL `/operator/inbox?workspace=<test tenant>&tab=services|links`; deployed SHA; retained: four queues, aliases, Inbox check; added: two tabs; role evidence: owner and admin screenshots, operator denied; desktop and phone screenshots; states shown separately: loading, empty ("No paid service requests"), error (503 unavailable words), denied, step-up; limitations: Paid services real-workspace purpose (routes pass `synthetic_validation`, team-desk D1), Paid billing plans stay in Money; owner sign-off Pending.

---

## PR 2: Delegations overview and programme detail, ADR-095 (S06, S07)

### FILES

| path | create or change | why | owner |
| --- | --- | --- | --- |
| docs/adr/0095-staff-delegations-helper-contact-manual-records.md | create | from adr-0095-draft.md (architect wrote the draft; the builder commits it verbatim unless the Guardian amends); index row via the Guardian | corridra-builder |
| packages/db/operator-delegations-migrations/0001_staff_programme_desk.sql | create | desk authority and two read functions (outline below) | corridra-builder |
| packages/db/src/operator-delegations-migrate.ts | create | `migrateOperatorDelegations(pool)` copied in shape from `packages/db/src/helper-interest-migrate.ts` (hash per file, immutable applied list, refuses with the step to run first unless publication 0001-0003 are installed) | corridra-builder |
| packages/auth/src/staff-programme-desk.ts | create | `StaffProgrammeDesk` (as `StaffProgrammeApplications`, `customer-programme-publication.ts:351`): `offered()` (catalogue check of the two functions), `list(ctx, {after, pageSize})`, `detail(ctx, programmeId)` under `withTenant(..., 'programme.desk.read', ...)`; zod-parsed output; 42501 -> 403, stale -> 401 `STEP_UP_REQUIRED` | corridra-builder |
| packages/domain/src/staff-delegations.ts | create | pure projections: `managedProgrammeList`, `managedProgrammeDetail` from `DeliveryService.workspace` output (keeps id, name, reporting purpose, created; participants reference, missionId, mission status; publications and links metadata; drops requests, responses, owners, copy bodies); `independentFilters` (page state, archived, "by published dates" upcoming/running/finished computed from dates); tab availability per kind | corridra-builder |
| apps/web/app/api/team-delegations/[action]/route.ts | create | GET only (`overview`, `programme`); POST and other methods 405 | corridra-builder |
| apps/web/app/operator/delegations/page.tsx | create | server page in `WorkspaceShell`, session and tenant as `inbox/page.tsx`; three views as SubTabs: Corridra-managed (all `delivery.read` roles), Independent organisers (owner, admin; tab absent for others), Applications (owner, admin; a link to `inboxHref(workspace,'applications')`) | corridra-builder |
| apps/web/app/operator/delegations/delegations-lists.tsx | create | client lists with filters; independent list behind the in-place fresh check (`sendWithStepUp`), no number before the read | corridra-builder |
| apps/web/app/operator/delegations/corridra/[programmeId]/page.tsx | create | managed detail: tabs Overview, People, Schedule & tasks, Fees & costs, Delivery/results, History | corridra-builder |
| apps/web/app/operator/delegations/independent/[programmeId]/page.tsx | create | independent detail: Overview, People (counts), Schedule (published dates), Fees & costs (statement only), Delivery/results (publication state; results report "not built, ADR-084 S5"), History (publication versions) | corridra-builder |
| apps/web/app/operator/delegations/programme-tabs.tsx | create | shared tab frame for both details | corridra-builder |
| apps/web/app/operator/delegations/delegations.css | create | tokens only | corridra-builder |
| apps/web/lib/i18n/ws/ws-lane3.ts | change | `l3.del.*` words | corridra-builder |
| tests/integration/lane3-staff-programme-desk.test.ts | create | module and service tests | corridra-builder |
| tests/integration/lane3-team-delegations-route.test.ts | create | route and projection tests | corridra-builder |
| tests/operator/lane3-delegations.spec.ts | create | browser tests | corridra-builder |
| tests/ux/lane3-delegations.spec.ts | create | widths and axe | corridra-builder |

Hand-off diffs: `packages/domain/src/index.ts` permission row `'programme.desk.read': ['owner', 'admin']` (Guardian; one line beside `programme.applications.read` at `:104`); `apps/web/lib/foundations.ts` `staffProgrammeDesk: new StaffProgrammeDesk(runtimePool)` (Guardian); installer registration of a new `field_modules_action` choice `operator_delegations` in `.github/workflows/install-customer-modules.yml` and `scripts/install-customer-modules.ts` (Guardian, after Lane 2 merges; no new workflow input, the file has 24 inputs today); shell: Delegations route words below.

### Route and section word the shell must add

- Section word `delegations`; pages `/operator/delegations`, `/operator/delegations/corridra/[programmeId]`, `/operator/delegations/independent/[programmeId]`; all keep `?workspace=<uuid>`.
- `apps/web/lib/operator-urls.ts`: add `'delegations'` to `reservedOperatorSegments` (`:32`) so `[section]` never claims it.
- `apps/web/lib/ux/page-pattern.ts`: `deskOwnPages` gains `delegations: '/operator/delegations'` and `'delegation-programme': '/operator/delegations'`; place titles "Delegations" and "Programme"; purpose line "Programmes Corridra runs and the independent organisers' public programmes, read only."
- Option D sidebar: destination Delegations opens `/operator/delegations`; shown to every role with `delivery.read` (all five staff roles), since the Corridra-managed view is open to them; Independent and Applications tabs are decided on the page.
- `operatorReturnTo` must accept the three addresses; browser test of the per-role union adds them.
- Breadcrumb: Delegations > programme name (managed) or published title (independent).

### Migration outline (`operator-delegations-migrations/0001_staff_programme_desk.sql`)

- Guard block (as ADR-080 0002): `app.actor_id()`, `app.fresh_mfa()`, `app.can_access(uuid,text,text)`, `app.member_role(uuid)`, `customer_private.programme_publication`, `programme_public_address`, `programme_publication_latest(uuid)`, `programme_publication_state(...)`, `programme_application`, `programme_application_staff_reading`, `programme_registration`, identity tables. Optional (read through `to_regclass`/`to_regprocedure` and dynamic `EXECUTE` with fixed text only, never input): `customer_private.programme_current` (archived), `programme_publication_schedule` (dates), `programme_places_revision` (places).
- `customer_private.staff_programme_desk_actor()`: body copied from `staff_application_actor`, own error words "Programme desk access denied", ERRCODE 42501.
- `customer.staff_programme_desk(after_id uuid DEFAULT NULL, page_size integer DEFAULT 25) RETURNS jsonb`: actor first; page size 1-25; staff sample flag selects sample or real customer workspaces; programmes with at least one publication; keyset on (latest published_at, programme id); returns `{programmes:[{programmeId, workspaceId, title, organiser, address, pageState, pageVersion, publishedAt, closesAt, startsOn?, endsOn?, archived?, counts:{applications:{<status>:n}, registrations:n, places?:n}}], nextAfter}`; no total of private rows beyond the page (count of programmes is allowed: it is a count of public pages).
- `customer.staff_programme_desk_detail(programme uuid) RETURNS jsonb`: actor; refuses (42501, same words) a programme with no publication or of the other sample/real kind; returns the list fields plus `history:[{version, publishedAt, closesAt, withdrawnAt?}]`.
- `REVOKE ALL ... FROM PUBLIC, corridra_runtime, corridra_auth`; `GRANT EXECUTE` on the two `customer.*` functions to `corridra_runtime` only. No table, policy, trigger or grant on an existing object. Writes nothing.
- Rollback: application revert hides the view ("unavailable"); the functions stay inert without the route; a correction is a new file.

### API contract (`/api/team-delegations/[action]`)

- `GET /api/team-delegations/overview?tenant=<uuid>&view=corridra&offset=<0..100000>` -> `{ view:'corridra', role, programmes:[{id,name,reportingPurpose,createdAt}], programmeTotal }` (from `s.delivery.workspace(ctx)` then `managedProgrammeList`).
- `GET /api/team-delegations/overview?tenant=<uuid>&view=independent&after=<uuid?>` -> desk page (`s.staffProgrammeDesk.list`). 503 "unavailable" when not offered.
- `GET /api/team-delegations/programme?tenant=<uuid>&kind=corridra|independent&id=<uuid>` -> `managedProgrammeDetail(s.delivery.workspace(ctx, id))` or `s.staffProgrammeDesk.detail(ctx, id)`.
- Every input zod-parsed; unknown action or view 400; `deliveryEnabled()` first for `corridra`; session required (401); private no-store headers (`deliveryHeaders`); errors through `deliveryError` (no SQL text). The ctx purpose follows whatever the delivery route uses today (`synthetic_validation`), not a new rule.

### RLS and role checks

Corridra-managed: `withTenant(..., 'delivery.read')` and the delivery tables' row security in the staff tenant (all five roles). Independent: TS permission `programme.desk.read` (owner, admin) and the SQL actor (owner, admin, fresh 5 min, live session, country and purpose, sample/real matching); operator, reviewer, viewer, contributor, customer refused. Staff have no organiser function: the module grants none, and existing organiser functions refuse a staff session (test).

### BLAST RADIUS

auth: none new beyond one permission row; fresh check reused | RLS: new SECURITY DEFINER reads across customer workspaces, limited to programmes with a public page and to counts; rollback = revert app code, functions inert | roles: none added; viewer and others gain no independent read | money: none (no amount read or shown; V3-02-074 stated on Fees & costs) | events: none (reads write nothing, ADR-078) | migrations: one new optional module, additive, installed only on the owner's word | privacy: owners and admins of the staff workspace see counts of applications (post-ADR-080-moment only), registrations and places for public programmes; no person-level value.

### TEST PLAN

| acceptance check | test file and case | kind | suite |
| --- | --- | --- | --- |
| Module installs additively and repeatably | lane3-staff-programme-desk.test.ts "installs as one file, twice without change, and every existing function, grant, policy, constraint and row digest is unchanged" | positive | integration/RLS |
| Owner and admin read counts only | "an owner and an admin read published programmes with page state and counts; no name, email, statement, label, price, note or person id appears (key and value scan)" | positive | integration/RLS |
| Operator, reviewer, viewer refused | "operator, reviewer and viewer get 403 from list and detail" | denial | integration/RLS |
| Non-staff refused | "a customer organiser, a contributor and an outsider session are refused" | denial | integration/RLS |
| Fresh check | "a stale authenticator gets STEP_UP_REQUIRED and reads again once verified" | recovery | integration/RLS |
| Unpublished never seen | "a programme with no publication is in no page, count or detail" | denial | integration/RLS |
| Sample and real separated | "sample staff read only sample workspaces; real staff read real ones only while real use is allowed" | denial | integration/RLS |
| Older applications not counted | "applications before the ADR-080 staff moment are not counted" | denial | integration/RLS |
| Read only, no organiser action | "reading writes no row anywhere; the module grants the runtime role only the two reads; a staff session calling the organiser decision function is refused" | denial | integration/RLS |
| Permission matrix | "the permission matrix differs from the snapshot by exactly programme.desk.read" | guard | integration |
| Optional modules absent | "without the lifecycle or terms module the field is absent, never zero" | recovery | integration |
| Managed projection strips bodies | lane3-team-delegations-route.test.ts "the Corridra-managed detail carries participant reference, mission id and status only; no request text, answer, owner list or amount" | positive | integration |
| Route contract | "POST is 405; unknown action or view is 400; no session is 401; delivery off is 503; headers are private no-store" | denial | integration |
| Overview by role | lane3-delegations.spec.ts "an operator sees Corridra-managed only; owner sees three views; the Applications view links to the Inbox applications tab" | positive, denial | operator |
| Direct link denial | "an operator opening an independent programme address gets the plain denial and a link back to Delegations" | denial | operator |
| No count before check | "Independent organisers shows no number until the fresh check passes" | denial | operator |
| No money mixed | "no Delegations page shows a currency amount; Fees & costs states where money is recorded" | positive | operator |
| Honest gaps | "no Cancelled filter, no Coming soon; the results report line says not built" | positive | operator |
| Widths and a11y | tests/ux/lane3-delegations.spec.ts "overview and both details at 320-1920, axe clean, one h1" | positive | ux |

### Page acceptance card items (S06, S07)

Page IDs S06 and S07; URLs above with a test tenant; SHA; new capabilities and the exact tests; owner, admin and operator screenshots (redacted); desktop and phone; distinct loading, empty ("No published programmes"), error, denied, step-up, module-not-installed ("Independent programmes are unavailable until the desk module is installed"); limitations: no programme cancellation state, results report not built (ADR-084 S5), module install pending the owner's word, Corridra-managed list depends on `CORRIDRA_DELIVERY_ENABLED`; owner sign-off Pending.

---

## PR 3: Network pages, presentation only (S08 to S12)

### FILES

| path | create or change | why | owner |
| --- | --- | --- | --- |
| apps/web/app/operator/counterparties.tsx, counterparties.css | change | Companies directory: search, country and type filters over the data already read; trust and rights words from the existing labels (self-declared, reviewed, verified kept distinct); source and reviewed state on each row; no inferred "verified" | corridra-builder |
| apps/web/app/operator/sources-panel.tsx | change | Sources and claims under Companies: source version and claim version visible, rights words kept | corridra-builder |
| apps/web/app/operator/evidence-panel.tsx | change | file metadata first, "Scanning deferred" label kept verbatim, verify control unchanged (trust.verify, fresh) | corridra-builder |
| apps/web/app/operator/country-list-picker.tsx, country-options.tsx, country-name.tsx | change only if a filter needs them | reuse for the country filter | corridra-builder |
| apps/web/app/operator/supply/supply-hub.tsx, sources-view.tsx, candidates-list.tsx, candidate-record.tsx, supply.css | change | registry, candidates and lineage wording; candidates never called companies | corridra-builder |
| apps/web/app/operator/supply/dnc-panel.tsx, supply/do-not-contact/page.tsx | change | current blocks first, reason category, scope, history; `canWrite`/`canLift` from `lib/supply-screens.ts` unchanged; one plain line that outreach opt-outs and suppressions are a separate list enforced when a message is sent, linking to Meetings messages; no merged list | corridra-builder |
| apps/web/app/operator/network.tsx, contributor-invitations.tsx | change | Helpers: roster, invitations with status, tasks with deadline and review state, reward recorded (no payout words), link to Inbox Helper interest tab, link to `/contributor` (separate identity, no view-as) | corridra-builder |
| apps/web/lib/supply-screens.ts | change only for words | no permission change | corridra-builder |
| apps/web/lib/i18n/ws/ws-lane3.ts | change | `l3.net.*` words | corridra-builder |
| tests/integration/lane3-network-boundaries.test.ts | create | DNC/opt-out and identity separation | corridra-builder |
| tests/operator/lane3-network.spec.ts | create | presentation and denial | corridra-builder |
| tests/ux/lane3-network.spec.ts | create | widths and axe | corridra-builder |

No API, migration or role change. Mounting order of Companies/Sources/Evidence stays in the shell's `deskGroups.companies` and Lane 2's `workspace.tsx`; if a mount change is wanted it is sent to the Guardian as a diff. Orphaned routes (Guardian decision 10) get no screen.

### REUSE

`lib/supply-screens.ts` (`canWrite`, `canLift`), `components/ux/sub-tabs.tsx`, `StatusChip` and empty/access components in `components/ux/`, existing reads `GET /api/workspace/research`, `/api/workspace/workspace`, `/api/supply/*`, `/api/workspace/network`, `/api/workspace/network-invitations`.

### BLAST RADIUS

auth none | RLS none | roles none | money none (reward words only, no payout) | events none | migrations none | privacy none (same reads, same fields; viewer metadata-only rules untouched).

### TEST PLAN

| acceptance check | test file and case | kind | suite |
| --- | --- | --- | --- |
| DNC and opt-out both enforced, never merged | lane3-network-boundaries.test.ts "an organisation with a supply block and a contact with an opt-out: the supply list shows the block only, the opt-out still stops the send (DEAD PERMANENT), and lifting the block does not lift the opt-out" | positive, denial | integration/RLS |
| Lift is owner/admin with fresh check | "an operator lift is refused; a stale owner lift gets STEP_UP_REQUIRED" | denial, guard | integration |
| Contributor identity separation | "a contributor session is refused on /api/workspace/network, research, supply and team-delegations; a staff session is refused on /api/network/tasks" | denial | integration |
| Helpers link, no impersonation | lane3-network.spec.ts "Helpers links to /contributor and to the Inbox Helper interest tab; no view-as control exists" | positive | operator |
| Scan label kept | "Evidence shows Scanning deferred and offers no scan result" | positive | operator |
| No verified inferred | "an imported company shows its source and Self-declared, never Verified" | denial | operator |
| Ids, names, payloads unchanged | existing tests/operator specs for research, sources, evidence, supply, network stay green | guard | operator |
| Widths and a11y | tests/ux/lane3-network.spec.ts | positive | ux |

Note: the presentation tests fail on old code only where the words or links are new; the boundary tests are guards by design and say so in their names' describe block.

### Page acceptance card items (S08-S12)

One card each for S08, S09a, S09b, S10, S11, S12; URLs `/operator/research`, `/operator/sources`, `/operator/evidence`, `/operator/supply`, `/operator/supply/do-not-contact`, `/operator/network` with a test tenant; retained actions listed from INVENTORY rows S08-S12; viewer and reviewer evidence; limitations: scanning deferred, orphaned API routes without screens (decision 10), no communication opt-out lifter (INVENTORY.md verified facts), supply DNC not read by staff introduce (Q4); owner sign-off Pending.

---

## PR 4: Row 30 then row 26

PR 4 is two commits series inside one branch only if the branch budget is tight; otherwise PR 4a (row 30) and PR 4b (row 26). Each leaves main releasable.

### PR 4a: row 30 inventory and real manual paths

Step 1, inventory (in the PR description and the work log, by the Guardian): for each of meeting answers, meeting invitation status, helper invitation status, programme invitation status, delegation status: stored record, writer, reader, role, current screen, and the decision (build presentation / honest gap). Expected from source: all five have a stored record except programme cancellation (gap).

Files:

| path | create or change | why | owner |
| --- | --- | --- | --- |
| apps/web/app/operator/access.tsx, meeting-board.css, meeting-columns.ts | change | Record Answer dialog on a PROPOSED or RESCHEDULE_REQUIRED card: Accepted, Declined or Needs a New Time, reason, optional answer words, optional link to a recorded recipient answer (`responseId`), expected version; sends the existing `POST /api/workspace/meeting action=transition`; conflict shows the new record and keeps the typed words; card shows "Answer recorded by <role> from <source>" | corridra-builder |
| apps/web/app/operator/outreach-send.ts, contact-not-sent.ts | change only for status words | invitation (introduction) status words from stored delivery and answer state | corridra-builder |
| apps/web/app/operator/contributor-invitations.tsx | change | invitation status column from `app.network_invitation` and revocation | corridra-builder |
| tests/operator/lane3-meeting-answers.spec.ts | create | browser tests | corridra-builder |
| tests/integration/lane3-no-placeholder.test.ts | create | static scan: no "Coming soon" or inert control text in Lane 3 operator files | corridra-builder |

Reuse: `packages/domain/src/access.ts` (`meetingTransitions`, transition schema), `components/ux/dialog.tsx`, `lib/ux/step-up.ts` (`withStepUp`). No migration, no API change (meetings.manage: owner, admin, operator).

Tests: "an operator records Accepted with the answer words; the card moves to Accepted and shows its source" (positive); "a viewer sees no Record Answer" (denial); "a stale version shows the new record and keeps the typed answer" (recovery); "Declined is never shown as success" (positive); lane3-no-placeholder "no Coming soon in Lane 3 operator files" (fails on old code only if a placeholder exists; otherwise a guard, stated).

Blast radius: none beyond presentation; the command, roles and record are existing.

### PR 4b: row 26 helper contact through Corridra (ADR-095 section 2)

Files (module folder name pending Q3):

| path | create or change | why | owner |
| --- | --- | --- | --- |
| packages/db/helper-contact-migrations/0001_helper_contact.sql | create | tables, control and functions (outline below) | corridra-builder |
| packages/db/src/helper-contact-migrate.ts | create | as `helper-interest-migrate.ts`; refuses unless network real-use, outreach-real and real-use ladders are installed; install leaves the control closed; enable and pause actions | corridra-builder |
| packages/auth/src/helper-contact.ts | create | `HelperContactStaff` (grant, end, queue, link) and `HelperContactContributor` (consent, withdraw, request, mine); zod schemas; note refuses emails, phone numbers and links | corridra-builder |
| apps/web/app/api/team-network/[action]/route.ts | create | staff: `GET queue`, `POST grant|end|link`; origin, JSON, 8 KiB, session, private headers | corridra-builder |
| apps/web/app/api/network/contact/route.ts | create | contributor: `GET mine`, `POST consent|withdraw|request` (contributor session only) | corridra-builder |
| apps/web/app/operator/network.tsx | change | task detail: Grant Contact Scope dialog (owner, admin, fresh), scope list with End, request queue with Introduce (opens the existing introduce form prefilled with target and template) | corridra-builder |
| apps/web/app/contributor/** (helper consent and request screen) | create or change | ONLY if the Guardian grants ownership (Q3) | corridra-builder |
| tests/integration/lane3-helper-contact.test.ts | create | module tests | corridra-builder |
| tests/operator/lane3-helper-contact.spec.ts | create | staff and contributor flows | corridra-builder |

Hand-off: installer choices `helper_contact_install|enable|pause` (Guardian); `foundations.ts` wiring (Guardian); `packages/network/src/index.ts` untouched (the new service is its own file).

Migration outline:

- Guards: `app.network_task`, `app.network_event`, `app.network_profile_current`, `app.target_account`, `app.communication`, `app.communication_template`, `app.communication_optout`, `app.outreach_suppressed(text)`, `app.real_use_allowed(uuid)`, `app.fresh_mfa()`, `app.member_role(uuid)`, `app.domain_event`, `app.audit_event`, `app.outbox`, `app.outbox_delivery`. Optional: `app.supply_block_current(uuid, app.supply_do_not_contact)`.
- Tables (row security on, no runtime grant, `app.reject_rewrite()` immutability triggers, `UNIQUE(tenant_id,id)` and tenant foreign keys): `helper_contact_control` (one row per database, closed), `helper_contact_scope` (task, target, purpose `MEETING_REQUEST|FOLLOW_UP`, channel `CORRIDRA_OUTREACH` only, confidentiality_version, expires_at, reason, created_by, command_id unique), `helper_contact_scope_end`, `helper_contact_consent` (scope, principal, wording_hash `^[a-f0-9]{64}$`), `helper_contact_consent_withdrawal`, `helper_contact_request` (scope, template, note 3-500, command_id unique), `helper_contact_request_outcome` (request, `INTRODUCED|DECLINED_BY_STAFF`, communication_id null unless INTRODUCED, reason, created_by).
- Functions (SECURITY DEFINER, `search_path=pg_catalog`, granted to runtime): `app.helper_contact_grant(t, payload)` owner/admin + fresh + control open + task currently assigned + target in the task's mission + expiry not after task + no current supply block; `app.helper_contact_end(t, payload)` owner/admin + fresh; `app.helper_contact_consent(t, payload)` and `..._withdraw` actor is the task's current assignee (`app.network_task_access`); `app.helper_contact_request(t, payload)` actor is the assignee + consent current + scope current + control open + template approved and current + no supply block + no communication opt-out and no outreach suppression on the target's contacts; `app.helper_contact_link(t, payload)` `communications.manage` roles, communication's target equals the scope target and was created after the request; `app.helper_contact_queue(t)` staff read; `app.helper_contact_mine(t)` contributor read with status words only. Each write: domain event + audit + outbox + outbox_delivery, ids only. Replay of a command id with the same hash returns the first result; a different hash is refused.
- No existing function, policy or grant changes. ADR-090's `introduce`, `dispatch`, mode and `app.communication_allowed` are untouched.

RLS and roles: grant and end owner/admin fresh; queue and link owner/admin/operator; consent, withdraw, request, mine only the assignee contributor; reviewer and viewer nothing new; a staff session is refused on contributor functions and a contributor on staff functions.

Blast radius: auth none new (existing sessions and fresh check) | RLS new tables, function-only access | roles none added | money none | events new event types `helper_contact.*`, ids only; rollback = pause control (records kept) and revert app | migrations one optional module, owner's word to install and to enable | privacy: helper's consent hash and note in the staff workspace; no contact address leaves staff screens; sends stay test mode until "live".

Tests (all fail on old code; module absent):

| acceptance check | case | kind |
| --- | --- | --- |
| Explicit scope | "an owner with a fresh check grants one task one counterparty; an operator, reviewer, viewer or contributor grant is refused; a stale owner gets STEP_UP_REQUIRED" | positive, denial, recovery |
| No broadening | "a request for another counterparty, purpose or task is refused; an ended or expired scope refuses" | denial |
| Recorded helper consent | "a request without consent is refused; after consent it is accepted; after withdrawal it is refused; only the assignee can consent" | positive, denial |
| DNC and opt-out enforcement | "a supply-blocked organisation, an opted-out contact and a suppressed address each refuse the request and the grant (block only)" | denial |
| Approved channel only | "the channel can only be CORRIDRA_OUTREACH; a note with an email, phone number or link is refused" | denial |
| Staff send through ADR-090 | "staff introduce and link the request; a link to a communication of another target is refused; dispatch stays one staff approval; in test mode the receipt is email_test" | positive, denial |
| Helper sees no address | "mine returns status words and never an address, opt-out reason or reply" | denial |
| Control closed | "on install every command is refused until enable; pause refuses new commands and keeps records" | denial, recovery |
| Identity separation | "a staff session is refused on contributor functions and a contributor on staff functions" | denial |
| Events | "each command writes one domain event, one audit row and one outbox row with ids only; replay returns the first result" | positive, recovery |
| Additive install | "existing definitions, grants, policies and rows are unchanged by install" | guard |

Page acceptance card items (S12 addendum, S04 addendum): helper task with scope, consent and request states; staff introduce from request; test-mode receipt; denial screenshots for operator grant and viewer; limitation "live sending needs the owner's word live; install and enable pending the owner".

---

## BLAST RADIUS (lane summary)

- auth: no new check type; PR 2 adds permission row `programme.desk.read`; PR 4b adds function-level checks only. Rollback: revert.
- RLS: PR 2 two cross-workspace SECURITY DEFINER reads (counts, public programmes only); PR 4b new tables with no runtime grant. Rollback: revert app (functions inert), pause control.
- roles: none added or widened.
- money: none read, summed or written; V3-02-074 stated, not computed.
- events: PR 4b only, ids only.
- migrations: two optional modules, additive, test-installed through the installer, production only on the owner's word; builds never migrate.
- privacy: PR 1 second place for the same reads; PR 2 counts of private organiser data to staff owner/admin (as ADR-084 accepted); PR 4b consent hash and note.

## ADR

/tmp/claude-0/-home-user-corridra/f33278a5-7b14-5965-b66f-37801d87fb38/scratchpad/adr-0095-draft.md (to become `docs/adr/0095-staff-delegations-helper-contact-manual-records.md` in PR 2; index row text at its end, added by the Guardian). PR 1 and PR 3 need no ADR: they mount or restyle existing controls under unchanged role enforcement (brief). PR 4a needs none (existing record paths); PR 4b is covered by ADR-095 section 2.

## QUALITY

- clean: thin adapters and one pure projection file; existing panels reused with one optional `tabbed` prop; no copied logic (the desk authority copies the reviewed ADR-080 shape on purpose, with its own name, as that migration documents).
- secure: every new entry checks session, role and fresh check on the server and again in SQL; zod at every boundary; parameterised queries; private no-store headers; errors through `deliveryError`; no new dependency.
- easy to use: one Inbox for owners and admins, one Delegations destination; a single fresh check per Inbox visit (existing `InboxCheckProvider`); Record Answer is one dialog with typed input kept on step-up and conflict; helper consent is one step. The only new friction is the owner/admin fresh check on granting helper contact scope, which guards contact with a real company on the helper's behalf; a lighter check would let any operator widen who speaks for Corridra.
- durable: command ids and expected versions on every write; append-only scope, consent, request and outcome; real loading, empty, error, denied, step-up and not-installed states; no UX switch (Option D), capability gates unchanged.
- maintainable: tests named by behaviour, positive, denial and recovery per check; guards labelled as guards; ADR-095 records the contract; installer steps written by the Guardian where operators look.
- easy to change and scale: no country fork; projections are pure and typed; module boundaries one owner each; keyset paging (25) on the desk.
- observable: route failures logged once with the correlation id by the existing `deliveryError` path; helper contact commands leave events and audit rows; a closed control or uninstalled module is stated on screen.
- fast enough: desk reads are keyset-paged and indexed by existing keys (`programme_id`, `created_at`); the Corridra-managed overview calls the existing bounded `workspace()` read (LIMIT 100 programmes, 1000 rows); no query in a loop; Inbox tabs read only when opened.

## FOCUSED CHECKS FOR THE BUILDER (repository root)

- `node scripts/authority.mjs stamp` (must print auth-35961e6a8215, else stop)
- `pnpm format:check && pnpm lint && pnpm typecheck`
- `node scripts/gate.mjs lane3-int -- pnpm test:integration tests/integration/lane3-`
- `node scripts/gate.mjs inbox-int -- pnpm test:integration tests/integration/staff-programme-applications.test.ts tests/integration/inbox-routes.test.ts tests/integration/p5c-settings-inbox-supply.test.ts tests/integration/helper-interest-pages.test.ts`
- `node scripts/gate.mjs lane3-op -- pnpm test:operator tests/operator/lane3-` and the touched existing specs (`tests/operator/programme-application-queue.spec.ts`, `tests/operator/zz-helper-interest.spec.ts`)
- `node scripts/gate.mjs lane3-ux -- pnpm test:ux tests/ux/lane3-` (counts must not rise above `tests/ux/ux-baseline.json`)
- `node --test tests/design-system.test.mjs tests/design-system-guard.test.mjs tests/v4-1-guard.test.mjs tests/vocabulary-guard.test.mjs tests/operator-shards.test.mjs tests/workflow-inputs.test.mjs` (never raise a baseline)
- `node scripts/gate.mjs build -- pnpm build`
- `node scripts/check-git-branch-budget.mjs` (branch budget under 9)
- PR 2 and 4b: module install twice on the local database through the migrate function the test calls (`pnpm db:local` first); no production install.

## STEPS (each PR leaves main releasable)

1. PR 1 Inbox tabs (no backend; shell adds `inboxTabIds`, Guardian registers `ws-lane3`). Merge after checks.
2. PR 2a Delegations ADR + module + service + route + tests, with the Corridra-managed view live and the Independent view saying "unavailable until installed" (Guardian: permission row, foundations wiring, installer choice after Lane 2 merges; shell: Delegations route words). Test install through the installer; production install waits for the owner.
3. PR 2b (optional split if the diff is large) Delegations pages and browser tests.
4. PR 3 Network presentation (independent of PR 2; can run in parallel after the shell lands).
5. PR 4a row 30 inventory record (Guardian) then Record Answer and status words.
6. PR 4b row 26 module, service, routes, staff screen; contributor screen only after Q3; install and enable on the owner's word; live sending only on "live".

## OPEN QUESTIONS (for the Guardian or owner)

- Q1 Paid services scope: the brief lists `customer-billing`; source shows it is plan and subscription commands (INVENTORY S05e-03 destination Money). Options: (a, recommended) Paid services tab = service requests only, billing stays in Money; (b) add billing as a third Inbox tab (a duplicate control with no queue).
- Q2 Test location: `tests/operator-lane3/**` runs in no CI job. Options: (a, recommended) grant `tests/integration/lane3-*.test.ts`, `tests/operator/lane3-*.spec.ts`, `tests/ux/lane3-*.spec.ts`; (b) Guardian edits the vitest and Playwright configs to include the folder.
- Q3 Row 26 ownership: needs `packages/db/helper-contact-migrations/**` (or reuse of the lane module as `0002`, which ties the two installs together; not recommended), `packages/auth/src/helper-contact.ts`, `apps/web/app/api/network/contact/**` and a contributor screen under `apps/web/app/contributor/**` (not in the brief). Options: (a, recommended) grant these; (b) build staff side only and record the helper consent screen as a gap (then no request can be made, so row 26 stays inert).
- Q4 Row 27: staff `introduce` does not refuse a supply-blocked organisation. Options: (a) a separately reviewed change to `app.communication_allowed` (ADR-090 object, hash-guarded replacement, outside Lane 3); (b) record as a known gap for now; Lane 3's helper path enforces all three lists either way.
- Q5 "Direct" contact meaning: confirm that helper-started, Corridra-sent messages with the helper named satisfy row 26 under decision 5 (no helper dispatch, no address).
- Q6 Production values not read by this plan: `CORRIDRA_DELIVERY_ENABLED`, `CORRIDRA_CUSTOMER_SERVICE_REQUESTS_ENABLED`, `CORRIDRA_CUSTOMER_ORGANISATION_LINKS_ENABLED`, `CORRIDRA_CUSTOMER_WORKSPACES*`, `CORRIDRA_PROGRAMME_PAGES`, `CORRIDRA_HELPER_INTEREST`, `CORRIDRA_NETWORK_ENABLED`, `CORRIDRA_REAL_OUTREACH`. They decide which tabs and views appear; no code depends on a guess.
- Q7 Inbox page gate: `inbox/page.tsx` returns not found unless `CORRIDRA_UX_SHELLS_V2` and `CORRIDRA_UX_TEAM_DESK_V41` are true. Option D retires TEAM_DESK_V41 for the shell. Who removes the gate and when: (a, recommended) the shell lane in its PR, Lane 3 leaves it; (b) Lane 3 in PR 1 after the shell merges.
- Q8 Programme cancellation: no stored state exists. Record as an owner gap (no filter shown) or open a later ADR-095 amendment for a cancellation record.
- Confirm-not-change: erasure queue role comment (owner only) versus SQL (owner, admin): Lane 3 does not change it.

## Guardian G76 decisions on Q1-Q8 (29 Nov 2026, final)
Q1 Paid services tab shows service requests only; customer-billing stays in Money/Reports.
Q2 granted: tests/integration/lane3-*, tests/operator/lane3-*, tests/ux/lane3-*, plus one lane 3 shard line in .github/workflows/ci.yml (Lane 2 has its own line; resolve any merge conflict by keeping both).
Q3 granted for row 26: packages/db/helper-contact-migrations/**, packages/auth/src/helper-contact.ts, apps/web/app/api/network/contact/**, and one helper consent screen under apps/web/app/contributor/** (consent and withdraw only).
Q4 row 27 is LOCK: fix the gap. Staff introduce must also refuse a contact on the supply do-not-contact list. Additive check, its own commit in PR4 with an ADR-095 section, FULL Opus review. Never merge the lists by name.
Q5 confirmed: a message the helper starts and Corridra sends through ADR-090, with the helper named, satisfies row 26. No helper dispatch, the helper never sees the address.
Q6 production read 29 Nov: CORRIDRA_HELPER_INTEREST, CORRIDRA_PROGRAMME_PAGES, CORRIDRA_DELIVERY_ENABLED, CORRIDRA_CUSTOMER_DELIVERY_ENABLED are "true"; CORRIDRA_REAL_OUTREACH and _MODE are encrypted (treat as test mode until the owner says "live"); others not read (list truncated). Keep every existing flag check as the source has it; never remove or invert one.
Q7 no change in Lane 3: the shell plan keeps the inbox page gate (TEAM_DESK_V41 is "true" in production).
Q8 programme cancellation: no stored state; recorded as an owner gap; no Cancelled filter.
Guardian diffs: Lane 3 may make these additive edits itself: the 'programme.desk.read': ['owner','admin'] row in packages/domain/src/index.ts, wiring staffProgrammeDesk in apps/web/lib/foundations.ts (Lane 2 also edits this file: additive lines only, merge both), registering ws-lane3 in apps/web/lib/i18n/messages.ts. Installer choices go in after Lane 2 PR2 merges (Lane 2 owns those files until then).
Shell requests (section word delegations, reservedOperatorSegments, deskOwnPages, operatorReturnTo, inboxTabIds services and links): the Guardian forwards them to the shell lane; Lane 3 PR1 ships the Inbox tabs reachable by ?tab= until the shell adds inboxTabIds.
Order: PR1 Inbox tabs, PR2 Delegations + ADR-095, PR3 Network pages, PR4 rows 30, 26 and the row 27 fix, each on branch claude/option-d-network after the previous merges (branch cap).
