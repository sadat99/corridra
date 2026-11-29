# Skipped request stages ("Visit · not needed"): ADR-0097 draft and build plan

Architect stage, 29 Nov 2026. Read only; nothing written in the repository. Sources read at origin/main dc1894dc and
origin/claude/home-v44 cee42dca.

STAMP: auth-35961e6a8215 (matches `node scripts/authority.mjs stamp` on the clean origin/main clone
scratchpad/main; the shared checkout /home/user/corridra is on claude/option-d-today with uncommitted docs edits and stamps
auth-ddc13428d5ea, which is that lane's working tree, not main).

---------------------------------------------------------------------------------------------------------------------------

## Part 1. ADR draft (to be written by the builder as `docs/adr/0097-request-stage-not-needed-record.md`, with its index row)

# ADR-097: A staff record that a request stage is not needed

Status: Proposed 29 Nov 2026. Owner direction, first hand to G77 on 29 Nov 2026 (scratchpad/v18-owner-rulings.md,
option 2 of four, all ticked): "Show 'not needed' stages": show "Visit · not needed" as in the canvas. Needs a new server
record of skipped stages first (server work). Until that record exists the page shows "Not tracked yet". The record is a
separate PR (architect, migration, installer). Standing approval relayed by the conductor: "full pre-approval for everthing
iincluding necessary migration" (building and the installer step only; the production install runs only on the owner's word).
Amends ADR-071 forward for the request Room only. Nothing here is built or installed.

## Context

The Road (ADR-071) draws six stages from the mission status a customer may read. Define, Find, Visit and Follow through
follow the marker by position; Compare and Decide follow records and otherwise say "Not tracked yet". The v18 canvas shows a
stage "Visit · not needed". The binding Room row of `docs/agents/ui-direction.md` says a stage with no record is "Not tracked
yet", never Done or Later, so "not needed" may only be drawn from a record a person made. No such record exists today:
`app.mission_command` holds status moves only, has no immutability trigger, and every write there needs the whole mission
command (owner, next action, market, version bump).

Observed while planning (not changed by this ADR): a mission may go from ACTIVE or TARGETING straight to
COMMERCIAL_PIPELINE (`packages/missions/src/index.ts`), so the Road draws Visit as Done by position though no visit stage
was ever entered. This record gives the team a truthful way to say "not needed" for that case; whether Visit should stop
being drawn Done without a MEETINGS move is an owner question (Open question Q6).

## Decision

1. **What is recorded.** One append-only table `app.mission_stage_mark` in the staff workspace (tenant) that owns the mission:
   id, tenant_id, mission_id, stage, state (`not_needed` or `needed`), version (sequential per tenant, mission and stage),
   reason (10 to 500 characters, staff only), created_by (the acting principal), created_at (server time). The newest
   version per stage decides. Undo is a new `needed` row, never an update or delete (`app.reject_rewrite`).
2. **Which stages.** Visit only (`CHECK(stage='visit')`). Define, Find and Follow through follow the marker; Compare and
   Decide follow their own records and a "not needed" there would contradict ADR-071's record rule. Adding a stage later is
   a new reviewed forward migration and an ADR amendment.
3. **Who may write.** Owner, admin or operator of the staff workspace (the existing `missions.manage` set), with a fresh
   authenticator check, through RLS insert policies of the same shape as `app.route_pack_content` (sample pair plus the
   real-use pair, `created_by=app.actor_id()`). Reviewers and viewers read only. No customer write path exists.
4. **When it is refused (truth guards, in a BEFORE INSERT trigger, under a per-mission advisory lock).** A `not_needed`
   mark is refused when the mission status is MEETINGS, CANCELLED, or when the mission has ever taken the `meetings`
   command (a row in `app.mission_command` with action `meetings`): a stage that happened is never "not needed". A `needed`
   (undo) row is refused when the current state is not `not_needed`. The version must be the next one (expected-version
   check), and an idempotency key (`command_id uuid UNIQUE` plus an input digest) makes a retry return the first result.
5. **Events and audit.** The existing `app.record_change()` trigger writes one `app.domain_event`, one `app.audit_event` and
   the outbox rows in the same transaction. Its payload carries the row id and version only; the reason never enters an
   event, the audit trail, a log or the outbox.
6. **What the customer reads.** One new read-only SECURITY DEFINER function `customer.request_stage_marks(resource uuid)`
   granted to `corridra_runtime`, called inside the existing `CustomerRequestDetailService.detail` transaction. It applies
   the same ownership, current-member, revocation and retention checks as `customer.private_request_detail` (it calls
   `customer_private.request_result` and returns nothing when the request is not available), requires the customer
   workspace and the mission workspace to be on the same side (sample or real), and re-checks `customer.actor_id()` after
   its reads. It returns `{"notNeeded": ["visit"]}` or `{"notNeeded": []}`: stage keys only. Never the reason, the person,
   the time, the version or any staff id. It applies the guards of item 4 again at read time, so a mark made before the
   mission entered MEETINGS stops showing by itself.
7. **What the Room draws.** Only on the v18 request Room (`CORRIDRA_UX_ACCOUNT_V18` not exactly "false"): a stage the read
   returns is drawn "Not needed" with its own shape and word, and a "Not needed:" line beside "Done:", "Later:" and "Not
   tracked yet:". The marker wins: if the status puts the marker on Visit, Visit is "now" whatever the read says (the read
   already returns nothing then). With the switch at "false", or the module absent, or the read failing, the Room draws
   exactly what ADR-071 draws today. No other surface (Home card, Road, staff screens) changes in this ADR. The Room row of
   ui-direction.md is amended in the same PR as the Room change, quoting the owner's words above.
