# Lane 2 build plan: Today, assignment, mission room (Option D rows 8, 9, 10, 12, 14, 17)

STAMP: auth-35961e6a8215 (verified with `node scripts/authority.mjs stamp` on main 878f889, 29 Nov 2026)

Author: corridra-architect. Sources read: the Authority Brief and G76 decisions; IMPLEMENTATION.md sections 3, 4 (S01-S03), 5, 6; INVENTORY.csv rows S01-01..S03h-01; the listed requirements (V3-02-053, V3-03-003, V3-03-005, V3-03-011, V3-05-007, V3-05-008, V3-05-026, V3-06-014, V3-07-022, V3-09-003, V3-09-091); the code anchors named below. Every path below was found with ls/grep on 878f889. Draft ADR: /tmp/claude-0/-home-user-corridra/f33278a5-7b14-5965-b66f-37801d87fb38/scratchpad/adr-0094-draft.md.

## Evidence that shapes the plan (re-checked anchors)

- `app.mission.owner_id`, `next_action`, `due_at` are NOT NULL (packages/db/migrations/0007_mission_core.sql). Real intake sets owner = intake configuration owner, next action "Review submitted brief", due now()+1 day (packages/db/customer-real-intake-owner-migrations/0001_real_intake_owner.sql). "Unassigned" therefore cannot mean NULL; it means "not an eligible owner" or "intake placeholder never reassigned".
- Eligible owners: `app.mission_owners(t)` (owner, admin, operator; membership not revoked; principal not disabled; real-use version in customer-real-use-migrations/0003). `app.guard_mission` refuses any UPDATE whose owner is not in that set.
- Only assignment path: `MissionService.command` action `assign` (packages/missions/src/index.ts lines 309-458), `missions.manage` (owner, admin, operator), rewrites owner, next action, due, market and target profile together, idempotent by `commandId`, expected `version`; history in `app.mission_command` (no CHECK on `action`).
- Queue filters: `queueFilters` = owner, stage, route, job, plus filter all/open/overdue/stale (packages/missions/src/index.ts line 20; route apps/web/app/api/workspace/[action]/route.ts line 163). No unassigned, kind or updated-date filter. `overdue` includes ON_HOLD.
- Today already reads `/api/workspace/missions?view=today` (three reads), `/api/team-control/today` (`packages/auth/src/team-today.ts`, with `unavailable`), meetings, and the fresh-MFA queues (apps/web/app/operator/today.tsx lines 135-196, 1351-1460).
- Mission room gate: apps/web/app/operator/[section]/[missionId]/page.tsx line 37 (`!uxSwitchOn('CORRIDRA_UX_MISSIONS_V2')` gives notFound). Consumers of the flag: /api/team-work/flags (route line 23) read by today.tsx:326, missions.tsx:735, reply-review.tsx:376, and shell files team-palette.tsx:371 and lib/ux/palette-paths.ts (shell lane, not touched). Tests pinning the gate: tests/integration/staff-parity.test.ts:182, commercial-readiness-contracts.test.ts:237, tests/operator/ux-reply-handoff.spec.ts:159.
- Next step today: `nextStep(status)` in apps/web/app/operator/[section]/[missionId]/mission-labels.ts line 185, one linear step per status. `MissionService.command` allows more than one transition from some stages (ACTIVE to TARGETING or COMMERCIAL_PIPELINE; TARGETING and FOLLOW_UP to COMMERCIAL_PIPELINE; pause; cancel), which matters for V3-03-005 / V3-07-022 (no forced stages).
- Reply: `MissionService.reply` (idempotent by replyId; notice via `app.record_reply_posted`, unique `event_key 'reply:<id>'`; email after commit via apps/web/lib/notify.ts `sendEmail` with idempotency key `notify:REPLY_POSTED:<inbox id>`). Retrying the same replyId re-enters `notifyRecorded` but the provider key is stable, so no second email within the provider's idempotency window.
- Service quote acceptance: `customer.service_request_command` operation `accept` (customer-service-request-migrations/0001 lines ~640-655): only from `quoted`, version and digest must match a recorded view, inserts `service_order_intent` (UNIQUE request_id). `service_request_next` allows no `quoted` after `accepted`; staff `close` from `accepted`/`in_progress`/`delivered` with a customer note (real-use 0003 staff command). Staff authority `customer_private.service_staff_actor()` = owner/admin + fresh MFA.
- Installer: workflow has 24 of 25 allowed inputs (tests/workflow-inputs.test.mjs); new modules must be new `field_modules_action` choices (pattern: `outreach_real_install`, `route_pack_install`), not new inputs.
- Test globs: vitest runs only `tests/integration/**/*.test.ts`; operator Playwright runs `tests/operator/*.spec.ts` (testDir ./tests/operator, shard list in .github/workflows/ci.yml checked by tests/operator-shards.test.mjs); UX runs `tests/ux`. A `tests/operator-lane2/**` folder would run in no suite (open question Q1).

## APPROACH

Three PRs, each releasable alone. PR 1 is presentation plus one thin, persistence-free read route: `/api/team-today` composes the existing canonical reads (mission queue, team-control today counts, meetings, operations dashboard) server side into typed items `{kind, recordId, reference, title, workspaceId, status, ownerDisplay, dueAt, nextAction, reason, flags, allowedActions, href, version}` with a per-source `ok | unavailable(reason)` state, and the Today page gains three views (My work, Team operations, Business overview) chosen by role default and a `?view=` address; the Missions list gains My/All, unassigned (eligible-owner test only), overdue, held and existing filters; the mission room becomes unconditional and its header and one primary next step derive from a single exported transition map. PR 2 adds the new installer module `operator-assignment` (bulk assignment, service targets, next-action versions, placeholder flag, count-only freshness reads) with ADR-094, and wires Team operations and the mission room to it. PR 3 adds the combined reply-and-move and the consented accepted-quote amendment/cancellation (second step of the same installer module, pending Q3). Rejected alternative: a Today "work item" table or materialised task list fed by triggers. It would be a second task database (IMPLEMENTATION.md "Guard against scope creep"), could drift from canonical states and would need its own RLS and back-fill; composing canonical reads with bounded pages costs at most five queries per view and keeps one truth.

## FILES

All rows: single owner corridra-builder. Files outside the brief's ownership list are marked [NEEDS GRANT] and are not to be edited until the Guardian answers Q2/Q3/Q4.

### PR 1 (presentation, no migration)

