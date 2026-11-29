# Authority Brief B: Option D Lane 3 (Delegations, Inbox, Network)
Produced by corridra-authority, 29 Nov 2026. Written to file by Guardian G76 from its report (condensed, content unchanged).
STAMP: auth-35961e6a8215. BASE: main 878f889 (PR 711 merged); drift none; ledger verify PASS.
Guardian decisions that bind this lane: lanes-guardian-decisions.md in this folder.
TASK CLASSES: visible UI; auth/RLS/events/migrations (new staff reads, helper contact consent); product; release.
SCOPE: IMPLEMENTATION.md S04 Meetings board (row 30 only), S05 Inbox (row 5: Paid services and Company link requests tabs over existing staff endpoints customer-service-requests, customer-billing, customer-organisation-links), S06/S07 new staff Delegations overview and programme detail, S08-S12 Companies/Sources, Supply/DNC, Helpers; approved rows 5, 26, 30 (owner 29 Nov 2026 "Option D: approve 5, 8, 9, 10, 12, 14, 17, 26, 30"), each within its row's limits.

OWNER DIRECTIONS: as Lane 2, plus: row 26 limit stays ("Direct helper contact only for explicit authorised scope, consent/confidentiality and approved channel; default staff coordination"); real outreach needs the owner's word "live" (23 Nov: test mode first); row 30 "no fake Coming soon" is LOCK/CHANGE.

FOLLOW: IMPLEMENTATION.md §4 S04-S12, §5 rows 5, 18, 26, 27, 30, §6 lane 3; INVENTORY.csv rows S04*-S12* (evidence, re-check); team-desk-v4-1.md decisions 2-5 and Preserve (four Inbox queues keep their order; Inbox under Commercial work); ADR-084, 085, 090, 093; docs/agents/ui-direction.md, operating-rules.md, PLAN_STATUS.md, AGENTS.md, apps/web/AGENTS.md.
SUPERSEDED: team-desk decision 1; the off-switch rule for Option D; the ledger's earlier "build none of them before it" line (by the 29 Nov approval).
IGNORE: PROTOTYPE counts; old ledger snapshots; DONE/HISTORICAL plans.

REQUIREMENTS: V3-02-053, V3-02-074 (organiser revenue is not Corridra revenue), V3-02-045 to 048, V3-05-038, V3-05-040, V3-04-083, V3-03-011, V3-08-021, V3-04-024, V3-05-007; run requirement on each ID under the Network and Supply headings.
ADRS IN FORCE: 0052, 0055, 0079, 0082, 0083, 0078, 0085, 0084, 0075, 0043, 0047, 0080, 0090, 0028 (independent review), 0018 (controlled introductions and meeting truth), 0059 (no impersonation), 0003-0005.
NEW ADR REQUIRED (0095): staff Delegations read projection over canonical programme services (independent organisers read-only, no private participant values); row 26 helper direct-contact scope and consent model; row 30 manual records if persisted. Row 5 needs no ADR if it only mounts existing endpoints under current role enforcement.

CLOSED GATES: real outreach and helper contact test mode until "live"; no payout activation; scanning deferred (keep labels); native review OPEN; no staff impersonation of customers; independent organiser applications read-only for staff; no private participant quote/contact/contract values in shared programme views; DNC and suppression never merged by name, manual contact never bypasses suppression; production install of new modules only on the owner's word.

REVIEW ROUTE: FULL, Opus for sensitive review. Split PRs: (1) Inbox tabs; (2) Delegations read and ADR; (3) Network pages; (4) rows 26 and 30.

MANDATORY GATES: as Lane 2, plus RLS and denial tests per role including direct denial and no count/body leak before auth on the Inbox; independent organiser read-only test; DNC plus outreach opt-out enforcement test; contributor identity-separation test; page acceptance card; branch budget check.

FILE OWNERSHIP (exclusive):
- apps/web/app/operator/inbox/** ; problem-report-queue.tsx, problem-reports/**, erasure-queue.tsx, programme-application-queue.tsx, helper-interest-list.tsx, customer-service-requests.tsx, customer-billing.tsx (reuse as Inbox tabs only), company-link-review.tsx
- apps/web/app/operator/network.tsx, counterparties.tsx, counterparties.css, country-list-picker.tsx, country-options.tsx, country-name.tsx, sources-panel.tsx, evidence-panel.tsx, contributor-invitations.tsx, access.tsx, meeting-board.css, meeting-columns.ts, outreach-send.ts, contact-not-sent.ts
- apps/web/app/operator/supply/** ; apps/web/lib/supply-screens.ts, source-ledger.ts, programme-application-queue.ts, problem-report-queue.ts
- apps/web/app/api/supply/**, outreach/**, helper-interest/**, network/**, and the separate route files under app/api/workspace/{customer-service-requests, customer-billing, customer-organisation-links, organisation-*, customer-erasure-queue, problem-reports, programme-applications} (NOT app/api/workspace/[action]/route.ts, Lane 2)
- new app/operator/delegations/** (section word via the Guardian/shell), app/api/team-delegations/**, app/api/team-network/**
- packages/domain/src/counterparties.ts, counterparty-profiles.ts, supply-sources.ts, new staff programme read domain files; packages/auth/src/helper-interest.ts and matching programme services (read-only reuse of customer programme code)
- new packages/db/operator-delegations-migrations/** and src/...-migrate.ts if needed (installer registration via the Guardian after Lane 2 merges)
- new words file apps/web/lib/i18n/ws/ws-lane3.ts; tests tests/operator-lane3/**
DO NOT TOUCH: shell lane files; Lane 2 files (incl. workspace.tsx, workspace-types.ts, desk-sections.tsx: send mount diffs to the Guardian; installer registration files); delivery-experience.tsx and delivery.tsx (Business lane; moving Reports mounts is Phase 4); lib/ux/team-inbox.ts (shell; ask the Guardian for menu labels or counts); guard baselines; records.

UNRESOLVED (settled in lanes-guardian-decisions.md): approved channel, row 30 inventory-first, Meetings board owner, orphaned routes. Still open: production values of any CORRIDRA_UX_* switch gating helper-interest or Inbox mounts beyond those read (ask the Guardian); erasure queue role mismatch is confirm-not-change.
MANDATORY READS: all of docs/agents/ui-direction.md; IMPLEMENTATION.md §4 S04-S12 and §5; V3 contract and vision once; ADR-084, 085, 090, 052, 079; INVENTORY.md discrepancies 1-3, 7, 10; docs/v3/KNOWN_ISSUES.md.
