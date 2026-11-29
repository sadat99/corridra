# Authority Brief (G77, 29 Nov 2026) STAMP: auth-35961e6a8215, base main dc1894dc

Same stamp as the prior lane briefs (git show origin/claude/option-d-shell:handoff/lane{2,3,4}-authority-brief.md); those still hold with these corrections.
Drift: none (77 documents). Lane heads e0bf65f0 (today), ee2715d0 (network), 73bce2fa (business) each contain main.
TASK CLASSES: T1 Lane 2 PR 2 auth/RLS/migrations + product. T2 Lane 3 PR 2 visible UI + migration + RLS. T3 Lane 4 PR C visible UI + money (FULL, Opus). T4 records.

OWNER DIRECTIONS IN FORCE
- 29 Nov: "2- no need of switch. 3-yes. 4-yes, show me visually for approval . 5-ok."
- 29 Nov: "Option D: approve 5, 8, 9, 10, 12, 14, 17, 26, 30"
- 29 Nov: "ok for now, will update them again soon with redesign." (visual sign-off for merged screens)
- 28 Nov: Option D selected.
- 23 Nov: "all must be live and commercially ready, ignoring what i deferred intentionally like scanning etc."; "no gates should be closed". Real payments and D01-D08 NOT opened. Outreach and money in test mode until the owner says "live".
- 19 Nov: "u must merge and deploy and continue by yourself upon all checks and reviewes"
- 3 Nov: "always keep the branch count below 9"; "full pre-approval for everthing iincluding necessary migration" (installer only).
- Guardian (not owner): shell replaces menu v3 unconditionally; row 16 keeps every independent-review rule.

FOLLOW
- docs/V3_LEDGER.md; docs/agents/ui-direction.md (binding; Option D row ~line 109; Shared components; How to build; Definition of done); docs/revamp/specs/team-desk-v4-1.md decisions 2-5 and Preserve list; docs/agents/operating-rules.md rule 6; docs/PLAN_STATUS.md; docs/implementation/current-plan.md; ADR 0093, 0064, 0092; AGENTS.md, apps/web/AGENTS.md.
- Guardian rulings on files and scope: handoff/lanes-guardian-decisions.md G1-G12; lane2-build-plan Q1-Q7; lane4-build-plan answers 1-8 (Q1 option b; X1-X5 granted, precondition met).
- FOLLOW OPEN PHASES ONLY: PLAN_STATUS customer billing ADR-060..065 (real invoicing open; sample plans, invoices, simulated payment stay sample). Option D phases 0,1 merged; 2,3,4 in flight.
EVIDENCE ONLY: operator-os-option-d/INVENTORY.csv, INVENTORY.md, COVERAGE.csv (re-check each anchor against code); v4-1-conformance.json; Nov 24 counts.
IGNORE: team-desk decision 1 (replaced by Option D); the 28 Nov off-switch rule for Option D only; ledger "build none of them before it"; TEAM_DESK_V41 as a shell gate; earlier builder model rules.

REQUIREMENTS (PARTIAL unless noted): V3-02-053 assign responsibilities; V3-03-003 shared engines; V3-05-008 owner/admin role controls; V3-05-026 commercial stages; V3-09-091 NOT VERIFIED amend forward; V3-02-074 organiser revenue is not Corridra revenue (T2); V3-05-027 invoices and cash (T3); V3-04-026 NOT VERIFIED security and audit; V3-04-085 NOT VERIFIED founder/admin. Prior briefs' other IDs still apply.

ADRS IN FORCE: 0093; 0064 real invoices independent approver; 0092 issuer details owner-only; 0084, 0090, 0059, 0028, 0018, 0016, 0026, 0068, 0069, 0073, 0003-0005. 0094 (T1) and 0095 (T2) are Proposed on branches; not in force until merged; acceptance is owner judgement (record as "Proposed, built, not installed; acceptance owner judgement", like ADR-078). 0095 amends ADR-084 S6 location forward.

CLOSED GATES / OWNER-ONLY
- Production install or switch only on the owner's word. Migrations through the reviewed installer; test install only (G12).
- T1: build the reassignment tool, never run it. No self-claim (G3). Owner/admin only. app.fresh_mfa() five-minute check unchanged.
- T2: independent organisers read-only and counts-only; no private participant values.
- T3: real payments closed; money live only on "live"; invoice approval stays independent; keep every functional switch exactly as the source has it (G5), incl. CORRIDRA_INVOICE_ISSUER.
- Native review stays OPEN. Do not raise guard baselines. Do not touch PRs 601, 527, 712, claude/home-v44, apps/web/app/account/**. Do not build v4.3 designer item 15. Do not claim AI-researched route facts verified.

GUARDIAN G77 RULINGS ON UNRESOLVED ITEMS
1/2. Scribe (T4) adds a Document status line and PLAN_STATUS row for the Option D package and fixes the stale 711/ledger rows.
3. Phase-1 UI spec amendments land in operator-os-option-d/IMPLEMENTATION.md §3 (scribe, T4).
4. Merge T1 before T2; T2 then merges main and keeps both installer blocks additively.
5. Later HANDOFF wins: ws-lane3/ws-lane4 words stay direct imports; do NOT register them in messages.ts.
6. 0094/0095 merge as Proposed; acceptance is the owner's.
7. owner/page.tsx:88 vs :104-117 mismatch goes to the owner; not changed in these PRs.

MANDATORY READS: ui-direction.md binding sections in full; IMPLEMENTATION.md §3-§6 for the lane's screens; docs/v3/KNOWN_ISSUES.md before debugging CI.

LOCAL MACHINE RULES (G77)
- 4 CPUs, one shared local PostgreSQL 16 already running on 127.0.0.1:54329 (db corridra_test, creds in .cache/part03-local.json; jit=off). Do NOT initdb, stop or restart it. Never pkill/killall or kill processes you did not start; stop only your own server by its PID.
- Run heavy suites sequentially, never two browser suites at once. Browser path: PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium (or whichever exists). Use --trace off.
- Before committing: git checkout docs/implementation/evidence docs/v3/phase-4 docs/design-system/evidence/ux-repair-2026-10-29 (KI-15).