| path | create or change | why |
| --- | --- | --- |
| apps/web/app/operator/[section]/[missionId]/page.tsx | change | Remove the `CORRIDRA_UX_MISSIONS_V2` condition (keep `section !== 'missions'` and the uuid check); update comment. G76 decision 1. |
| apps/web/app/api/team-work/[action]/route.ts | change | `flags` answers `missionsV2: true` unconditionally (shell palette keeps working unchanged); no other behaviour. |
| apps/web/app/operator/today.tsx | change | View switch (My work / Team operations / Business overview) inside the page, role defaults, `?view=` address, per-source unavailable states; reads `/api/team-today`; keeps existing regions (decision, waiting, this week, code check) as the My work body. |
| apps/web/app/operator/today-desk-parts.tsx | change | Shared row parts for the grouped list (Needs action, Waiting, Upcoming, Review), flag chips, dash-with-reason counts. |
| apps/web/app/operator/operator-entry.tsx | change | Pass role and a valid `view` from the address to TodayPanel; nothing else. |
| apps/web/app/operator/page.tsx | change only if needed | Pass `view` search param through (20 lines today). |
| apps/web/lib/ux/team-today.ts | change | Pure functions: `defaultView(role)`, `viewFromSearch`, `groupItems(items, now)` (Needs action, Waiting, Upcoming, Review), flag words; no fetching. |
| apps/web/lib/ux/team-pin-counts.ts | change only if counts move | Pin counts keep "null means no number". |
| apps/web/lib/ux/mission-status-words.ts | change | Words for flags Overdue, Held, No eligible owner (PR 2 adds Placeholder owner). |
| apps/web/app/api/team-today/route.ts | create | GET only; session + tenant; calls the projection service; `Cache-Control: no-store`; typed errors as team-work route. |
| packages/auth/src/team-today-items.ts | create [CONFIRM: brief says "matching services in packages/auth/src"; Q2] | Projection service: resolves actor via `withTenant(...,'missions.read')`, calls `MissionService.queue` with bounded pages (100), `TeamControl today`, meetings and `operations.dashboard`; builds items; stable sort due, urgency, id; per-source unavailable. No SQL of its own in PR 1. |
| packages/domain/src/missions.ts | change | Export `missionTransitions` (status to allowed actions) and `terminalStatuses`; additive, no change to `missionCommand`. |
| apps/web/app/operator/[section]/[missionId]/mission-labels.ts | change | `nextSteps(status, facts)` from `missionTransitions`: one primary step plus allowed alternatives, disabled reason (role cannot manage; qualification records missing; withdrawal not acknowledged; replies waiting review). Keep `nextStep` as wrapper until callers move. |
| apps/web/app/operator/[section]/[missionId]/mission-page.tsx | change | Header: RQ reference if issued, type, authorised company, route status, accountable owner (with flag), due, stage; one primary next step card; Money/Reports links filtered by mission only where the target page already accepts `?mission=` (verify, else omit). |
| apps/web/app/operator/[section]/[missionId]/mission-title.tsx | change | Short reference in title. |
| apps/web/app/operator/missions.tsx | change | Filters: My/All (owner = me), stage, route, type (job), overdue, held, "no eligible owner" (only once the server filter exists, Q4), updated date (Q4); filter state in the address; per-record result list after bulk actions (PR 2). |
| apps/web/lib/i18n/ws/ws-lane2.ts | create | All new words (English; native review open). |
| tests/integration/operator-lane2-today-items.test.ts | create [path per Q1] | Projection service against the real DB. |
| tests/integration/operator-lane2-today-words.test.ts | create [path per Q1] | Pure functions in team-today.ts and mission-labels.ts. |
| tests/integration/staff-parity.test.ts | change [NEEDS GRANT, test owner] | Line 182 pins the old gate; replace with the unconditional assertion. |
| tests/integration/commercial-readiness-contracts.test.ts | change only if it asserts the room 404s with the switch off [NEEDS GRANT] | Line 237 lists the switch. |
| tests/operator/lane2-today-views.spec.ts, tests/operator/lane2-missions-filters.spec.ts, tests/operator/lane2-mission-room.spec.ts | create [path per Q1] | Browser checks. Shard list in .github/workflows/ci.yml must name them [NEEDS GRANT or Guardian edit]. |
| tests/ux/lane2-today.spec.ts | create [path per Q1] | Widths, axe, zoom, forced colours, against a production build (KI-18). |

### PR 2 (migration and authority)

| path | create or change | why |
| --- | --- | --- |
| docs/adr/0094-team-assignment-targets-freshness-and-quote-amendments.md | create | ADR-094 from the draft (Guardian writes the index row; architect may add it per role rules once approved). |
| docs/adr/README.md | change (index row only) | ADR094 line. |
| packages/db/operator-assignment-migrations/0001_operator_assignment.sql | create | SQL outline below. |
| packages/db/src/operator-assignment-migrate.ts | create | Same shape as packages/db/src/view-as-migrate.ts: schema `operator_assignment_migrations`, hash-checked `applied` table, `migrateOnce`, advisory lock `corridra:migrations`. |
| packages/auth/src/operator-assignment.ts | create | `OperatorAssignmentService`: `bulkAssign`, `setServiceTarget`, `setNextAction`, `history(missionId)`, `flags(ids)`, `todayCounts()`; zod input; maps refusal to `stepUpRequired()` when `app.fresh_mfa()` is false (read first, as packages/missions/src/moves.ts line 98). |
| packages/domain/src/operator-assignment.ts | create | zod schemas `bulkAssignCommand` (commandId, reason 10-500, ownerId, items 1-50 of {missionId, expectedVersion}), `serviceTargetCommand`, `nextActionCommand`; outcome enum. |
| apps/web/app/api/team-assignment/[action]/route.ts | create | POST bulk, target, next-action; GET history, flags. |
| apps/web/lib/foundations.ts | change [NEEDS GRANT] | Construct `OperatorAssignmentService` on the runtime pool. Alternative: construct it inside the new route from existing exported pool accessors if foundations exposes one (verify). |
| packages/auth/src/team-today-items.ts | change | Add placeholder flag and count-only reads from the module; unavailable when not installed. |
| apps/web/app/operator/today.tsx, today-desk-parts.tsx | change | Team operations: assignment exceptions (no eligible owner, placeholder), workload per eligible person, overdue, held, target breaches, bulk assign dialog. |
| apps/web/app/operator/missions.tsx | change | Row selection and Bulk Assign (owner/admin only, shown from the role the server returned), centred Dialog, per-record results. |
| apps/web/app/operator/[section]/[missionId]/mission-page.tsx | change | Overview: Set Commitment (owner/admin), Change Next Action (accountable owner, owner/admin); History tab merges target and next-action versions. |
| apps/web/app/operator/mission-withdrawal-note.tsx | change | Show "withdrawal signal waiting" from the count-only flag before any code; detail and acknowledge keep the fresh check. |
| scripts/install-customer-modules.ts | change | `OPERATOR_ASSIGNMENT_ACTION: z.enum(['unchanged','install'])`; refuse without INSTALL_APPLY=yes; prerequisite real-use modules; add `operator_assignment_migrations` to the schema list (line ~472 list). |
| .github/workflows/install-customer-modules.yml | change | New `field_modules_action` choice `operator_assignment_install` with its description; env mapping `OPERATOR_ASSIGNMENT_ACTION`. No new input. |
| tests/workflow-inputs.test.mjs | change | Mapping case for the new choice; still 24 inputs. |
| scripts/qa/local-install.ts, scripts/operator-browser-server.ts | change | Install the module locally and for operator browser tests. |
| tests/integration/operator-assignment-installer.test.ts | create | Install twice (idempotent), hash mismatch refused, prerequisite refusal, no existing row changed. |
| tests/integration/operator-assignment-bulk.test.ts | create | RLS and authority (below). |
| tests/integration/operator-assignment-targets.test.ts | create | Target and next-action versions, within-commitment trigger. |
| tests/integration/operator-assignment-freshness.test.ts | create | Count-only reads, fresh check kept on bodies. |
| tests/operator/lane2-team-operations.spec.ts | create [path per Q1] | Bulk assign through the browser with step-up and stale item. |

