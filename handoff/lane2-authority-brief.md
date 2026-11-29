# Authority Brief A: Option D Lane 2 (Today, assignment, mission room)
Produced by corridra-authority, 29 Nov 2026. Written to file by Guardian G76 from its report (condensed, content unchanged).
STAMP: auth-35961e6a8215. BASE: main 878f889 (PR 711 merged); drift none; ledger verify PASS.
Guardian decisions that bind this lane: lanes-guardian-decisions.md in this folder.
TASK CLASSES: visible UI; auth/RLS/money/events/migrations (rows 9, 10, 17 change authority and data; row 14 sends mail and moves stage); product.
SCOPE: IMPLEMENTATION.md S01 Today (My work / Team operations / Business overview), S02 Missions list, S03 mission room 8 tabs; approved CHANGE rows 8, 9, 10, 12, 14, 17 (owner 29 Nov 2026 "Option D: approve 5, 8, 9, 10, 12, 14, 17, 26, 30"), each within the limits its row states.

OWNER DIRECTIONS: 29 Nov "2- no need of switch. 3-yes. 4-yes, show me visually for approval . 5-ok."; 29 Nov approval above; "Deploy appropriate builders to finish everyhting first."; "go ahead, run all phases in parallel"; 28 Nov Option D selected; 19 Nov merge after all checks and reviews; 12 Nov and 3 Nov "full pre-approval for everthing iincluding necessary migration" (installer only); production install or switch only on the owner's word; 3 Nov branch count below 9.

FOLLOW: docs/revamp/specs/operator-os-option-d/IMPLEMENTATION.md §3, §4 S01-S03, §5 rows 3, 8, 9, 10, 12, 14, 17, §6 lane 2; INVENTORY.csv/INVENTORY.md (evidence: re-check each anchor); docs/revamp/specs/team-desk-v4-1.md decisions 2-5 and Preserve list (keep centred dialogs, four-queue rules); docs/agents/ui-direction.md and operating-rules.md (binding); AGENTS.md, apps/web/AGENTS.md (read node_modules/next/dist/docs before Next code); PLAN_STATUS.md, docs/implementation/current-plan.md.
SUPERSEDED: team-desk decision 1 (Option D); the 28 Nov off-switch rule for Option D.
IGNORE: PROTOTYPE counts and any invented counts (11/14/15 unverified: read only through an authorised aggregate path); DONE/HISTORICAL docs; old ledger snapshots.

REQUIREMENTS (run node scripts/v3-context.mjs requirement ID): V3-02-053, V3-03-003, V3-03-011, V3-05-008, V3-05-026, V3-05-007, V3-06-014, V3-09-091, V3-09-003, V3-03-005, V3-07-022.
ADRS IN FORCE: 0016, 0026, 0068, 0069, 0073, 0059 (View As audited, fresh auth), 0092, 0093, 0003, 0004, 0005.
NEW ADR REQUIRED (0094): bulk assignment authority (owner/admin, per-record version, reason, audit, no self-claim); service target and next-action versioned history; accepted-quote amendment/cancellation with recorded consent; row 12 read vs sensitive freshness rule (never touch SQL app.fresh_mfa() five-minute checks); row 14 combined send and move with exact partial result and no double send.

CLOSED GATES: production install or switch only on the owner's word; migrations via the reviewed installer; real payments and payouts closed; exact money; append-only history and audit; PR 607 switch install and reassigning the 11 live missions on the owner's word only (build the tool, do not run reassignment); five-minute fresh MFA kept; real outreach needs "live" (row 14 uses the existing send path, test mode); native review OPEN (English fallback); screenshots for the owner's visual sign-off.

REVIEW ROUTE: FULL, Opus for sensitive review. Split PRs: (1) presentation (Today views, Missions filters, mission-room next step); (2) migration and authority (bulk assign, service target, next action, ADR); (3) rows 14 and 17. Guardian PASS before each merge.

MANDATORY GATES: node scripts/gate.mjs over pnpm format:check, lint, typecheck, test, build, test:integration, test:e2e, test:ux, test:operator; real DB integration and RLS tests (expected-version races, retry, role revocation); deep links and per-role union old/new; no-AI fallback; tests/design-system-guard.test.mjs; installer tests (tests/workflow-inputs.test.mjs, install-customer-modules integration); node scripts/check-git-branch-budget.mjs <branch>; page acceptance card per S01, S02 and S03 tab; widths 320-1920, keyboard, axe, 200% zoom, forced colours. UX against a production build (KI-18). PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome.

FILE OWNERSHIP (exclusive):
- apps/web/app/operator/today.tsx, today-desk-parts.tsx, operator-entry.tsx, page.tsx
- apps/web/app/operator/missions.tsx, mission-moves.tsx, mission-quotes.tsx, mission-replies.tsx, mission-hint.ts, mission-withdrawal-note.tsx, commercial-mission.tsx, reply-review.tsx, reply-review.css, reply-handoff.css, record-changes.tsx, opportunities.tsx, review-settings.tsx, specification-requests.tsx, decision-disclosures.tsx, operator-overview.css
- apps/web/app/operator/[section]/page.tsx and apps/web/app/operator/[section]/[missionId]/**
- apps/web/app/operator/workspace.tsx, workspace-types.ts, desk-sections.tsx (shared hub: Lane 2 owns)
- apps/web/app/api/team-work/[action]/route.ts, app/api/move/**, app/api/workspace/[action]/route.ts; new app/api/team-assignment/**, app/api/team-today/**
- apps/web/lib/ux/team-today.ts, team-pin-counts.ts, mission-status-words.ts, next-move.ts
- packages/domain/src/missions.ts, commercial-missions.ts, commercial-arrangements.ts, moves.ts, opportunities.ts, reply-review.ts, plus new assignment/service-target/next-action domain files
- new packages/db/operator-assignment-migrations/** and packages/db/src/operator-assignment-migrate.ts; matching services in packages/auth/src
- installer registration: scripts/install-customer-modules.ts, tests/workflow-inputs.test.mjs, scripts/qa/local-install.ts, scripts/operator-browser-server.ts, .github/workflows/install-customer-modules.yml
- new words file apps/web/lib/i18n/ws/ws-lane2.ts; tests tests/operator-lane2/**, tests/integration/operator-assignment*.test.ts
DO NOT TOUCH: shell lane files (team-map.ts, workspace-navigation.ts, page-pattern.ts, team-desk-v41.ts, components/ux shell files, desk-segments.tsx, app/operator/layout.tsx, operator-header.ts, operator-urls.ts, team-inbox.ts, shells.ts, palette.ts, ws-e.ts, app/operator/all-tools); Lane 3 files; delivery-experience.tsx and delivery.tsx (Business lane); guard baselines; records.

UNRESOLVED (settled by Guardian in lanes-guardian-decisions.md): mission room switch, "owner/manager", self-claim, consent mechanism. Still open: the 14/15 count and placeholder-owner definition (verify by authorised aggregate read, never hardcode).
MANDATORY READS: all of docs/agents/ui-direction.md; IMPLEMENTATION.md §3, §4 S01-S03, §5, §6; V3 contract and product vision once; docs/v3/KNOWN_ISSUES.md before debugging CI; operating-rules.md; INVENTORY rows S01-S03h.
