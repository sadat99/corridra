# ADR-097: A staff record that a request stage is not needed

Status: Proposed 29 Nov 2026 (written by corridra-architect under Authority Brief stamp auth-886a1f184b85, at main
e8f4045). PR 1 (server only, no visible change) is described here and is to be built; nothing of it is built or installed
when this record is written. The production install runs only on the owner's word.

Authority, relayed via G77, not first hand. Source: `handoff/g77/skipped-stage-plan.md` on branch
`claude/option-d-shell`, which cites `scratchpad/v18-owner-rulings.md` (option 2 of four, all ticked). The owner's words as
relayed there: "Show 'not needed' stages": show "Visit · not needed" as in the canvas. Needs a new server record of skipped
stages first (server work). Until that record exists the page shows "Not tracked yet". The record is a separate PR
(architect, migration, installer). Standing approval as relayed by the conductor: "full pre-approval for everthing
iincluding necessary migration" (building and the installer step only). Defaults stated in the same relayed question and
not objected to: owner, admin and operator mark Visit "Not needed" with a reason after a fresh check; the customer sees only
the words "Not needed", never the reason, person or time; staff can undo (append-only); Room only. Guardian G77 rulings, as
relayed in the same file: every staff role that can read the mission reads the reason (Q2); Visit only (Q3); Lane 2 mounts
the staff button (Q4); only the MEETINGS status or the `meetings` command cancels a mark (Q7). The owner's separate answer
that Visit shows "Not tracked yet" when no visit was recorded amends ADR-071 in its own later PR, not here.

ADR-071 is unchanged by PR 1. Requirements V3-05-012, V3-05-021, V3-05-023, V3-05-028, V3-05-044 and V3-05-051 stay
PARTIAL.

## Context

The Road (ADR-071) draws six stages from the mission status a customer may read. The v18 canvas shows a stage "Visit · not
needed". The binding Room row of `docs/agents/ui-direction.md` says a stage with no record is "Not tracked yet", so "not
needed" may only be drawn from a record a person made. No such record exists. `app.mission_command` is append-only
(`reject_rewrite`, `packages/db/migrations/0007_mission_core.sql`) but every command there carries the whole mission form,
bumps the mission version and moves the status machine; a display fact does not belong in it.

A mission may move from ACTIVE or TARGETING straight to COMMERCIAL_PIPELINE (`packages/domain/src/missions.ts`,
`missionTransitions`), so no visit stage was ever entered. MEETINGS is reached only from OUTREACH through the `meetings`
command (`packages/missions/src/index.ts` and the mission status trigger).

## Decision

1. **Record.** One append-only table `app.mission_stage_mark` in the staff workspace (tenant) that owns the mission. Columns:
   `id uuid PRIMARY KEY`, `tenant_id uuid NOT NULL REFERENCES app.tenant(id)`, `mission_id uuid NOT NULL`,
   `stage text NOT NULL CHECK(stage='visit')`, `mark text NOT NULL CHECK(mark IN ('not_needed','needed'))`,
   `version integer NOT NULL CHECK(version>0)`, `reason text NOT NULL CHECK(reason=btrim(reason) AND
char_length(reason) BETWEEN 10 AND 500)`, `command_id uuid NOT NULL`, `input_hash text NOT NULL CHECK(input_hash ~
'^[a-f0-9]{64}$')`, `created_by uuid NOT NULL REFERENCES identity.principal(id)`, `created_at timestamptz NOT NULL
DEFAULT now()`; `UNIQUE(tenant_id,id)`, `UNIQUE(tenant_id,mission_id,stage,version)` (also the newest-mark index),
   `UNIQUE(tenant_id,command_id)`, `FOREIGN KEY(tenant_id,mission_id) REFERENCES app.mission(tenant_id,id)`. No column is
   named `status`, `role` or `revoked_at`, because `app.record_change()` copies those three into every event payload
   (`packages/db/migrations/0002_trust_events.sql`, and its later bodies in customer-programme 0001 and
   customer-programme-context 0001, which carry the same payload). The newest version per mission and stage decides.
   Undo is a new `needed` row. The command id is unique per workspace, not globally, so one workspace cannot probe another's
   ids.
2. **Stages.** Visit only. Adding a stage is a new reviewed forward file and an amendment here.
3. **Writers.** Owner, admin or operator of the mission's own workspace (the existing `missions.manage` set) with a fresh
   authenticator check, through two INSERT policies of the `app.route_pack_content` shape
   (`packages/db/route-pack-migrations/0002_route_pack_content.sql`) widened to operator: `add` (sample:
   `can_access(tenant_id,'INTERNAL','synthetic_validation')`) and `real_use_add` (`real_use_allowed(tenant_id)` and
   `can_access(tenant_id,'INTERNAL',tenant_processing_purpose(tenant_id))`), each with `member_role IN
('owner','admin','operator') AND fresh_mfa() AND created_by=actor_id()`. Readers: `read` and `real_use_read` of the same
   shape, any staff role that can read the mission (G77 Q2). SELECT and INSERT only are granted to `corridra_runtime`. No
   customer write path exists.