### PR 3 (rows 14 and 17)

| path | create or change | why |
| --- | --- | --- |
| packages/missions/src/index.ts | change [NEEDS GRANT, Q3] | Atomic form: `replyAndMove(ctx, {missionId, replyId, body, command})` in one `withTenant`, notice after commit. Without the grant: fallback sequence in the route. |
| apps/web/app/api/team-work/[action]/route.ts | change | POST `reply-and-move`. |
| apps/web/app/operator/mission-replies.tsx, apps/web/app/operator/[section]/[missionId]/mission-page.tsx (ReplyForm use) | change | "Send and move to <stage>" as an explicit second submit, only when allowed; keeps text and both keys through step-up (`sendWithStepUp`); exact partial result. |
| packages/db/operator-assignment-migrations/0002_accepted_quote_amendment.sql (or a new module folder, Q3) | create | SQL outline below. |
| packages/auth/src/accepted-quote-amendments.ts | create | Staff propose/withdraw; customer view/accept/decline; reads. |
| packages/domain/src/commercial-arrangements.ts | change | zod `quoteAmendmentProposal` reusing the existing component and currency shapes (no second money schema). |
| apps/web/app/operator/mission-quotes.tsx | change | Quotes tab: accepted service quote card with "Propose Change" and "Propose Cancellation" (owner/admin, fresh check), proposal status, history. |
| apps/web/app/account/service-requests/[workspaceId]/[requestId]/page.tsx and its client parts | change [NEEDS GRANT: customer lane, Q3] | Customer sees the proposal, reviews the whole of it (recorded view), Accept or Decline. |
| apps/web/app/api/customer-service-requests/route.ts | change [NEEDS GRANT, Q3] | Customer operations `amendment-view`, `amendment-accept`, `amendment-decline` calling the new SQL function. |
| apps/web/app/operator/customer-service-requests.tsx | change only to show amendment state [NEEDS GRANT, Q3] | Staff service request list must not offer `close` where the trigger will refuse. |
| scripts/install-customer-modules.ts, workflow, tests/workflow-inputs.test.mjs, scripts/qa/local-install.ts, scripts/operator-browser-server.ts | change | Choice `quote_amendment_install` (or step 2 of `operator_assignment_install`, Q3). |
| tests/integration/operator-assignment-reply-move.test.ts | create | Row 14. |
| tests/integration/operator-assignment-quote-amendment.test.ts | create | Row 17. |
| tests/operator/lane2-reply-move.spec.ts, tests/operator/lane2-quote-amendment.spec.ts | create [path per Q1] | Browser flows incl. customer side. |

## REUSE

| existing service or component | path |
| --- | --- |
| Mission queue, one mission, command, reply | packages/missions/src/index.ts (`MissionService.queue`, `.mission`, `.command`, `.reply`) |
| Eligible owners | `app.mission_owners(t)` (0007; real-use 0003) |
| Team Today counts with `unavailable` | packages/auth/src/team-today.ts via /api/team-control/today |
| Operations dashboard (stage conversion, filters) | packages/missions/src/operations.ts `dashboard` via /api/workspace/operations-dashboard |
| Meetings and follow-ups | /api/workspace/meetings (packages/missions/src/meetings.ts) |
| Withdrawal signal | `app.mission_request_withdrawal` (customer-request-withdrawal-migrations/0002) and apps/web/app/operator/mission-withdrawal-note.tsx |
| Fresh check | `app.fresh_mfa()` (0001_identity_tenancy.sql), `stepUpRequired()` (packages/domain/src/index.ts line 44), `withStepUp`/`sendWithStepUp` (apps/web/lib/ux/step-up.ts) |
| Event, audit, outbox | `app.record_mission()` trigger (0007), `app.record_change()` (used by customer-move-migrations/0001 line 132), `app.reject_rewrite()` |
| Tenant transaction and role | `withTenant` (packages/db) |
| Real-use RLS pattern | policies `real_use_add` / `real_use_read` (customer-real-use-migrations/0002 lines 280-282) |
| Service quote rules | `customer_private.service_quote_complete`, `service_quote_digest`, `service_quote_totals`, `service_quote_view`, `service_staff_actor` (customer-service-request-migrations/0001, real-use 0003) |
| Reply notice and email idempotency | `app.record_reply_posted` (commercial-readiness 0009), apps/web/lib/notify.ts |
| UI kit | components/ux: dialog.tsx, status-chip.tsx, segmented-filter.tsx, row-list.tsx, empty-state.tsx, feedback.tsx, step-up-dialog.tsx, reverify-line.tsx, show-more.tsx, date-time-input.tsx, pickers.tsx; components/mr/stage-bar |
| Installer pattern | packages/db/src/view-as-migrate.ts, packages/db/src/migration-run.ts (`migrateOnce`), `outreach_real_install` choice wiring |

## SQL outline: packages/db/operator-assignment-migrations/0001_operator_assignment.sql (PR 2)

Header comment: ADR-094 D1-D4; additive only; no existing row, policy or function body changed; rollback = revert app (module inert) or a reviewed forward migration dropping the two triggers.

