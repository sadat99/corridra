# ADR-094: Team assignment, service targets and next actions, the Today freshness rule, combined reply and stage move, and consented changes to an accepted service quote

Status: Proposed, 29 Nov 2026 (drafted by corridra-architect under Authority Brief stamp auth-35961e6a8215; written into the repository by the Lane 2 builder in Option D Lane 2 PR 2). D1 to D4 are built in PR 2 as step 0001 of the `operator-assignment` installer module (`packages/db/operator-assignment-migrations/0001_operator_assignment.sql`), not installed. D5 and D6 are decided here and built in PR 3 (D6 as step 0002 of the same module, Guardian G76 Q3); nothing of D5 or D6 exists in PR 2. Authority: owner, 29 Nov 2026, "Option D: approve 5, 8, 9, 10, 12, 14, 17, 26, 30" (this record covers rows 8, 9, 10, 12, 14 and 17 of docs/revamp/specs/operator-os-option-d/IMPLEMENTATION.md section 5); Guardian G76 decisions 2, 3 and 4 (lanes-guardian-decisions.md, same stamp). Nothing is installed or live because of this record. Every migration it names goes through the reviewed installer (`scripts/install-customer-modules.ts`, workflow `install-customer-modules.yml`); a production install waits for the owner's word. Next free number confirmed in `docs/adr/` on 29 Nov 2026 (last record ADR-093); Lane 3 takes ADR-095.

Builds on, and does not repeal: ADR-003 (tenancy and identity), ADR-004 (evidence semantics), ADR-005 (events and outbox), ADR-016 (mission intake and operator commands), ADR-026 (commercial mission execution), ADR-055 (contextual paid-service requests), ADR-059 (View As, audited, fresh check), ADR-068 (Move records), ADR-069 (reply page), ADR-073 (commercial arrangements on service quotes), ADR-090 (real outreach, test mode), ADR-092, ADR-093.

## Context

1. A mission (`app.mission`, packages/db/migrations/0007_mission_core.sql) always has an `owner_id`, a `next_action` and a `due_at` (all NOT NULL). Real intake writes the intake configuration owner and "Review submitted brief", due one day later (`app.submit_mission`, customer-real-intake-owner-migrations/0001). So every mission "has an owner" in the database even when nobody chose that person, and every mission has a due date that nobody chose. The 24 Nov live record (11 missions on one member, six overdue) and the questionnaire claim (14/15 without a real owner) are different measures and are not reconciled.
2. The only assignment path is the individual `assign` command (`MissionService.command`, packages/missions/src/index.ts), open to owner, admin and operator (`missions.manage`), which rewrites owner, next action, due date, market and target profile in one versioned command and records the whole input in `app.mission_command`. There is no bulk assignment, no service target and no next-action change that leaves the other fields alone.
3. Today and the mission queue use one overdue rule (`filter=overdue`: not CLOSED or CANCELLED and `due_at < now()`), which also counts missions ON_HOLD. Nothing distinguishes "no eligible owner" from "late".
4. `app.fresh_mfa()` (0001_identity_tenancy.sql) is a five-minute check, repeated inside many SQL functions. Some Today reads (problem report queue, erasure queue, the staff withdrawal signal `app.mission_request_withdrawal`) refuse without it, so Today shows "confirm your code" lines for what are only counts.
5. A staff reply (`MissionService.reply`) never changes stage (ADR-069; S03g). Sending a reply and then advancing the stage takes two separate actions, and nothing reports a partial result.
6. An accepted Corridra service quote (ADR-055: `customer_private.service_order_intent`, one per request; event kinds fixed by a CHECK; `service_request_next` allows no new quote after `accepted`) cannot be amended. Staff can append `closed` to an accepted request with a customer note (staff command `close`), which ends the accepted order without the customer's agreement.

## Decision

### D1. Unassigned is not overdue (row 8)

Three independent flags, never a new lifecycle state, computed on the server from canonical records:

- Overdue: status not CLOSED or CANCELLED, and `due_at` before the read time. ON_HOLD missions keep the flag (the existing queue rule is unchanged) and also carry the Held flag, so a reader can separate "late" from "late while waiting".
- Held (waiting or blocked): status ON_HOLD. Its own count, never added to Overdue in a summary.
- Unassigned: the owner is not an eligible owner (not returned by `app.mission_owners` for the tenant: revoked, disabled, or no longer owner, admin or operator), or the owner is the intake placeholder: the mission still carries the intake configuration owner it was created with and no `assign` or bulk assignment has ever been recorded for it. The placeholder test is read through one SECURITY DEFINER boolean function (`app.mission_assignment_flags`) that returns no identity. Its definition, accepted by Guardian G76 (Q5): the mission came in through intake (a service principal created it from a sample or real intake notice), it still has the intake owner that applied when it was created (for real intake the newest `customer_private.real_intake_owner_version` row recorded by then, else the real-use configuration owner; for sample intake the sample intake destination owner), and no `assign` or `bulk_assign` command was ever recorded for it. A mission with no due date cannot exist today; where Today shows other record kinds, no due date means no late claim.
- Counts come from the same server query and scope as the list they summarise. A count that could not be read is shown as a dash with a reason, never 0. The 14/15 figure is never hard-coded: it is read through the Team operations view, signed in as an owner or admin, as an aggregate.