4. **Truth guards.** `app.guard_mission_stage_mark()`, BEFORE INSERT, SECURITY INVOKER, `search_path=pg_catalog`, in
   this order:
   (a) `created_at` must equal `now()`, else 23514 "Server-owned mark time required";
   (b) `pg_advisory_xact_lock(hashtextextended('mission-stage-mark:'||NEW.tenant_id||':'||NEW.mission_id,0))`, so two
   marks on one mission run one after the other;
   (c) the mission row is read `FOR SHARE` (it serialises with a concurrent status move, which updates that row; writers
   hold the mission UPDATE policy already), not found is 42501 "Mission access denied";
   (d) a `not_needed` mark is refused with 23514 "Visit took place or the mission is cancelled, so it cannot be marked not
   needed" when the status is MEETINGS or CANCELLED, or `held_from` is MEETINGS, or a row in `app.mission_command` for that
   mission has `action='meetings'`;
   (e) 23514 "Visit is already marked not needed" when the newest mark is already `not_needed`, and 23514 "Visit is not
   marked not needed" for a `needed` row when the newest mark is not `not_needed`;
   (f) `NEW.version` must be the newest version plus one (zero when none), else 40001 "The stage mark changed meanwhile.
   Reload and try again"; the service maps 40001 to 409 itself, so the shared table in
   `apps/web/lib/staff-db-error.ts` is not changed.
   Every message is fixed text; none quotes the reason. `immutable` BEFORE UPDATE OR DELETE runs `app.reject_rewrite()`.
5. **Idempotency.** The service computes `input_hash` as the sha256 of the canonical input (mission, stage, mark, reason,
   expected version). Before inserting it looks up `(tenant_id, command_id)`: same hash returns the stored result with
   `replayed: true` and writes nothing; a different hash is 409 "That command id was already used for a different mark". A
   race on the unique key (23505) is answered by the same lookup.
6. **Events.** The existing `app.record_change()` as an AFTER INSERT trigger writes one `mission_stage_mark.insert` domain
   event, one audit row and one outbox row with its delivery row. Its payload is `{"id","version","revoked":false}` only
   (no customer execution setting is set on this path). The reason never enters an event, the audit trail, the outbox, a
   log, an error or installer output. No outbox consumer in the repository switches on event type.
7. **Customer read.** One new function `customer.request_stage_marks(resource uuid) RETURNS jsonb`, plpgsql, VOLATILE,
   SECURITY DEFINER, `search_path=pg_catalog`, EXECUTE revoked from PUBLIC and `corridra_auth` and granted to
   `corridra_runtime`. It reuses the gate of the current `customer.private_request_detail` (latest body:
   `packages/db/customer-real-use-migrations/0014_removed_member_access.sql`) without replacing anything:
   `customer_private.request_actor()`, the current-member check `customer_private.workspace_member_current`, then
   `customer_private.request_result(resource,actor)` (latest body: real-use 0002, patched by request withdrawal 0001 to add
   `withdrawn`; it applies ownership, revocation and the receipt retention check). When the result is not available it
   returns `{"notNeeded":[]}`. It then requires the customer workspace and the mission workspace to be on the same side
   (`app.tenant.synthetic` equal, as `app.mission_request_withdrawal` does in request withdrawal 0002), reads the newest
   Visit mark of `owned_request.mission_tenant_id` and `mission_id`, applies guard 4(d) again at read time (so a mark made
   before the mission entered MEETINGS stops showing by itself), and re-checks `customer.actor_id()` after its reads (42501
   "Customer request access expired"). It answers `{"notNeeded":["visit"]}` or `{"notNeeded":[]}`: never the reason,
   person, time, version or any staff id. `request_result`, `private_request_detail` and every fingerprinted function stay
   byte-identical (ADR-033: later modules check their exact text).
8. **Where the merge sits.** A new method `CustomerRequestDetailService.detailWithStages(input, subject, issuer)` in
   `packages/auth/src/customer-request-details.ts`, used only by `apps/web/app/api/customer-requests/[requestId]/route.ts`.
   It runs `customer.private_request_detail` in the same transaction as today, and only when the answer has
   `available: true` it takes `SAVEPOINT stage_marks`, checks `to_regprocedure('customer.request_stage_marks(uuid)')`, and
   calls it; any error there is `ROLLBACK TO SAVEPOINT` and the detail is returned unchanged (no log of the error body). It
   adds `stages: {notNeeded}` only on success. `detail()` is not changed, so the list titles
   (`apps/web/app/api/customer-requests/route.ts`), the work-items loader (`apps/web/lib/work-items/load.ts`) and the
   source picker (`apps/web/app/account/service-requests/source-picker.tsx`) are byte-identical and pay no added query.
   Rejected: merging inside `detail()` (adds two queries per listed row and puts a new failure point in every list).