1. Prerequisite guard (DO block, as move records 0001): `app.mission`, `app.mission_command`, `app.mission_owners(uuid)`, `app.member_role(uuid)`, `app.can_access(uuid,text,text)`, `app.fresh_mfa()`, `app.actor_id()`, `app.real_use_allowed(uuid)`, `app.tenant_processing_purpose(uuid)`, `app.reject_rewrite()`, `app.record_change()`, `customer_private.real_use_configuration`. Refuse with "Install the real-use modules first".
2. Tables (all `tenant_id uuid NOT NULL`, FK `(tenant_id, mission_id)` to `app.mission(tenant_id,id)`, `created_at timestamptz DEFAULT clock_timestamp()`, `ENABLE ROW LEVEL SECURITY`, `BEFORE UPDATE OR DELETE ... app.reject_rewrite()`, `AFTER INSERT ... app.record_change()`):
   - `app.mission_assignment_batch(id uuid PK, tenant_id, actor_id uuid NOT NULL REFERENCES identity.principal, command_id uuid NOT NULL, input_hash text CHECK sha256 hex, new_owner_id uuid NOT NULL REFERENCES identity.principal, reason text CHECK length 10-500, item_count int CHECK 1-50, UNIQUE(actor_id, command_id))`.
   - `app.mission_assignment_result(batch_id uuid FK, tenant_id, mission_id uuid, position int, expected_version int, outcome text CHECK IN ('ASSIGNED','STALE','CLOSED','UNCHANGED','NOT_FOUND'), previous_owner_id uuid NULL, resulting_version int NULL, PRIMARY KEY(batch_id, position), CHECK((outcome='ASSIGNED') = (resulting_version IS NOT NULL)))`. NOT_FOUND rows carry no FK to mission (mission_id kept as given only if it exists in the tenant; otherwise stored as NULL with outcome NOT_FOUND to avoid probing other tenants).
   - `app.mission_service_target(tenant_id, mission_id, version int CHECK >0, target_at timestamptz NOT NULL, reason text 10-500, set_by uuid, command_id uuid, UNIQUE(tenant_id, mission_id, version), UNIQUE(set_by, command_id))`.
   - `app.mission_next_action_version(tenant_id, mission_id, mission_version int, next_action text 3-300, due_at timestamptz, reason text 3-500, set_by uuid, command_id uuid, UNIQUE(tenant_id, mission_id, mission_version), UNIQUE(set_by, command_id))`.
3. RLS: SELECT for `app.can_access(tenant_id,'INTERNAL',app.tenant_processing_purpose(tenant_id)) AND app.member_role(tenant_id) IS NOT NULL` (viewer included, as `missions.read`); no INSERT/UPDATE/DELETE policy for `corridra_runtime` (writes only through the functions below). GRANT SELECT to corridra_runtime; REVOKE ALL from PUBLIC, corridra_auth.
4. Functions (SECURITY DEFINER, `SET search_path=pg_catalog`, REVOKE from PUBLIC/corridra_auth, GRANT EXECUTE to corridra_runtime; each checks `t = current_setting('corridra.tenant_id')`, `app.actor_id()` not null, `app.can_access`, `app.real_use_allowed(t) OR tenant synthetic`):
   - `app.bulk_assign_missions(command uuid, new_owner uuid, reason text, items jsonb) RETURNS jsonb`: role owner/admin and `app.fresh_mfa()` else 42501 'Owner or admin with a fresh authenticator check required'; idempotency on (actor, command) with input hash; `new_owner` in `app.mission_owners(t)`; items array 1-50, distinct mission ids; per item a `BEGIN ... EXCEPTION WHEN ... END` subtransaction: `SELECT ... FOR UPDATE`, decide outcome, on ASSIGNED `UPDATE app.mission SET owner_id=new_owner, version=version+1, reason=reason` (next_action and due_at unchanged; `guard_mission` and `record_mission` fire), INSERT `app.mission_command(id=gen_random_uuid(), action='bulk_assign', details={batchId, previousOwnerId, newOwnerId}, input_hash, resulting_version)`; insert result row. Returns `{batchId, results:[{missionId, outcome, version}]}`.
   - `app.set_mission_service_target(command uuid, mission uuid, expected_target_version int, target_at timestamptz, reason text) RETURNS jsonb`: owner/admin; mission non-terminal; `expected_target_version` = current max (0 when none) else 'Commitment changed. Refresh before continuing.'; target_at > now() and <= now()+366 days; INSERT target row; also INSERT `app.mission_command` (action 'service_target', resulting_version = mission version unchanged; details {targetVersion, targetAt}). Does not touch app.mission.
   - `app.set_mission_next_action(command uuid, mission uuid, expected_version int, next_action text, due_at timestamptz, reason text) RETURNS jsonb`: actor is `app.mission.owner_id` or role owner/admin, and role in owner/admin/operator; non-terminal; version match; UPDATE app.mission next_action, due_at, reason, version+1; INSERT next-action version row and `app.mission_command` (action 'next_action').
   - `app.mission_assignment_flags(t uuid, ids uuid[]) RETURNS TABLE(mission_id uuid, eligible_owner boolean, intake_placeholder boolean, held boolean, target_at timestamptz, target_breached boolean)`: `cardinality(ids) <= 100`; only missions the caller can read; placeholder = owner_id equals the intake owner that was effective when the mission was created (newest `customer_private.real_intake_owner_version` row with `created_at <= mission.created_at`, else `real_use_configuration.owner_id`; sample tenants: `app.intake_destination.owner_id`) AND no `app.mission_command` with action IN ('assign','bulk_assign'). Definition subject to Q5. Returns booleans only.
   - `app.operator_today_counts(t uuid) RETURNS jsonb`: `{erasureOpen: int|null, problemReportsOpen: int|null, withdrawalSignals: [missionId...] | null}`; erasure and problem counts only for owner/admin, null with reason `not_installed` when `to_regclass` of the module table is null (dynamic `EXECUTE format(... %I ...)` only over constant identifiers); withdrawal mission ids only for owner/admin/operator, only unacknowledged signals on missions the caller can read. No fresh check by design (ADR-094 D4). Never reads bodies.
5. Trigger `mission_due_within_target BEFORE UPDATE ON app.mission` (new function `app.guard_mission_due_within_target()`): if `NEW.due_at IS DISTINCT FROM OLD.due_at` and a target row exists and `NEW.due_at > newest target_at` then raise 23514 'The due date is after the commitment. Ask an owner or admin to change the commitment.'. Fires after `mission_guard` by name order; does not replace it.
6. Events: `app.record_change()` on the four tables (ids, versions, no words); `app.record_mission()` already fires per changed mission. No outbox consumer change.

Freshness: only bulk assign calls `app.fresh_mfa()`; nothing alters the five-minute definition.

## SQL outline: accepted quote amendment (PR 3, file location per Q3)

