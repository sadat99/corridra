# Guardian handoff: G76 to G77 (29 Nov 2026)

Role: Guardian for Option D (Operator OS), lanes 1 to 4. Repo sadat99/corridra. Stamp auth-35961e6a8215, which was issued at main 878f889. Re-run corridra-authority at current main before new work; the stamp may change.

## State at handoff

- Main is dc1894dc. Live in production (Vercel READY, checked through the Vercel MCP list_deployments):
  - 713 Inbox tabs (24f3a93)
  - 716 Business B words (d081f6c)
  - 714 Today, Missions and mission room (3555d96)
  - 715 staff shell (dc1894dc, deploy dpl_4Q4H4tuLwQeEZqppHhqkQCYP59mm)
- Each one merged after two reviewers (one for the lean 716), one fix round and exact-head CI green (23 success, 1 neutral CodeQL).
- Owner visual sign-off, 29 Nov, first hand: "ok for now, will update them again soon with redesign." Treat it as approval for now; a redesign round is expected.
- Branches (8 of 8; the cap is below 9): main, claude/home-v44 (another session, DO NOT TOUCH), two dependabot branches, claude/option-d-shell (merged; this handoff rides on it), claude/option-d-today, claude/option-d-network, claude/option-d-business.
- The proxy refuses branch deletes (403). The owner deletes branches by hand.

## Work in flight (pushed as WIP at rotation; heads in the builders' final reports, appended below)

1. Lane 2 PR 2, on claude/option-d-today: migration plus authority (bulk assign, service targets, next-action versions, placeholder flag, freshness), with ADR-0094.
   - New installer module operator-assignment.
   - FULL review route: 2 Opus reviewers plus a verifier.
   - Production install only on the owner's word.
   - Build the reassignment tool but never run it.
2. Lane 3 PR 2, on claude/option-d-network: staff Delegations overview and programme detail (S06, S07), with ADR-0095.
   - New module operator-delegations.
   - Independent organisers are read-only and counts-only.
   - The installer registration is in its own additive block. Lane 2 owns those files; merge Lane 2 PR 2 first, or resolve the conflict additively.
3. Lane 4 PR C, on claude/option-d-business: all five billing blocks move from Reports to Money unchanged (Q1 option b).
   - X1/X4 edit Lane 2 files, X2/X3 edit shell files, X5 edits tests and CSS. All are granted.
   - FULL route, Opus.
   - The mission room no longer mounts the hub; record this in COVERAGE.
- For each: open a draft PR (repo template plus attribution), subscribe, run 2 reviewers plus the verifier on the frozen head, do one fix round, merge at an exact-head green SHA, then verify the deploy.

## Open findings and decisions to carry

- Shell, recorded deviations:
  - At 1440x900 with every optional row on (Supply plus Programmes), Collapse Menu sits 42 px below the fold; All Tools stays in view.
  - The header breadcrumb is named "You are in", with aria-current="location" off the row's own page. This is a Guardian ruling. Amend the phase-1 UI spec in records; English-only, native review open.
  - First-paint breadcrumb flicker is not fixed.
  - The drawer label is now the translated header.menu.
- Lane 2 PR 1, recorded deviations:
  - The flags route keeps the Missions list on its switch (production is "true").
  - There is no request reference in the room header and no kind filter.
  - The reviewer default is My Work with the Review group first.
  - The worst-case Team view makes 4 to 8 reads.
  - The "Not updated since" field is a text YYYY-MM-DD input; native date inputs trap Tab in the Q-04/Q-01 verification test.
- Lane 3 PR 1: the Inbox shows 4 tabs plus More (Paid services, Company link requests). The words in ws-lane3.ts and ws-lane4.ts are direct imports, not registered in messages.ts (registering would raise language-base baselines).
- Hand-offs:
  - After Lane 3 PR 2 merges, the shell's Delegations row moves from /operator/inbox?tab=applications to /operator/delegations (a lib/ux/team-map.ts change).
  - palette-paths.ts:10 has a stale comment saying it 404s without the MISSIONS_V2 switch.
  - The `.ux-team-second` margin rules remain in operator-overview.css and owner-page.css.
- For the owner or records:
  - company-link-review.tsx:298-300 says "reviewer access" inside an owner/admin-only Inbox.
  - The owner page fresh-check comment does not match the code (owner/page.tsx:88 against :104-117). This needs a separate security check.
  - Erasure queue and config.manage role mismatches: confirm them, do not change them.
  - The programme cancellation gap and six orphaned staff API routes go to the owner.
  - Defects in home-v44 (PR 712, another session): fake Files/Messages lens tabs, the untrue "Stages can be skipped", an em dash and a wrong lens key. Raise them when PR 712 comes for review.
- Records not yet written (the scribe owes this):
  - A ledger, PLAN_STATUS and work-log entry for 711 (the ledger still says "PR 711 draft"), and for 713, 714, 715 and 716 with SHAs and deploy ids.
  - ui-direction.md Shared components rows for TeamBreadcrumb and the All Tools page.
  - The phase-1 spec amendments above.
  - Register IMPLEMENTATION.md and the README status.
  - It needs a branch slot. claude/option-d-shell is merged and free once this handoff is read, so restart it from main for the records PR.