9. **Staff read and write.** `MissionStageMarkService` in `packages/missions/src/mission-stage-marks.ts`: `read(ctx,
missionId)` under `missions.read` returns `{installed, current: {mark, version} | null, history: [{mark, version,
reason, createdBy, createdAt}]}`; `record(ctx, input)` under `missions.manage` with `stepUpRequired()` when the check is
   not fresh. When `app.mission_stage_marks_installed()` is absent, read answers `{installed:false}` and record is 503.
   Route `apps/web/app/api/mission-stage-marks/route.ts`: GET as `apps/web/app/api/mission-withdrawal/route.ts`, POST
   with the origin check of `apps/web/app/api/move/staff/route.ts`, both `Cache-Control: no-store` and the request id.
10. **Installation.** Optional module folder `packages/db/mission-stage-mark-migrations/` (`0001_mission_stage_marks.sql`,
    `rollback/0001_hide_mission_stage_marks.sql`), registry schema `mission_stage_mark_migrations`, runner
    `packages/db/src/mission-stage-mark-migrate.ts` (`migrateMissionStageMarks`, wrapped in `migrateOnce`). It refuses,
    writing nothing, unless every file of the customer real-use ladder is applied with its hash (ADR-079: "The customer
    real-use schema is not current, so stage marks were not installed. Install the real-use schema first (real_use_action
    install)."), and a guard block in the SQL refuses when `customer.private_request_detail(uuid)`,
    `customer_private.workspace_member_current(uuid,uuid)`, `app.real_use_allowed(uuid)` or
    `app.tenant_processing_purpose(uuid)` is missing. It is reached only through `field_modules_action=stage_marks_install`
    (`MISSION_STAGE_MARKS_ACTION=install`) with `INSTALL_APPLY=yes`. No control row and no app switch: nothing shows to a
    customer until a staff member writes a mark, and the Room drawing is a later PR behind `CORRIDRA_UX_ACCOUNT_V18`.
11. **real_use_action refresh (ADR-033 Installer paragraph, line 82).** The module is NOT added to
    `refreshInstalledOptionalModules` (`packages/db/src/customer-optional-refresh.ts`). Adding it would change what the
    existing `real_use_action=install` does in production: its report would gain a line for this module and it would call
    one more migrator. Nothing needs the refresh: this module replaces no fingerprinted function, so no later real-use file
    has to reach it. A later file of this module is installed by `stage_marks_install` again.

## Consequences

- A customer can see "Visit · Not needed" (after the later Room PR) only when a named staff member recorded it with a reason
  after a fresh check, in a workspace on the same side as the request, and only while no visit stage was entered.
- Staff can undo; the full history stays.
- The detail route of one request gains one savepoint, one presence check and one indexed lookup. Lists gain nothing.
- This is a fourth installer that refuses unless the real-use ladder is current (ADR-079 side effects); it is an install,
  never a safety control, so that refusal blocks nothing urgent.
- The installer report gains one line, `mission_stage_mark_migrations: not installed`, on every run, as each optional
  module before it did. No existing action writes anything different.

## Rejected options

- A new action on `app.mission_command`: full mission form, mission version bump (conflicts with concurrent edits), and it
  mixes a display fact with the status machine.
- Replacing `customer.private_request_detail` or `customer_private.request_result` with a hash-checked edit: touches the
  hottest customer read and texts later modules fingerprint.
- Deriving "not needed" from the status graph: a derivation is not a record, and the Room row forbids inferring a stage.
- A customer-side mark: the stage plan is the team's work.
- A control row and enable step: nothing shows until a staff member writes a mark, and the install is the owner's gate.
- Columns named `state` or `status`: `status` would leak the mark into every event payload; `mark` says what it is.

## Rollback

First step: do not merge or mount the Room and staff PRs, or set `CORRIDRA_UX_ACCOUNT_V18=false` once they exist.
`rollback/0001_hide_mission_stage_marks.sql`: one DO block, takes `pg_advisory_xact_lock(hashtext('corridra:migrations'))`,
refuses changing nothing unless `app.mission_stage_marks_installed()` exists and
`mission_stage_mark_migrations.applied` records `0001_mission_stage_marks.sql`, then drops
`app.mission_stage_marks_installed()` and `customer.request_stage_marks(uuid)` and revokes INSERT on
`app.mission_stage_mark` from `corridra_runtime`. The detail route then answers exactly as before (presence check fails).
Table, rows, events and the registry row stay (append-only, harmless when unread). Run it only through a further reviewed
forward step; reinstalling needs a new reviewed forward file.

## Required acceptance

A1 to A8 of the PR 1 build plan, each with a positive, a denial and a recovery case: database and RLS, installer, route
and service, workflow inputs.