1. Prerequisites: `customer_private.service_request`, `service_quote`, `service_order_intent`, `service_request_event`, `service_staff_actor()`, `service_quote_complete`, `service_quote_digest`, `customer.actor_id()`, `app.reject_rewrite()`.
2. Tables in `customer_private` (REVOKE ALL from PUBLIC, corridra_runtime, corridra_auth; RLS on; append-only):
   - `service_quote_amendment(id, request_id FK, order_intent_id FK service_order_intent, version int per request, kind text CHECK IN ('AMEND','CANCEL'), currency FK app.currency NULL for CANCEL, scope, exclusions text[], assumptions text[], delivery_terms, payment_terms, valid_until (<=90 days), customer_note text, reason text 10-500, staff_actor, staff_tenant_id, command_id, UNIQUE(request_id, version), UNIQUE(staff_actor, command_id), CHECK kind-specific columns)`.
   - `service_quote_amendment_component` (same columns and CHECKs as `service_quote_component`: exact `amount_minor bigint`, kinds, treatment).
   - `service_quote_amendment_view(amendment_id, principal_id, digest, created_at)`.
   - `service_quote_amendment_decision(amendment_id UNIQUE, decision CHECK IN ('ACCEPTED','DECLINED'), customer_actor, digest, currency, fixed_total_minor, estimated_total_minor, command_id, UNIQUE(customer_actor, command_id))`.
   - `service_quote_amendment_withdrawal(amendment_id UNIQUE, staff_actor, reason, command_id)`.
3. Functions:
   - `app.service_quote_amendment_command(command uuid, operation text IN ('propose_amend','propose_cancel','withdraw'), input jsonb)`: actor = `customer_private.service_staff_actor()` (owner/admin, fresh MFA, unchanged); request status now `accepted` or `in_progress`; expected latest amendment version; one open proposal; AMEND completeness mirrors the quote rules (priced service fee included, tax line, 1-12 exclusions and assumptions, components 1-12, exact whole minor units); idempotent per (actor, command).
   - `customer.service_quote_amendment_command(command uuid, operation text IN ('view','accept','decline'), input jsonb)`: actor = `customer.actor_id()` with the same workspace membership checks the request view uses; `view` records digest; `accept`/`decline` require version and digest equal to a recorded view; writes the decision with exact totals (from a `service_quote_amendment_totals` mirror of `service_quote_totals`); idempotent per (customer, command).
   - `app.service_quote_amendment_list(request uuid)` and `customer.service_quote_amendment_list(target uuid, request uuid)`: history reads.
   - `app.mission_service_quotes(t uuid, mission uuid)`: staff read of service requests whose `context_kind='request'` points at an owned request of this mission (via `customer_private.owned_request.mission_id`), status and latest amendment state, for the Quotes tab.
4. Trigger `service_close_needs_consent BEFORE INSERT ON customer_private.service_request_event`: when `NEW.kind='closed'` and the previous `status_after` is `accepted` or `in_progress`, require an ACCEPTED CANCEL decision for that request, else 23514 'The customer has not agreed to cancel this accepted quote.'. Delivered-to-closed unchanged.
5. Effective terms read: `customer_private.service_effective_terms(request)` = latest ACCEPTED AMEND else the original order intent; used only by the views. No change to `service_order_intent`, `service_request_next` or event CHECKs.

## API contracts

All routes: Node runtime, `dynamic='force-dynamic'`, `Cache-Control: no-store`, `X-Corridra-Request-ID`, session required (401 'Sign in to continue'), zod parse (400 'Check the request'), 42501 to 403 with a plain reason, step-up refusal 401 `{code:'STEP_UP_REQUIRED'}`, body size cap 16 KB, errors without SQL or ids of other tenants.

- `GET /api/team-today?tenant=<uuid>&view=my|team|business&scope=mine|all&window=7|30&after=<cursor>` (PR 1) returns `{view, role, generatedAt, sources: {missions|counts|meetings|operations|queues: {state:'ok'} | {state:'unavailable', reason:'role'|'not_installed'|'needs_code'|'failed'}}, groups: {needsAction, waiting, upcoming, review}: Item[], counts: {key: {n:number}|{n:null, reason}}, nextCursor|null}`. Item = `{kind:'mission'|'meeting'|'followup'|'queue', recordId, reference|null, title, workspaceId, status, ownerDisplay|null, dueAt|null, nextAction|null, reason, flags:{overdue, held, unassigned, placeholder|null, targetBreached|null}, allowedActions:string[], href, version|null}`. Business view for viewer returns `sources.operations = unavailable(role)` and no money.
- `POST /api/team-assignment/bulk` `{tenant, commandId, reason, ownerId, items:[{missionId, expectedVersion}]}` returns 200 `{batchId, results:[{missionId, outcome, version|null}]}` (a partial result is 200 with per-item outcomes).
- `POST /api/team-assignment/target` `{tenant, commandId, missionId, expectedTargetVersion, targetAt, reason}` returns `{targetVersion, targetAt}`; 409 on stale version with current value.
- `POST /api/team-assignment/next-action` `{tenant, commandId, missionId, expectedVersion, nextAction, dueAt, reason}` returns `{version}`; 409 stale with the current record; 422 when after the commitment.
- `GET /api/team-assignment/history?tenant=&mission=` returns `{targets:[...], nextActions:[...], assignments:[{batchId, actor, at, previousOwner, newOwner, reason}]}`.
- `GET /api/team-assignment/flags?tenant=&ids=<uuid,...≤100>` returns `{flags:[...], counts:{...}}` (or folded into team-today).
- `POST /api/team-work/reply-and-move` (PR 3) `{tenant, missionId, replyId, body, command:{commandId, version, action, reason, ownerId, nextAction, dueAt, marketCode, targetProfile}}` returns `{reply:{state:'recorded', id, notice:'sent'|'not_sent'|'off'|'none'}, move:{state:'applied', version} | {state:'not_applied', reason, current:{version, status}}}`. Atomic form: either both or 409 with neither.
- Staff amendment: `POST /api/workspace/customer-service-requests` is NOT reused (not owned); new action `quote-amendment` on `/api/team-work/[action]` `{tenant, commandId, operation, input}`.
- Customer amendment: operations added to `/api/customer-service-requests` (Q3) `{commandId, operation:'amendment-view'|'amendment-accept'|'amendment-decline', workspaceId, requestId, amendmentVersion, digest}`.

## BLAST RADIUS