### D2. Bulk assignment (row 9)

- Owner and admin only, enforced in SQL (`app.member_role` in owner or admin) and with `app.fresh_mfa()` (it changes accountability for up to 50 records at once). No new role and no new permission key: the service still enters through `missions.manage`, and the database decides.
- One command: a command id, a reason (10 to 500 characters), one new owner who must be an eligible owner (`app.mission_owners`), and up to 50 items, each `{missionId, expectedVersion}`.
- Each item is decided on its own inside one transaction, with a subtransaction per item: ASSIGNED (owner changed, mission version +1, next action and due date unchanged), STALE (version differs), CLOSED (CLOSED or CANCELLED), UNCHANGED (already that owner), REFUSED (an existing mission rule refused the change; that item is rolled back alone), NOT_FOUND (not a mission of this workspace; its result row holds no mission reference, and the batch keeps only the id as the caller sent it). Items are decided in mission id order so two batches never wait on each other in a circle; the answer keeps the order given. One item failing never rolls back another. The batch and every item result are append-only rows; each changed mission also gets an `app.mission_command` row (action `bulk_assign`) so the mission History tab shows it, and the existing mission event, audit and outbox triggers fire for each change. Retrying the same command id with the same input returns the recorded result; a different input with the same id is refused.
- Operator self-claim is not built (Guardian decision 3). The individual `assign` command and its existing authority are unchanged. An owner or admin may name themself as the new owner; that is recorded like any other assignment.
- The tool to reassign the 11 live missions is this command; running it on production is on the owner's word only.

### D3. Service targets and next actions (row 10)

- A service target is one commitment time per mission (`target_at`), set by an owner or admin (Guardian decision 2: "owner/manager" means owner and admin), with a reason and an expected target version. Each change is a new append-only version. No default target and no invented service level: a mission without a target has none, and nothing is said about it.
- The next action and its due date can be changed on their own, by the mission's accountable owner (the current `owner_id`) or by an owner or admin, with a reason and the expected mission version. Each change is a new append-only version, bumps the mission version and adds an `app.mission_command` row (action `next_action`).
- Within the commitment: while a target exists, no path (this command, the individual `assign` command or any later one) may set `due_at` later than the newest `target_at`. This is one additive BEFORE UPDATE trigger on `app.mission` that refuses only when a target row exists, `due_at` moves later than it was and later than the newest `target_at`, and the new status is not CLOSED or CANCELLED; with no target row it changes nothing. A mission already past an earlier commitment can still be moved on, paused, closed or cancelled with the due date it read, and the refusal passes its own fixed words to the screen.
- No fresh authenticator check for targets or next actions: they are single-record, internal planning fields and the individual `assign` command, which can already change them, has none. Overdue, Held and target breach (due date passed the target: D3 stops a due date being moved later past it, but a commitment set earlier than the current due date is breached at once and shown so) are reviewed separately.

### D4. Today freshness rule (row 12)

- Routine authorised reads (Today lists, counts, the mission queue and room, history) need a valid session and the role the existing service already checks. They never need a fresh check.
- Sensitive actions and sensitive bodies keep `app.fresh_mfa()` exactly as installed: five minutes, every existing SQL check untouched, no change of time in the interface.
- New count-only reads return metadata with no bodies, names, notes or other people's identifiers: the number of open erasure requests and open problem reports (owner and admin, the roles that already read those queues), and which missions have a customer withdrawal in force right now (owners and admins: every such mission of the workspace; an operator: only the missions they own, Guardian G76 Q7). These come from one function, `app.operator_today_counts()`, as numbers and mission ids only; `app.mission_withdrawal_requested(uuid)` reads the same signal for one mission as a boolean, null where the caller cannot say. Opening the queue, reading the withdrawal detail or acknowledging it still needs the fresh check. A count whose module is not installed returns "unavailable", never 0.
- Bodies a viewer may not read stay withheld, whatever the view.

### D5. Combined reply and stage move (row 14). Decided, to be built in PR 3

