# Option D action inventory (Phase 0)

Base: main e8ad1841, authority stamp auth-3ac2ddb4f938. Docs only: no application code was changed.

## Method

`INVENTORY.csv` expands `COVERAGE.csv` (43 rows) to action level. It was built from source with `rg` and range reads, not from the prototype. Sources swept: `apps/web/app/operator/**` (workspace sections, mission room tabs, inbox, owner, invoice-issuer, supply, view-as, sign-in and recovery pages), the staff API routes (`api/workspace/[action]`, `api/team-control/[action]`, `api/team-work/[action]`, `api/supply/[action]`, `api/move/staff`, `api/outreach/[action]` and the named `api/workspace/*` routes), `lib/ux/team-map.ts`, `lib/workspace-navigation.ts`, `lib/ux/page-pattern.ts`, `team-desk-v41.ts`, `team-inbox.ts`, `team-today.ts` (read for gating only), `team-help.ts`, `team-flags.ts`, `lib/operator-urls.ts`, `operatorReturnTo`, `packages/domain/src/index.ts` permissions, `lib/ux/step-up.ts`, and the SQL that repeats freshness (`0001_identity_tenancy.sql:95-99`, plus the supply, network, trust, accounting, delivery, AI and customer module migrations).

Conventions: `component_file:line` is relative to `apps/web/` unless it starts with `packages/`. Every line number was located by a script that fails if the pattern is missing. A role gate is copied from `permissions`, a section `roles` list or a SQL `member_role(...) IN (...)`. Where only the UI or only a comment gave the gate, the cell says so or says "verify". "owner pending, out of Phase 0/1" marks package CHANGE rows 5, 8, 9, 10, 12, 14, 17, 26 and 30 wherever a row would need them.

`option_d_destination` uses the ten labels of the brief. Inbox is under Commercial work. All tools is an index, never a landing; it holds only rows with no better home (authenticator, sign-in, own problem reports, help, the index itself).

## Counts

143 lines, 142 rows (plus header). Rows per destination: Today 4; Commercial work: Missions 20; Commercial work: Meetings 4; Commercial work: Inbox 8; Delegations 3; Network: Companies 20; Network: Supply 13; Network: Helpers 12; Business: Money 11; Business: Reports 8; Business: Routes & settings 14; Business: Team & access 7; Business: System status 5; All tools index 13.

Every COVERAGE screen id has at least one row (S01 to S24b, S03a to S03h, X02, X03). X01 (contributor) is covered by S12-11 and S12-12 as a link and a listing of the separate contributor scope, not a staff action.

## Verified facts

- Fresh authenticator window: 5 minutes. `app.fresh_mfa()` checks `a.verified_at>now()-interval '5 minutes'` (`0001_identity_tenancy.sql:95-99`). The package figure is correct. The UI side is `step-up.ts` (401 `STEP_UP_REQUIRED`, one retry).
- Five staff roles: owner, admin, operator, reviewer, viewer (`role` enum, `packages/domain/src/index.ts:10`).
- Workspace sections: 18 entries in `workspaceSections`. Menu v3 reaches 17 of them (Authenticator is in the avatar menu), plus Today (`home`) and the owner page. Code comments call this "the seventeen places"; the count of 18 is the figure to use. All 18 have an address word in `operatorSlugs`. Ten reserved segments exist as their own pages (owner, setup, signin, forgot-password, reset-password, view-as, problem-reports, supply, invoice-issuer, inbox).
- TEAM_DESK_V41: it gates menu v3 only when `CORRIDRA_UX_SHELLS_V2` is also on (`operator/layout.tsx:41-42`). It is not live-by-default (off unless exactly "true"). Without it the menu is Navigation v1 (`teamMap`), or `deskMap` when `CORRIDRA_UX_OPERATOR_DESK` is on. Nothing in the switch grants or removes access. The Inbox page and Supply pages exist with their own routes whether or not the switch is on.
- DNC and suppression writers: (1) `POST /api/supply/block`, owner, admin, operator, no fresh check, works while the module is paused (`0002_supply_sources_and_candidates.sql:653`); (2) `communication` action `optout` (owner, admin, operator); (3) public `POST /api/outreach/unsubscribe` (token, no sign-in, `buyer_optout`); (4) organisation takedown `POST /api/workspace/organisation-suppression` (suppresses and shows again; catalogue visibility, owner or admin link reviewers, fresh MFA, no screen). Lifters: `POST /api/supply/lift`, owner and admin only, fresh MFA in both the route (`requireFreshLift`, `supply-candidates.ts:513`) and SQL (`:674`, `p_mfa=true`); organisation "show again" in (4). No lifter for `communication_optout` was found in this sweep.