- auth: PR 1 none (no new check; the mission room adds no authority, it was already reachable in production with the switch true). PR 2 one new fresh-check use (bulk assign) through the existing `app.fresh_mfa()`; no change to sessions, roles or the five-minute rule. PR 3 reuses `service_staff_actor()` (owner/admin, fresh) and `customer.actor_id()`. Rollback: revert the app; functions without callers are inert.
- RLS: PR 2 four new tables, read for any staff member who can read the tenant's missions (same as `app.mission_command`), no runtime write policy. PR 3 five `customer_private` tables with no runtime grants. No existing policy replaced. Tenants affected: only those whose staff call the new functions; sample and real tenants both, purpose-checked by `app.tenant_processing_purpose`. Rollback: tables remain, unread.
- roles: no new role or permission key (Guardian decisions 2 and 3). Operators lose nothing; they gain "change next action" on missions they own, which they could already do (and more) with `assign`.
- money: PR 1 Business overview only displays existing authorised reads; no new figure, per-currency separation kept, viewer sees none. PR 3 amendment amounts are exact minor units in a supported currency, copied into the consent record; no payment, invoice or ledger change; `service_order_intent` untouched. Rollback: decisions remain as history.
- events: new tables emit `record_change` events (ids and versions only); each changed mission emits the existing `mission.update` event, audit row and outbox row. Bulk of 50 = up to 50 mission events plus 51 record events in one commit; the outbox delivery rate is unchanged.
- migrations: one new installer module (two files), additive, hash-checked, run through `install-customer-modules` with `INSTALL_APPLY=yes`, test install in CI and local; production install on the owner's word. Two new refusal triggers: D3 due within commitment (only when a target exists; none exists at install), D6 close needs consent (affects staff `close` of accepted or in-progress service requests from install on). Rollback for those two: a reviewed forward migration that drops the trigger.
- privacy: count-only reads return integers and mission ids already visible to the caller; placeholder test returns booleans and never the intake owner identity; no customer personal data in events or logs; reply-and-move logs ids only.

## ADR

/tmp/claude-0/-home-user-corridra/f33278a5-7b14-5965-b66f-37801d87fb38/scratchpad/adr-0094-draft.md (to become docs/adr/0094-team-assignment-targets-freshness-and-quote-amendments.md in PR 2, with its README index row). Number 0094 confirmed free on 878f889 (last is 0093; no 0094/0095 in any ref). It covers D1 row 8, D2 row 9, D3 row 10, D4 row 12, D5 row 14, D6 row 17. PR 1 needs no ADR of its own: removing the switch is G76 decision 1 under the owner's "no switch" exception already recorded in docs/agents/ui-direction.md.

## TEST PLAN

Suites: unit = pure functions run in vitest under tests/integration (no DB); integration/RLS = real Postgres via `pnpm db:local`; e2e = tests/browser; operator = tests/operator; ux = tests/ux against a production build. Each new test must fail on 878f889 (the "fails on old code" column says why).

### PR 1

| acceptance check | test file and case | kind | fails on old code because |
| --- | --- | --- | --- |
| S03 room reachable with the switch unset or "false" | lane2-mission-room.spec.ts "opens /operator/missions/<id> with CORRIDRA_UX_MISSIONS_V2 unset" | positive, operator | page.tsx notFound() |
| Room still 404 for other sections and bad ids; signed-out redirect keeps workspace and reply | same file "unknown section and malformed id answer not found"; "signed out goes to sign-in with next" | denial, recovery | (guards the kept checks) |
| Flags answer missionsV2 true | operator-lane2-today-words.test.ts "flags route returns missionsV2 true without the switch" (route handler import) | unit | returns false when unset |
| Role defaults: operator My work, owner/admin Team operations, reviewer Review, viewer read-only | operator-lane2-today-words.test.ts "defaultView per role"; lane2-today-views.spec.ts per role | unit, operator | functions do not exist |
| My work = my assignments by default, All only on request | operator-lane2-today-items.test.ts "scope mine returns only missions owned by the actor; all returns every readable mission" | integration | no projection |
| Unassigned and overdue are independent flags; no due date means no late claim; held separate | today-items "a late mission with a revoked owner has overdue and unassigned; an on-hold late mission has overdue and held; a meeting without a time has no late flag" | integration | no flags |
| Unavailable count is a dash with reason, never 0 | today-items "meetings source failure returns unavailable(failed) and counts.n null"; lane2-today-views "dash and reason shown" | integration, operator, denial | team-today returns 0 plus a list |
| Counts equal visible query scope and pagination | today-items "counts equal queue total for the same filter; page bounded at 100 with cursor" | integration | n/a |
| Viewer gets no financial summary | today-items "viewer business view: operations unavailable(role), no money keys" | denial | n/a |
| Business view per-currency separation, no invented metric | today-items "operations dashboard values passed through unchanged; currencies never summed" | integration | n/a |
| Missions filters server side, address-kept, deep link | lane2-missions-filters.spec.ts "My missions filter sets owner=me and survives reload and back"; "overdue + stage + route combine; count matches rows" | operator | My filter absent |
| Next step derived from allowed transitions; alternatives shown; disabled reason | today-words "ACTIVE offers Start Targeting primary and Move to Pipeline alternative"; "viewer sees disabled reason"; integration parity test "every missionTransitions pair is accepted by MissionService.command and every other pair refused" | unit, integration | nextSteps missing |
| Header shows reference, type, company, route status, owner, due, stage | lane2-mission-room.spec.ts "header facts" | operator | reference missing in header |
| Old addresses and per-role union | lane2-mission-room.spec.ts "#workspace-missions and /operator/missions keep working per role" | operator, recovery | (guard) |
| No-AI fallback | lane2-today-views "Today renders with no AI provider configured" | operator | (guard) |
| UX: 320-1920, keyboard, axe, 200% zoom, forced colours, reduced motion | tests/ux/lane2-today.spec.ts, one case per width set and per mode for S01 views, S02 and each S03 tab | ux | new views absent |

### PR 2

| acceptance check | test file and case | kind |
| --- | --- | --- |
| Owner/admin bulk assign with fresh check: all eligible items assigned, next action and due unchanged, history rows | operator-assignment-bulk.test.ts "owner assigns three missions; each version +1; mission_command bulk_assign; events and audit written" | integration positive |
| Operator, reviewer, viewer refused; no self-claim path exists | "operator gets 42501 and nothing is written"; "no function lets an operator assign to self except the existing assign command" | RLS denial |
| Stale fresh check refused, then retried after step-up with the same command id | "without fresh MFA 42501, with fresh MFA same commandId succeeds once" + lane2-team-operations.spec.ts "step-up keeps selection and reason, retries once" | denial, recovery |
| Per-record result: one stale, one closed, one unchanged, one other tenant | "mixed batch returns STALE, CLOSED, UNCHANGED, NOT_FOUND and ASSIGNED; other rows unaffected" | integration |
| Expected-version race | "two concurrent batches on one mission: one ASSIGNED, the other STALE" (two pool clients) | integration race |
| Idempotent retry; key reuse with other input refused | "same command same input returns recorded result; same command other input 409" | recovery |
| New owner must be eligible; role revocation mid-flow | "revoked new owner refused"; "actor demoted from admin to operator between read and command is refused" | denial |
| Tenant isolation | "batch rows of tenant A invisible to tenant B; item id from tenant B returns NOT_FOUND without detail" | RLS |
| Append-only | "UPDATE/DELETE on batch, result, target, next-action rows refused" | RLS |
| Service target owner/admin only, versioned, stale refused | operator-assignment-targets.test.ts "admin sets v1 then v2; operator refused; stale expected version 409" | integration |
| Next action by accountable operator; other operator refused; within commitment | "owner-operator changes next action; another operator refused; due after target refused by trigger even through the assign command; no target means no refusal" | integration, denial |
| Row 8 placeholder flag | "fresh real intake mission is placeholder; after assign it is not; revoked owner gives eligible_owner false" | integration |
| Row 12 count-only reads without fresh check; bodies still need it | operator-assignment-freshness.test.ts "counts readable without fresh MFA; erasure queue items and app.mission_request_withdrawal still refuse without it; reviewer gets null erasure count; module absent gives not_installed" | integration, denial |
| `app.fresh_mfa()` unchanged | freshness test "function definition hash equals the 0001 text" | integration |
| Installer | operator-assignment-installer.test.ts "installs once, second run no-op, edited file refused by hash, refuses without real-use modules, changes no existing row" | integration |
| Workflow inputs | tests/workflow-inputs.test.mjs "operator_assignment_install maps to OPERATOR_ASSIGNMENT_ACTION=install; 24 inputs" | docs suite |