- A reply still never moves the stage by itself. The combined action is a separate, explicit choice in the reply form, offered only when the person may manage the mission and the chosen transition is allowed from the current stage.
- Form (Guardian G76 Q3 (i) granted the atomic form): one database transaction records the reply and the stage command together with their own keys (reply id, command id, expected version), so both happen or neither does; the customer notice is sent once after commit, keyed by the stored inbox notification (the existing `notify:REPLY_POSTED:<inbox id>` idempotency key).
- Fallback form, if the atomic form is not available to this lane: the reply is recorded first with its own key, then the stage command with its own key and expected version; the answer states each result exactly (`reply: recorded`, `move: applied | not applied, why`), and a retry with the same keys repeats neither the reply nor the notice.
- Real outreach stays on ADR-090 in test mode until the owner says "live"; this action adds no sender.

### D6. Amending or cancelling an accepted service quote (row 17). Decided, to be built in PR 3

- An accepted service quote is never withdrawn, rewritten or silently closed. The original quote, its acceptance (`service_order_intent`) and every event stay as recorded.
- A change is a versioned proposal by an owner or admin with a fresh check (the existing `customer_private.service_staff_actor()` authority): AMEND (a complete new quote version in the same shape and completeness rules as a quote: priced service fee, tax line, at least one exclusion and one assumption, exact minor units, supported currency, validity within 90 days) or CANCEL (reason and the customer-visible note). One open proposal per request; staff may withdraw an open proposal, which is recorded.
- Consent is recorded only by the customer (Guardian decision 4): the customer reviews the whole proposal (a recorded view of its digest, as for a quote) and accepts or declines it through the customer's own request screen and the same acceptance rules as a quote (version and digest must match what was viewed). Staff cannot record consent for the customer.
- An accepted AMEND makes the amended terms the effective terms; the original order intent stays. An accepted CANCEL records the cancellation; only then may staff close an accepted or in-progress request. From install on, the staff `close` command on a request whose status is `accepted` or `in_progress` is refused unless a customer-accepted CANCEL exists for it (one additive trigger; a delivered request closes as before).
- Acceptance remains an order intent, not cash, an invoice or a contract (ADR-055, ADR-073 unchanged); no payment moves.

## Consequences

- One new installer module, `operator-assignment`, in two steps (0001 in PR 2, 0002 in PR 3), each additive, reached only through `field_modules_action=operator_assignment_install` with `INSTALL_APPLY=yes`, after the real-use modules: new tables, append-only triggers, RLS, grants, functions and two additive triggers. No existing table, row, policy or function body is changed. Rollback of the application is a revert; the schema stays and is inert without its callers, except the two refusal triggers (D3 due date within target, D6 close needs consent), which a reviewed forward migration can drop.
- History becomes complete for ownership, target and next action: who, when, why, previous and new value, per version.
- Owners and admins can fix the placeholder ownership in one reviewed action with an exact per-record result.
- Today shows counts without asking for a code; the code is asked only when a body opens or an action runs.
- The ADR-055 state machine, event kinds and the one-order-intent rule are not changed; amendment state lives beside them.

## Rejected options

- Operator self-claim now: needs a separately reviewed policy (Guardian decision 3).
- Bulk assignment as a loop of the individual `assign` command from the browser: no single reason, batch record or per-record audit, and it would rewrite market and target profile for every item.
- A new "unassigned" or "overdue" mission status: a second lifecycle; flags are enough.
- Default service levels per stage: invented SLA (row 10).
- Lowering or "risk-scoping" the five-minute check, or a 15-minute window: row 11 keeps it; only count-only metadata moves out of the fresh path.
- Sending the reply and moving the stage from two browser calls with no combined result: hides partial success.
- Reusing `customer.service_request_command` operation `accept` for amendments by dropping the one-order-intent unique constraint, widening the event CHECKs and replacing `service_request_next`: rewrites a money-adjacent record and the ADR-055 state machine; not additive.
- Staff-recorded consent, or a cancellation by staff note alone: the customer must decide (Guardian decision 4).

## Built in PR 2

- Tables, all append-only with row level security and one event per row (ids and versions only): `app.mission_assignment_batch`, `app.mission_assignment_result`, `app.mission_service_target`, `app.mission_next_action_version`. The runtime role reads them like `app.mission_command` and writes none of them directly.
- Functions: `app.bulk_assign_missions`, `app.set_mission_service_target`, `app.set_mission_next_action`, `app.mission_assignment_flags`, `app.operator_today_counts`, `app.mission_withdrawal_requested`, with the helpers `app.assignment_actor_role`, `app.assignment_batch_answer` and `app.real_intake_owner_at`.
- One refusal trigger, `mission_target_due` on `app.mission`, which refuses a due date moved later and past the newest service target (never on CLOSED or CANCELLED) and does nothing while a mission has none.
- Application: `OperatorAssignmentService` (`packages/auth/src/operator-assignment.ts`) and `/api/team-assignment/[action]`; Team Operations and the mission room use them and say plainly when the module is not installed.
- Not done here: the production install (owner's word only) and any reassignment of live missions (owner's word only).