8. **Staff read.** Staff read the current state and the history (state, version, reason, who, when) through a service read
   under the table's read policy (any staff role that can read the mission, as for route pack content).
9. **Installation.** A new optional module folder `packages/db/mission-stage-mark-migrations/` with its own hash-checked
   registry schema, installed only through `field_modules_action = stage_marks_install` of the reviewed installer. It
   needs the customer real-use modules first and refuses otherwise. No control row and no new app switch: the table being
   present opens nothing a customer sees until a staff member writes a mark, and the staff action is drawn only when a
   marker function `app.mission_stage_marks_installed()` exists. Builds never migrate.

## Consequences

- A customer can see "Visit · Not needed" only when a named staff member recorded it with a reason, after a fresh check,
  in a workspace allowed to process that request, and only while no visit stage was entered.
- The team can undo a mark; history is kept in full.
- Two queries are added to each request detail read (a `to_regprocedure` presence check and one indexed lookup).
- The staff entry point is a separate PR in the operator mission page, which Lane 2 owns (Open question Q4).

## Rejected options

- **A new action on `app.mission_command`.** Reuses a log, but that table has no immutability trigger, every command
  carries the full mission form and bumps the mission version (conflicting with concurrent mission edits), and it would
  mix a display fact with the status machine.
- **Replace `customer.private_request_detail` or `customer_private.request_result` with a hash-checked edit (the
  withdrawal pattern).** Touches the hottest customer read; a separate additive function has a smaller blast radius and a
  plain rollback.
- **Derive "not needed" from the status graph (pipeline without MEETINGS).** A derivation is not a record; the owner asked
  for a record, and the ui-direction Room row forbids inferring a stage.
- **Customer may mark a stage not needed.** The stage plan is the team's work; a customer-side record would be a second
  write path into staff data.
- **A control row and owner enable step.** Adds friction without removing a risk: nothing shows until a staff member
  records a mark, and the install itself is the owner's gate.

## Rollback

First step: no app switch exists, so unmount by setting `CORRIDRA_UX_ACCOUNT_V18=false` (Room returns to ADR-071 drawing)
or by the rollback file. `rollback/0001_hide_mission_stage_marks.sql` (one DO block, migration lock, refuses unless the
module is recorded) drops `app.mission_stage_marks_installed()` and `customer.request_stage_marks(uuid)` and revokes INSERT
on `app.mission_stage_mark` from `corridra_runtime`. Table, rows, events and registry row stay (append-only, harmless when
unread). Reinstalling needs a new reviewed forward file.

## Required acceptance

The tests listed in the build plan below (database and RLS, route, service, Room drawing, operator).

---------------------------------------------------------------------------------------------------------------------------

## Part 2. Build plan

STAMP: auth-35961e6a8215

APPROACH: Add one small optional database module: an append-only, tenant-scoped, RLS-protected table of Visit marks written
by owner, admin or operator after a fresh authenticator check, with a trigger that refuses a mark for a mission that is at
or has passed through MEETINGS, events and audit through the existing `app.record_change()`, and one read-only customer
function that returns stage keys only. The customer detail service merges that read into the existing
`/api/customer-requests/[requestId]` answer as an optional `stages.notNeeded` array; the v18 Room overlays it on the
ADR-071 states in the Room variant of `StageBar` only. A staff route and service write and read marks; the staff button is
a separate PR on the mission page. Rejected: a new `mission_command` action (no immutability, full-form command, version
bump) and a hash-checked replacement of `customer.private_request_detail` (larger blast radius on the hottest customer read).