### PR 3

| acceptance check | test file and case | kind |
| --- | --- | --- |
| Reply alone never moves stage | operator-assignment-reply-move.test.ts "reply leaves status and version" | integration (guard) |
| Combined action applies both, one notice | "reply-and-move records reply and stage; one inbox row; one email call with key notify:REPLY_POSTED:<id>" | integration positive |
| Disallowed transition or stale version | atomic: "stale version: 409, no reply row, no notice"; fallback: "reply recorded, move not_applied with reason and current version" | denial |
| Retry after timeout or step-up | "same replyId and commandId twice: one reply, one stage change, one email"; lane2-reply-move.spec.ts "MFA expires while typing: text and keys kept, retried once" | recovery |
| Viewer/reviewer cannot use it | "reviewer 403" | denial |
| Accepted quote cannot be closed by staff without consent | operator-assignment-quote-amendment.test.ts "staff close of accepted request refused; delivered request closes as before" | denial |
| Amendment proposal rules | "owner with fresh MFA proposes AMEND; operator refused; stale fresh MFA refused; incomplete quote refused; one open proposal" | integration |
| Customer consent only by the customer | "customer accepts after viewing; accept without view refused; digest mismatch refused; staff call to customer function refused" | integration, denial |
| Exact money | "decision totals equal component sums in minor units; currency kept; original order intent unchanged" | integration |
| Cancellation flow | "customer accepts CANCEL; staff close then succeeds; history shows proposal, decision, close" | integration recovery |
| Customer screen | lane2-quote-amendment.spec.ts "customer sees proposal, reviews, accepts; staff sees accepted state in Quotes tab" | operator |

## PAGE ACCEPTANCE CARD ITEMS (IMPLEMENTATION.md section 6)

One card per S01 (each view), S02, S03a..S03h, each with: page id; URL and tenant-safe test context (QA or sample workspace, never the real-ops workspace for writes); merged and deployed SHA; capabilities retained (list from INVENTORY rows S01-01..04, S02-01..07, S03a-01..S03h-01) and their tests; real role evidence per role (owner, admin, operator, reviewer, viewer) with redacted screenshots; desktop 1440 and phone 390 screenshots; states shown separately: loading, empty, unavailable (dash and reason), denied, needs code, stale conflict; remaining limitations (S01: placeholder flag only after PR 2 install; S02: unassigned/updated filters per Q4; S03d: amendment only after PR 3 install; native language review open; real outreach test mode); owner sign-off Pending. Card specifics:
- S01 My work: groups Needs action/Waiting/Upcoming/Review, mine by default, All on request, window filter, flags distinct.
- S01 Team operations: assignment exceptions, workload per eligible person, overdue, held, target breaches, links to filtered Missions, Inbox, Meetings; Bulk Assign (PR 2) with per-record results.
- S01 Business overview: stage conversion with cohort/date filter and denominator, route readiness, decisions, health; money only from existing authorised reads, separate currencies; unavailable shown as such.
- S02: filters, server sort and pagination, counts after action, individual failures on bulk.
- S03a Overview: header, one primary next step with disabled reason, owner/commitment/next action dialogs (PR 2), withdrawal flag. S03b-h: unchanged capability evidence plus History merge (S03h), Quotes amendment (S03d, PR 3), Replies combined action (S03g, PR 3).

## QUALITY