## Discrepancies and gaps

1. S05e "paid services / company links": staff endpoints do exist, found by this sweep. Paid services are `customer-service-requests` and `customer-billing` (inside Reports today, `delivery-experience.tsx:631-643`); company link review is `customer-organisation-links` (inside Companies, `workspace.tsx` near `<CompanyLinkReview`). They are not in the Inbox today. An Inbox contextual tab over them is new work (row 5, owner pending, out of Phase 0/1). Rows S05e-01 to S05e-03.
2. S06 Delegations staff overview: not in source: new work. Only the programme applications read (S05c) and the customer-side delegation pages exist. Rows S06-01 and S07-01 record the gap.
3. S07 programme detail for staff: not in source: new work.
4. S24b "escalation": no escalation path beyond Report a Problem and the help menu was found; "locate exact route" resolved to `/operator/problem-reports` (own reports, new, by reference). Any escalation or SLA is not in source: new work (row 10, owner pending, out of Phase 0/1).
5. S01 denied/unavailable counts and the withdrawal read before authorisation: not in source as a feature (row 12, owner pending, out of Phase 0/1).
6. S02 bulk assignment and self-claim: not in source (row 9, owner pending, out of Phase 0/1). Today only the individual `assign` action exists.
7. S03g/S02 combined reply plus stage advance: not in source (row 14, owner pending, out of Phase 0/1). Accepted quote withdrawal amendments (row 17) and helper direct contact (row 26) likewise not in source. Meeting answers and delegation status "real manual path" (row 30) is not in source as a staff overview.
8. S13b Dashboard destination: COVERAGE names three homes (Money, Business overview, System status Dashboard). Menu v3 puts Dashboard under Status. This inventory places it under Business: Money; owner to confirm.
9. S14 real invoicing controls (`customer-real-invoicing.tsx`) are mounted in Reports, not beside the Invoice issuer page. They are placed under Money here; the split of the billing hub is new work.
10. Orphans to watch: `organisation-source-rights`, `organisation-link-closed-claims`, `organisation-link-redaction`, `organisation-suppression`, `network-rule` and `commercial-origin` have staff API routes but no caller found in `app/operator`. They are listed so they are not lost; whether to give them a screen is an owner decision.
11. Role mismatches to confirm: `config.manage` is owner only in `permissions`, while Settings and Control Center pages and several SQL gates allow owner and admin (S16-02). The erasure queue comment says `members.manage` (owner only) but the SQL (`0001_account_closure_and_erasure.sql:187`) and UI use owner and admin (S05b-01). The owner page text says owners and admins. Unverified roles are marked "verify" in the CSV (Moves commands, `network-assess`, `network-rule`, `ai-connect`, `operations-preview`, `research` reverse).
12. Mission room tabs exist only at `/operator/missions/[missionId]` with `CORRIDRA_UX_MISSIONS_V2`; any other section word or missing switch is a plain not found (`[missionId]/page.tsx:37`). Tab ids are `overview, requirements, companies, quotes, meetings, delivery, replies, history`.
13. The `[section]` route uses address words only with `CORRIDRA_UX_SHELLS_V2` and `CORRIDRA_UX_OPERATOR_URLS`; otherwise only `/operator#<id>` addresses work. With team desk v4.1 on, old Settings queue addresses redirect to the Inbox (`inboxHrefForOldAddress`).