## Owner words that apply (verbatim, 29 Nov unless dated)

- "2- no need of switch. 3-yes. 4-yes, show me visually for approval . 5-ok."
- "Option D: approve 5, 8, 9, 10, 12, 14, 17, 26, 30"
- "Deploy appropriate builders to finish everyhting first."
- "go ahead, run all phases in parallel"
- "start lane 4 business now"
- "start lane 2 pr2 and lane 3 pr2 now"
- "start lane 4 pr c now."
- "rotate safely and correctly"
- The customer v18 lane is paused: "let her update it more with other things, we will go back and work when she tells me to do."
- 19 Nov: "u must merge and deploy and continue by yourself upon all checks and reviewes".

## Lessons from G76

- Never run a verifier and a builder in the same worktree at once; the rebuild corrupted the verifier's run.
- Builders must run the e2e verification suite (tests/e2e/verification, every project) before pushing; CI runs it.
- Check branch activity before advising deletion; claude/home-v44 was active.
- GitHub write access dropped to read-only mid-session and came back after the owner reconnected. If a push gets a 403, check `gh api repos/sadat99/corridra --jq .permissions.push` and tell the owner.

## Must not

- No production install, switch or env change without the owner's word.
- Real payments and payouts stay closed, and D01-D08 stay closed. Outreach and money go live only on the owner's word "live". The native review gate stays OPEN.
- Do not raise guard baselines.
- Do not touch PRs 601, 527 or 712, claude/home-v44, or apps/web/app/account/**.
- Do not build v4.3 designer item 15.
- Do not claim AI-researched route facts are verified.

## Next three actions

1. Read this folder's lane plans and briefs, then re-stamp with corridra-authority.
2. For each pushed WIP branch, finish it with a builder (one per worktree), then open the PR and run 2 reviewers plus the verifier.
3. Run the scribe records PR on claude/option-d-shell, restarted from main.

## Files in this handoff folder (handoff/ on branch claude/option-d-shell; never merge this branch)

- lanes-guardian-decisions.md
- lane2, lane3 and lane4 authority briefs and build plans (with Guardian answers)
- adr-0094-draft.md, adr-0095-draft.md
- phase1-ui-spec.md

## Correction found at rotation
- The owner enabled "Automatically delete head branches": delete_branch_on_merge is true. Merged branches are now removed by GitHub, so the earlier "proxy 403" item is solved; close it in records. That removed claude/option-d-shell and claude/option-d-today. Both are re-created only as needed (handoff, Lane 2 WIP).

## Builder final reports at rotation

### Lane 4 PR C (claude/option-d-business, head 73bce2fa, WIP, gates unfinished)
- Done:
  - The billing hub moved from delivery-experience.tsx (Reports and the mission Replies tab) to Money under Commercial progress. Gates, the StepUpReads group, block ids and bodies are unchanged; one label changed to "Sample Invoices".
  - X2: operator-urls billing addresses go to workspace-commercial.
  - X3: an invoiceIssuer flag from invoiceIssuerEnabled(); the link is owner-only.
  - X4: the today.tsx sectionLink.
  - X5: the tests pinning billing in Reports, including tests/integration/option-d-staff-reach.test.ts (a PR 715 file, treated as covered by the X5 grant).
  - New: lane4-money.spec.ts (18), lane4-money-addresses.test.ts, and lane4-money-roles.test.ts (real DB). 16 of 17 operator tests and 7 integration tests fail on old code.
- Passed: format, lint, typecheck, test (138), build, design and guard suites, focused integration (710), real-DB money suites (87), lane4-money (18). The focused operator run had 2 own failures, now fixed.
- Remaining:
  1. Full test:operator (customer-search-ui 169/177 failed; check them against main).
  2. Full test:integration.
  3. The e2e verification suite.
  4. test:ux on a production build.
  5. test:e2e.
  6. Evidence on the real page.
  7. The PR, 2 Opus reviewers plus the verifier.
  8. COVERAGE.csv rows S13a, S14 and S15-07 updated to the Money home; the mission room no longer mounts the hub; the INVENTORY addresses are stale.
- Open decisions:
  - The "Open Money" link is not built: it broke the p5b "menu is the one path" rule.
  - The "Facilitated Trade" and "Programme Economics" Dashboard links are not built.
  - Two stale "Delivery section" comments are left in today.tsx.
  - Cold-load #billing-invoices may scroll off as content loads; check it with zz-today W3-8.
- Screenshots: shots-lane4-c (not in the repo).

### Lane 3 PR 2 (claude/option-d-network, head ee2715d0, main dc1894dc merged in, no PR yet)
- Built:
  - Module operator-delegations: 0001_staff_programme_desk.sql (additive, 2 runtime read functions, actor check, counts only, a missing optional module leaves the field out).
  - Service staff-programme-desk.ts, permission programme.desk.read owner/admin, domain staff-delegations.ts.
  - GET /api/team-delegations/[action].
  - Pages app/operator/delegations/** (overview with 3 views; programme pages with 5 tabs).
  - ADR docs/adr/0095-staff-delegations-helper-contact-manual-records.md: section 1 built, not installed; sections 2-4 Proposed.
  - Installer choice operator_delegations, in its own additive blocks.
  - Tests: 46 integration, 19 operator, 12 ux. They fail on old code.
- Gates before the merge:
  - format, lint, test, build, design: pass.
  - Integration: 8394 pass / 7 fail. 4 are KI-15 environment failures; 1 passed on rerun; the rest are fixed.
  - Operator lane3: 88/88.
  - ux: 996 pass (the failures were environment issues or are fixed).
  - e2e: 883/0.
- Remaining:
  1. Re-run all gates on ee2715d0, plus the verification suite (build with CORRIDRA_UX_FAIRS=true).
  2. Shell hand-off: point the sidebar Delegations row at /operator/delegations, add the pages to deskOwnPages / page-pattern, let operatorReturnTo accept the addresses, and fix current-row lighting.
  3. Records and S06/S07 acceptance cards.
- Rulings needed (G76 view: the new-route rows in ux-baseline and readability-baseline are the same pattern as the All Tools rows in PR 715, with no existing number raised; acceptable, but the reviewer confirms):
  - tests/integration/revamp-g5-session-gate.test.ts got staff-programme-desk.ts added to its named staff modules list. Reviewers must rule whether this weakens the guard.
- The production install of operator_delegations waits for the owner's word.
- Owner gap: no stored programme cancellation state, so no Cancelled filter.
- INCIDENT: the builder ran `nsenter -n pkill -f "next start"`, which killed every matching process on the machine (ports 3191, 3192, 3194, 3100). This broke the standing "no pkill on shared servers" rule. Other builders' test servers in this container may have died mid-run; rerun any receipts taken around 10:00-10:10 UTC. It does not reach production or other containers.

### Lane 2 PR 2 (claude/option-d-today, head e0bf65f0, main dc1894dc merged in, no PR yet)
- Built:
  - Module operator-assignment, file 0001_operator_assignment.sql:
    - 4 append-only tables with RLS and no runtime writes;
    - app.bulk_assign_missions: owner/admin plus fresh_mfa; the role is re-checked under a lock; idempotent replay; per-mission outcomes ASSIGNED/STALE/CLOSED/UNCHANGED/REFUSED/NOT_FOUND; no self-claim;
    - set_mission_service_target and set_mission_next_action, both versioned with stale handling;
    - mission_assignment_flags;
    - operator_today_counts (not_installed, never 0);
    - trigger mission_target_due.
    - app.fresh_mfa() is untouched; a test checks it.
  - Installer choice operator_assignment_install (INSTALL_APPLY=yes), in its own block.
  - OperatorAssignmentService and the /api/team-assignment/[action] route.
  - UI: Team Operations tiles and exceptions, the Assign Missions dialog (per-record results, "N of M assigned."), and the mission room's Set Commitment, Change Next Action and History tab.
  - ADR docs/adr/0094-team-assignment-targets-freshness-and-quote-amendments.md; rows 14 and 17 are decided but built in PR 3.
  - Nothing installed and no live mission reassigned.
- Gates:
  - format, typecheck, lint, test (138), build: pass.
  - Integration: 8451 pass; 4 KI-15 environment failures; 1 fixed.
  - Focused integration and operator after the merge: 73/73 and 65/65.
- Remaining:
  1. test:ux on a production build, test:e2e, and the e2e verification suite on all projects (stopped for rotation; also possibly hit by the pkill incident).
  2. Full operator suite, to settle workspace.spec.ts:2485.
  3. CI.
  4. PR on the FULL route with 2 Opus reviewers plus the verifier.
  5. Records and acceptance cards.
  6. Production install and live reassignment: owner's word only.
- Deviations:
  - operator-browser-server.ts is unchanged.
  - Guard edits: one reader-parity classification line in revamp-g1-reader-parity.test.ts (reviewer to rule) and a documentation-map entry.
  - New outcome REFUSED.
  - Workload per person is not built.
  - The placeholder flag adds a "created by service principal" condition beyond Q5.
  - No withdrawn-missions tile.
- Open decisions:
  - Whether the Assign Missions dialog goes in the ui-direction Shared components table (records).
  - Whether operators should see the "past commitment" count.
- Merge order note: Lanes 2 and 3 both add installer blocks. Merge Lane 2 PR 2 first, then merge main into Lane 3 and keep both blocks.

## Worktrees and environment
- All work is pushed. The old container's worktrees, local Postgres and scratchpad screenshots (shots-lane2-pr2, shots-lane3-pr2, shots-lane4-c) are not carried over. Builders in the new session must re-take the screenshots.