- clean: one projection service, one transition map in the domain package used by the room and checked against the service; no second queue, task store or permission system; words in one ws-lane2.ts file.
- secure: every route checks session and tenant; SQL decides role and fresh check; parameterised SQL only (dynamic identifiers only from constants in `operator_today_counts`); no runtime write grants on new tables; counts carry no bodies or identities; private cache headers.
- easy to use: the fresh check is asked only for bulk assign (risk: one action changes accountability on up to 50 records; a lighter option would let a stolen session reassign a team's work) and for quote changes (money-adjacent, already required); next action and targets need no code; Today counts stop asking for a code; dialogs keep input through step-up and stale conflicts; phone width 320 supported.
- durable: command ids and expected versions on every write; per-item subtransactions; append-only history; additive migration; retry returns the recorded result; atomic reply-and-move preferred.
- maintainable: ADR-094; tests name behaviour and cover positive, denial and recovery; installer steps documented in the workflow description; small PRs.
- easy to change and scale: bounded batches (50) and pages (100), no N+1 (flags read by id array), no country or tenant forks, new choice in the existing installer, typed API contracts additive to existing ones.
- observable: one structured log line per failed source in the projection (`team_today_source_unavailable`, source name only), per bulk batch outcome counts (`bulk_assign_result`), reply-and-move partial result (`reply_move_partial`); no personal data.
- fast enough: Today view at most five reads in parallel, each bounded; flags in one query over at most 100 ids; bulk assign of 50 in one transaction (target under 2 s on the CI database, measured in the integration test).

## FOCUSED CHECKS FOR THE BUILDER

Run from /home/user/corridra (in the lane's own worktree, never this shared tree):

- `node scripts/authority.mjs stamp` (must print auth-35961e6a8215, else stop)
- `node scripts/check-git-branch-budget.mjs <branch>`
- `pnpm db:local` once, then `pnpm vitest run tests/integration/operator-lane2-today-items.test.ts tests/integration/operator-lane2-today-words.test.ts tests/integration/staff-parity.test.ts` (PR 1)
- `pnpm vitest run tests/integration/operator-assignment-installer.test.ts tests/integration/operator-assignment-bulk.test.ts tests/integration/operator-assignment-targets.test.ts tests/integration/operator-assignment-freshness.test.ts` (PR 2)
- `pnpm vitest run tests/integration/operator-assignment-reply-move.test.ts tests/integration/operator-assignment-quote-amendment.test.ts tests/integration/customer-service-requests.test.ts tests/integration/reply-posted.test.ts` (PR 3)
- `node --test tests/workflow-inputs.test.mjs tests/design-system-guard.test.mjs tests/v4-1-guard.test.mjs tests/vocabulary-guard.test.mjs tests/operator-shards.test.mjs`
- `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome pnpm playwright test --config playwright.operator.config.ts tests/operator/lane2-*.spec.ts`
- `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome pnpm test:ux -- tests/ux/lane2-today.spec.ts` against `pnpm build` output (KI-18)
- Full gate before handback: `node scripts/gate.mjs` over format:check, lint, typecheck, test, build, test:integration, test:e2e, test:ux, test:operator.
- Read `node_modules/next/dist/docs/` (from apps/web) for route handlers and `searchParams` before editing Next code.

## STEPS

1. PR 1a (presentation, no migration): unconditional mission room + flags true + parity test update; transition map in domain and next-step/header in the room; Missions filters that the existing server supports (My/All, stage, route, type, overdue, held via stage=ON_HOLD). Releasable alone.
2. PR 1b (same PR if small, else second): `/api/team-today` projection and the three Today views with per-source unavailable states; UX and acceptance cards. Releasable alone; screenshots to the owner.
3. PR 2: ADR-094 + index row; installer module 0001 and registration; assignment service and routes; Team operations exceptions and Bulk Assign; room dialogs for commitment and next action; History merge; count-only reads wired into Today and the withdrawal note. Test install in CI/local; production install waits for the owner's word; nothing in the app depends on the install (each source reports `not_installed`).
4. PR 3: reply-and-move (atomic form if Q3 granted, fallback otherwise); amendment module step and staff Quotes card; customer consent screen (per Q3). Test install only.
5. After each merge: Guardian records, verify the deployed SHA, page acceptance cards Pending.

Branch budget: one branch per PR, opened sequentially (PR 1 merged before PR 2 branch), never more than one Lane 2 branch at a time.

## OPEN QUESTIONS (for the Guardian or owner, with options)

- Q1 Test paths. `tests/operator-lane2/**` runs in no suite. Options: (a, recommended) grant `tests/operator/lane2-*.spec.ts`, `tests/ux/lane2-*.spec.ts`, `tests/integration/operator-lane2-*.test.ts` and the operator shard list line in .github/workflows/ci.yml; (b) add a new Playwright project for tests/operator-lane2 (more config, more CI time).
- Q2 Ownership of support files: packages/auth/src/team-today-items.ts (new), apps/web/lib/foundations.ts (service construction), tests/integration/staff-parity.test.ts and commercial-readiness-contracts.test.ts (they pin the old gate). packages/db/package.json needs no change (wildcard `./*` export). Options: (a, recommended) grant these narrowly; (b) Guardian applies the small edits itself.
- Q3 Rows 14 and 17 need files outside the list. (i) packages/missions/src/index.ts for an atomic reply-and-move (recommended) versus the fallback two-step with exact partial result; (ii) the customer request screen apps/web/app/account/service-requests/[workspaceId]/[requestId]/page.tsx and apps/web/app/api/customer-service-requests/route.ts (customer lane) so the customer can consent; without them row 17 can build only the staff side and the close-needs-consent trigger, which would block staff close with no customer path, so (recommended) grant or hand the customer part to the customer lane in the same PR window; (iii) amendment SQL in `operator-assignment-migrations/0002` (simplest, one installer choice) versus a new `accepted-quote-amendment-migrations` module (clearer boundary, one more choice). Also confirm that "existing acceptance path" may mean the same customer screen and the same acceptance rules through a new customer function, because the literal `accept` operation cannot accept anything after `accepted` without non-additive changes (rejected in ADR-094).
- Q4 Server-side Missions filters for unassigned (no eligible owner), kind (buying/selling/organising) and updated date need an additive change to `queueFilters` and `MissionService.queue` in packages/missions/src/index.ts. Options: (a, recommended) grant that additive edit; (b) serve those filters from a new read in the assignment module (a second queue: rejected unless (a) is refused); (c) defer them, with an honest "not yet" in the card. Also: how buying/selling/organising maps to records (the brief objective values in `app.submit_mission`, or mission type keys) needs the owner's word; no mapping is invented.
- Q5 Placeholder owner definition (row 8, still open per the brief): proposed "owner equals the intake owner effective at creation and no assign or bulk_assign ever recorded". Alternative: "owner is the intake configuration owner now", which would mark missions the founder took on deliberately. Owner to confirm; the figure itself is read through Team operations as an owner or admin, never hard-coded.
- Q6 Overdue while on hold: keep the existing rule (on-hold missions count as overdue and also show Held), recommended because it keeps queue counts unchanged; or exclude on-hold from Overdue (changes existing `filter=overdue` numbers and needs the queue change in Q4).
- Q7 Row 12 withdrawal flag: owner, admin and operator learn that a customer withdrew before a code check (detail still behind the check). Confirm this is the "scoped safe metadata" the owner approved, or limit it to owner/admin.

## Guardian G76 decisions on Q1-Q7 (29 Nov 2026, final)
Q1 granted: tests/operator/lane2-*.spec.ts, tests/ux/lane2-*.spec.ts, tests/integration/operator-lane2-*.test.ts, and the lane 2 shard line in .github/workflows/ci.yml (only that line; Lane 3 asks the Guardian for its own).
Q2 granted: packages/auth/src/team-today-items.ts (new), apps/web/lib/foundations.ts (construct the new service only), tests/integration/staff-parity.test.ts and commercial-readiness-contracts.test.ts (update the pinned switch check only).
Q3 (i) granted: packages/missions/src/index.ts for the atomic reply-and-move (Lane 2 owns it). (ii) granted: apps/web/app/account/service-requests/[workspaceId]/[requestId]/page.tsx and apps/web/app/api/customer-service-requests/route.ts (customer consent UI and route only; no other customer change). (iii) amendment SQL is 0002 in the same operator-assignment module. (iv) confirmed: same customer screen and same acceptance rules through a new customer function; the customer must view and accept the exact version and digest; staff never record consent.
Q4 granted: additive change to queueFilters in packages/missions. Kind filter uses only an existing persisted mission type/purpose field; if none maps cleanly to buying/selling/organising, ship no kind filter and report it (no invented mapping).
Q5 accepted: placeholder owner = the intake owner that applied at creation, with no assign or bulk-assign ever recorded. Read the 14/15 figure only through Team operations as owner/admin; never hardcode.
Q6 accepted: on-hold missions keep counting as overdue; add a separate Held flag.
Q7 accepted with a limit: operators assigned to the mission see only a boolean "withdrawal requested" flag before the fresh check; the detail stays behind the five-minute check.
Order: PR1 (presentation) first, then PR2 (migration and authority), then PR3 (rows 14 and 17), each on branch claude/option-d-today after the previous PR merges (branch cap).