FILES (single owner for every row: corridra-builder)
PR 1, server (no visible change)
| packages/db/mission-stage-mark-migrations/0001_mission_stage_marks.sql | create | guard block, table, guard trigger, immutable trigger, record_change trigger, four RLS policies (sample and real-use pairs), grants, `customer.request_stage_marks(uuid)`, marker function | corridra-builder |
| packages/db/mission-stage-mark-migrations/rollback/0001_hide_mission_stage_marks.sql | create | reviewed rollback per ADR-093 2b pattern | corridra-builder |
| packages/db/src/mission-stage-mark-migrate.ts | create | hash-checked registry install, copy of packages/db/src/customer-request-withdrawal-migrate.ts shape (real-use current check, advisory lock, history mismatch stop) | corridra-builder |
| packages/domain/src/missions.ts | change | zod `missionStageMark` input next to `missionCommand`: missionId uuid, stage literal 'visit', state enum, reason 10..500 trimmed, expectedVersion int >= 0, commandId uuid; strict | corridra-builder |
| packages/missions/src/mission-stage-marks.ts | create | `MissionStageMarkService.read(ctx, missionId)` under `missions.read`, `record(ctx, input)` under `missions.manage`, presence check on the marker (absent: read returns `{installed:false}`, record throws 503), fresh-MFA `stepUpRequired()` like request-withdrawal-signal.ts, idempotent replay by commandId + digest | corridra-builder |
| apps/web/lib/foundations.ts | change | construct and expose the service (same place as `withdrawalSignal`) | corridra-builder |
| apps/web/app/api/mission-stage-marks/route.ts | create | GET (tenant, mission) and POST (body schema), same session, error and no-store handling as apps/web/app/api/mission-withdrawal/route.ts, `staffRefusal` mapping | corridra-builder |
| packages/auth/src/customer-request-details.ts | change | in the same transaction, if `to_regprocedure('customer.request_stage_marks(uuid)')` exists and the detail is available, add `stages: { notNeeded }`; otherwise leave the answer byte-identical | corridra-builder |
| scripts/install-customer-modules.ts | change | `MISSION_STAGE_MARKS_ACTION: z.enum(['unchanged','install'])`, apply-required refusal, install branch after real-use, one log line | corridra-builder |
| .github/workflows/install-customer-modules.yml | change | option `stage_marks_install` in `field_modules_action`, its description sentence, env mapping | corridra-builder |
| tests/workflow-inputs.test.mjs | change | the declared options list at line 75 gains the new choice | corridra-builder |
| tests/integration/mission-stage-marks-database.test.ts | create | database and RLS cases below | corridra-builder |
| tests/integration/mission-stage-marks-install.test.ts | create | install, idempotence, history mismatch, missing real-use refusal, rollback | corridra-builder |
| tests/integration/mission-stage-marks-route.test.ts | create | route and service cases below | corridra-builder |
| docs/adr/0097-request-stage-not-needed-record.md + docs/adr/README.md row ADR097 + documentation-map entry | create/change | ADR from Part 1 | corridra-builder |
PR 2, customer Room (after claude/home-v44 merges; visible, v18 only)
| apps/web/app/account/rooms/[requestId]/room-data.ts | change | `RoomDetail.stages?: { notNeeded: RoadStep[] }`; `checked()` accepts it absent, or an array of known stage keys limited to 'visit'; anything else drops the field (never fails the page) | corridra-builder |
| apps/web/components/mr/road-status.ts | change | pure `roomStepStates(marker, records, notNeeded)` returning `RoadStepState | 'notNeeded'`; `roadStates` and `RoadStepState` unchanged so Road, Home and customer-road are untouched; marker 'now' always wins | corridra-builder |
| apps/web/components/mr/stage-bar.tsx | change | room variant only: use `roomStepStates` when a `notNeeded` prop is given; add the "Not needed:" line; non-room variant unchanged | corridra-builder |
| apps/web/components/mr/stage-bar-room.css | change | `[data-shape='notNeeded']` shape with tokens only (designer to specify) | corridra-builder |
| apps/web/components/mr/labels.ts | change | `states.notNeeded` | corridra-builder |
| apps/web/lib/i18n/messages.ts and apps/web/lib/i18n/lang/*.ts | change | new key `mr.road.state.notNeeded`, English value in every catalogue until native review | corridra-builder |
| apps/web/lib/room.ts | change | none needed if room-view passes `detail.stages?.notNeeded` directly; keep `roadRecords` as is | corridra-builder |
| apps/web/app/account/rooms/[requestId]/room-view.tsx | change | pass `notNeeded={accountV18 ? detail.stages?.notNeeded : undefined}` to `StageBar` | corridra-builder |
| docs/agents/ui-direction.md | change | Room row amendment scoped to the v18 request Room, quoting owner ruling 2, plus checklist line | corridra-builder |
| tests/integration/ux-room-stage-variant.test.ts, tests/integration/ux-teaching-layer.test.ts, tests/integration/ux-room.test.ts | change | Room drawing cases below | corridra-builder |
PR 3, staff entry point (Lane 2 coordination, Q4)
| apps/web/app/operator/mission-stage-mark.tsx | create | current state, "Mark Visit Not Needed" with required reason, undo, history; modelled on apps/web/app/operator/mission-withdrawal-note.tsx (role gate, ReverifyLine, refusedForCheck) | corridra-builder |
| apps/web/app/operator/[section]/[missionId]/mission-page.tsx | change | one import and one mount beside `WithdrawalNote` (Lane 2 file) | corridra-builder |
| apps/web/lib/i18n/ws/ (the staff catalogue file Lane 2 uses; builder to discover with rg) | change | staff words | corridra-builder |
| tests/operator/mission-stage-mark.spec.ts | create | operator cases below | corridra-builder |

REUSE
| append-only optional module pattern | packages/db/route-pack-migrations/0002_route_pack_content.sql, rollback/0002_hide_route_pack_content.sql |
| hash-checked installer runner | packages/db/src/customer-request-withdrawal-migrate.ts, packages/db/src/migration-run.ts (migrateOnce) |
| events, audit, outbox | app.record_change(), app.reject_rewrite() (packages/db/migrations/0002_trust_events.sql) |
| staff authority | `missions.manage` / `missions.read` (packages/domain/src/index.ts), withTenant, stepUpRequired, staffRefusal |
| real-use policy pair | packages/db/customer-real-use-migrations/0002_real_request_authority.sql shape |
| customer read gates | customer.private_request_detail and customer_private.request_result (customer-real-use-migrations/0014) |
| same-side (sample/real) check | app.mission_request_withdrawal (customer-request-withdrawal-migrations/0002) |
| staff read-only note UI | apps/web/app/operator/mission-withdrawal-note.tsx |
| stage drawing | apps/web/components/mr/stage-bar.tsx, road-status.ts |
| installer | scripts/install-customer-modules.ts, .github/workflows/install-customer-modules.yml |

BLAST RADIUS
- auth: none changed. Uses existing roles, fresh-MFA and session checks. Rollback: n/a.
- RLS: one new table with four new policies (read and add, sample and real-use). No existing policy, table, trigger or
  grant changed. Writers: owner/admin/operator of the mission's own tenant with fresh MFA; readers: staff of that tenant.
  Cross-tenant: the FK (tenant_id, mission_id) to app.mission and `can_access(tenant_id, ...)` keep it in one tenant.
  Rollback: revoke INSERT (rollback file); reads of an unread table are harmless.
- roles: none added; reviewer and viewer read only (Q2 asks whether viewers should see the reason).
- money: none.
- events: new event type `mission_stage_mark.insert` via record_change (ids and version only). Outbox consumers that
  switch on type ignore unknown types (builder to confirm with rg on the outbox worker; if a consumer fails on unknown
  types, stop and report). Rollback: events stay (append-only).
- migrations: one new optional module folder, additive, hash-registered, installed only by `stage_marks_install` with
  INSTALL_APPLY=yes; production install only on the owner's word. One function in schema `customer` added. Rollback: the
  reviewed rollback file through a later forward run.
- privacy: staff reason is INTERNAL staff data; never in the customer read, events, audit, logs or error messages. The
  customer read returns stage keys only, after ownership, current-member, revocation, retention and same-side checks. A
  sample workspace never learns about a real customer's mission and the reverse.

ADR: docs/adr/0097-request-stage-not-needed-record.md (draft in Part 1 of this file; the builder writes it and its index
row in PR 1). Needed because it adds a record that changes a canonical display state and amends ADR-071 for the Room.

TEST PLAN
A1 Staff owner/admin/operator with fresh MFA can mark Visit not needed with a reason
  -> tests/integration/mission-stage-marks-database.test.ts "an operator with a fresh check records Visit not needed"
     (positive); "a reviewer, a viewer, another workspace and a stale check are refused" (denial); "a retry with the same
     command id returns the first version and writes nothing" (recovery) | integration/RLS
A2 Only Visit; refused when at or past MEETINGS or cancelled
  -> same file "define, find, compare, decide and follow are refused by the check"; "MEETINGS, a mission that took the
     meetings command, and CANCELLED are refused" (denial); "a mission paused from OUTREACH can be marked" (positive) | integration/RLS
A3 Append-only with undo
  -> same file "update and delete are refused"; "undo appends needed and the newest version decides"; "undo when not
     marked is refused"; "a stale expected version is refused with 409" (recovery) | integration/RLS
A4 Events and audit carry no reason
  -> same file "one domain event, one audit row and one outbox row per mark, payload ids and version only, no reason text
     anywhere in domain_event or audit_event" | integration/RLS
A5 Customer read returns stage keys only and never leaks
  -> same file "the request owner reads notNeeded visit"; "the reply has exactly the key notNeeded" (no reason, actor,
     time); "another customer, a removed member, a revoked request and a request past retention read nothing or are
     refused"; "a sample customer never sees a real mission's mark and the reverse"; "a mark stops showing once the
     mission takes the meetings command" | integration/RLS
A6 Detail answer unchanged without the module
  -> tests/integration/mission-stage-marks-route.test.ts "without the module the detail answer is byte-identical";
     "with the module and no mark, stages.notNeeded is empty" | integration
A7 Staff route
  -> same file "GET and POST need a session and a uuid tenant and mission"; "a lapsed check answers 401
     STEP_UP_REQUIRED"; "a reviewer POST is 403 with a plain message"; "no-store headers"; "module absent: GET installed
     false, POST 503" | integration
A8 Installer
  -> tests/integration/mission-stage-marks-install.test.ts "installs once and a second run is unchanged"; "refuses
     without current real-use and writes nothing"; "stops on a changed file hash"; "rollback drops the marker and the
     customer read, keeps the rows"; tests/workflow-inputs.test.mjs option list | integration, unit
A9 Room draws "Not needed" only from the record, only on v18
  -> tests/integration/ux-room-stage-variant.test.ts "visit in notNeeded draws Not needed and a Not needed line";
     "no notNeeded prop draws exactly today's states"; "marker on Visit stays now even if notNeeded says visit";
     ux-teaching-layer.test.ts property: "roomStepStates never turns a now step or a Compare or Decide record into
     not needed"; ux-room.test.ts "room-data drops an unknown stage key and still renders"; "with
     CORRIDRA_UX_ACCOUNT_V18=false the Room ignores stages" | unit, ux (plus the ux screenshots at 320, 390, 768, 1440 per
     ui-direction checklist)
A10 Staff action
  -> tests/operator/mission-stage-mark.spec.ts "an operator marks Visit not needed with a reason and undoes it"; "the
     button is absent for a viewer and when the module is absent"; "an empty reason shows the field error"; "a refused
     MEETINGS mission shows why" | operator

QUALITY
- clean: one table, one service, one route, one customer read; reuses route-pack module, withdrawal reader and note UI
  shapes; Room overlay is a pure function beside roadStates, no second stage engine.
- secure: RLS plus definer read with ownership, member, revocation, retention, same-side and actor re-checks; zod at the
  route; parameterised SQL; reason never leaves staff reads; no-store headers.
- easy to use: staff one action plus reason, one undo; customer sees a plain word; fresh check only on the write (it
  changes what a customer sees), none on the customer read.
- durable: append-only, sequential version and command id idempotency, advisory lock per mission; module absent or read
  failure falls back to today's drawing; switch "false" restores today.
- maintainable: ADR-097, tests per acceptance check with denial and recovery, installer description and runbook line.
- easy to change and scale: stage list is a CHECK plus a zod literal, widened only by a forward migration; no country
  or plan fork; indexed by (tenant_id, mission_id, stage, version).
- observable: every mark is a domain event and audit row; installer prints one line; route errors carry the request id.
- fast enough: one presence check and one indexed lookup per detail read; the list loader (apps/web/lib/work-items/
  load.ts) calls detail per row, so the builder measures that the added time is negligible on the list fixture.

FOCUSED CHECKS FOR THE BUILDER (from the repository root)
- pnpm exec vitest run tests/integration/mission-stage-marks-database.test.ts tests/integration/mission-stage-marks-install.test.ts tests/integration/mission-stage-marks-route.test.ts
- node --test tests/workflow-inputs.test.mjs
- pnpm exec vitest run tests/integration/ux-room-stage-variant.test.ts tests/integration/ux-teaching-layer.test.ts tests/integration/ux-room.test.ts   (PR 2)
- node --test tests/design-system-guard.test.mjs tests/v4-1-guard.test.mjs tests/vocabulary-guard.test.mjs   (PR 2, 3)
- pnpm test:operator -- tests/operator/mission-stage-mark.spec.ts   (PR 3)
- full gate through node scripts/gate.mjs <name> -- <command> before merge (all release checks remain required)

STEPS
1. PR 1 server module: ADR-097 + index row, migration folder, rollback, migrate runner, domain schema, service, route,
   detail merge, installer and workflow option, tests A1 to A8. No visible change. Merge after full gate and review.
   Installing it (stage_marks_install) needs the owner's word for production.
2. PR 2 customer Room (after claude/home-v44 is merged): overlay, labels and key, room-data, room-view, CSS, ui-direction
   Room row amendment, tests A9 and screenshots. Without the module installed the page is unchanged ("Not tracked yet" or
   today's position states stay).
3. PR 3 staff entry point: new component and the one-line mount in the mission page, through Lane 2 or a narrow grant
   (Q4), test A10.
4. Owner install run, then a production check that one sample mark shows on a sample customer's v18 Room and nowhere
   else; record in the ledger and work log.

OPEN QUESTIONS (owner only)
Q1 Customer sees a reason? (a) no, stage word only (recommended; reason is a staff note); (b) a short customer-facing
   line written separately by staff, which needs its own field and review.
Q2 Who reads the staff reason? (a) every staff role that reads the mission (recommended, matches route pack content);
   (b) owner, admin, operator only.
Q3 Which stages may be marked? (a) Visit only, as the canvas (recommended); (b) also others later through a forward
   migration and ADR amendment.
Q4 Staff button placement: (a) Lane 2 adds the mount in its next mission page PR (recommended, no ownership clash);
   (b) narrow grant for one import and one mount line in apps/web/app/operator/[section]/[missionId]/mission-page.tsx
   after Lane 2's open PR merges.
Q5 Should "Not needed" also show on the Home request card and the Road? (a) no, Room only as the canvas (recommended);
   (b) yes, a later ADR amendment.
Q6 Pre-existing: a mission moved from ACTIVE or TARGETING straight to COMMERCIAL_PIPELINE draws Visit as Done though no
   visit stage happened (ADR-071 position rule). (a) leave as is; staff can mark it not needed; (b) draw Visit as "Not
   tracked yet" when the mission never took the meetings command (amends ADR-071, separate PR).
Q7 Should a later meeting record (packages/missions/src/meetings.ts) also void a mark, beyond the MEETINGS status and
   command? (a) status and command only (recommended, simplest truth); (b) also any recorded meeting.
Q8 Production install of stage_marks_install: owner's word only.
Coordination: Lane 2 (0094) and Lane 3 (0095) branches may also add field_modules_action options; whoever merges second
rebases the option list and tests/workflow-inputs.test.mjs.

## Owner and Guardian decisions (29 Nov 2026)
- Owner, first hand to G77 (answer "Not tracked yet (Recommended)") to the question on the ACTIVE/TARGETING to COMMERCIAL_PIPELINE jump: Visit shows "Not tracked yet" when no visit was recorded, until staff mark it "Not needed". Amends ADR-071 forward in its own small PR.
- Defaults stated in that same question and not objected to: staff owner/admin/operator mark Visit "Not needed" with a reason (fresh check); the customer sees only the words "Not needed", never the reason, person or time; staff can undo (append-only); Room only; production install only on the owner's word.
- Guardian G77: Q2 every staff role that can read the mission reads the reason; Q3 Visit only; Q4 Lane 2 mounts the staff button; Q7 only the MEETINGS status/command cancels a mark.
- Sequencing: branch cap (8 of 8 used; must stay below 9). PR 1 starts when a branch slot frees (Lane 2 merge auto-deletes claude/option-d-today).
