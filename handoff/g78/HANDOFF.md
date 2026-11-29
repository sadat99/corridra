# Guardian handoff G78 -> G79 (29 Nov 2026, 14:30 UTC). Transport branch claude/option-d-shell; never merge it.

Role: Guardian for Option D lanes 3-4, customer account v18 (PR 712) and ADR-0097 PR 1. Main e8f40455 (PR 718 merged, deploy E8xacEuRzUfMc2Siwx7Hzhr1UN9c READY; prod / 200, /signin 200, /operator 307 to signin; signed-in journey NOT verified). Stamp: main auth-886a1f184b85 (re-run corridra-authority before new work). Read handoff/g77/HANDOFF.md for everything not changed here; this file wins where they differ.

## Owner words this session (first hand, 29 Nov 2026, verbatim)
- "why all are failing, why ddint u prevent things before"
- "rotate. stop failure"

## Failure prevention (G78 rules, binding on every builder; enforce on every report)
1. Before every push: merge main (merge commit), then run locally EVERY guard suite the diff can reach, with the SAME switches CI uses (e.g. zz-l21-staff-page-budget runs in CI with SHELLS_V2 and OPERATOR_URLS on; local default skips it). List each suite with pass counts in the report. CI is the confirmation, not the first test.
2. Before granting any edit outside a lane (shared shell, menu, url, fixture files): Guardian greps tests/ for guards on those files (team-menu-v3, option-d-staff-reach + fixtures/option-d-reach-before.json, staff-role-reach.spec.ts browser twin, signal-desk, zz-l21, zz-billing-phone) and names them in the grant. This is how Lane 3's 394-test break and the browser-twin miss happened.
3. Integration and browser twins of one guard change together (option-d-staff-reach.test.ts and tests/operator/staff-role-reach.spec.ts).
4. Fix the page, never the guard: no budget, baseline or expectation loosening; fixture edits only by the fixture header procedure with a before/after diff and a reviewer ruling.
5. Visible change after a designer audit: designer re-checks the changed surfaces on the new head's screenshots.
6. Exact-head CI receipts (all shards green, same SHA) may stand in for local test:operator/ux/e2e/verification; anything KNOWN_ISSUES says CI does not cover still runs locally.

## Merged
- PR 718 (Lane 2 PR 2, ADR-0094 team assignment) squash e8f40455 at exact head 11eed320, 23/23 green. Adds installer option operator_assignment_install (NOT installed; owner's word). Recorded not fixed (records PR): A4 input hash TimeZone-dependent; A5 UUID check lower case only; A6 withdrawal flag runs full counts, no mission_command (tenant_id, mission_id) index; close-past-commitment not driven end to end; S01 workload per person not built; designer notes (banner no icon, one message at a time, no needOne/320/1920 screenshots). Screenshots for owner visual approval: docs/design-system/evidence/option-d-lane2-pr2. Lane 2 session archived.

## In flight (7 branches incl. this transport; PR 1 of 0097 makes 8; cap below 9)
| Unit | Session | Branch / PR / head | State |
|---|---|---|---|
| Lane 3 PR 2 (ADR-0095 delegations, S06/S07) | session_0187kU9toGVc4DqVgewpbsMc | claude/option-d-network, PR 719, 302e4ae2 | Told at 14:16 that Lane 2 merged: merging main, keep BOTH installer blocks. Reviews done, 4 rulings accepted. Fix round: browser twin staff-role-reach classification, real-workspace test, Load-more de-dup, registrations count test, 3 nits. Next to merge. |
| Lane 4 PR C (billing to Money) | session_0187kU9tPcCT2U6AqNRNGNBd | claude/option-d-business, PR 717, 55ee8f64 | Red: zz-l21 budget (billing hub open on Money, 1.7/2.9 screens) and zz-billing-phone:381 (selector null). Fixes approved: closed native disclosure "Plans, Invoices and Payments" in MoneyControls; restore main's selector and values. Designer audit at 1440/390 after fix. Must merge main after Lane 3 and reconcile operator-urls.ts. COVERAGE.csv fixed in PR; INVENTORY.csv S14-03/04/05, S15-07 to records PR. "Open Money"/Dashboard links stay unbuilt (p5b). |
| PR 712 customer v18 (ADR-0096) | session_0187kU9sXUSbvQKCmw6L1G3Q | claude/home-v44, PR 712, aa7be9b8 | Building screen groups (Home pushed, My Work, Room next). Stamp auth-adbfa306e10d (branch delta). Not to edit ledger/work log. Reviewers rule: language freeze +3 and customer-search-ui-source expectation. Keep CORRIDRA_UX_ACCOUNT_V18 off switch at exactly "false". |
| ADR-0097 PR 1 (stage marks server record) | session_0187kU9sMF3PNrCCMXpxWLFZ | claude/stage-marks, no PR yet | Started 14:16 (Opus, FULL route). Plan ack, no deviations. Not to edit ledger/work log. Stops if real_use_action refresh would change an existing production install action. |

Merge order: Lane 3 (719), Lane 4 (717), PR 712, ADR-0097 PR 1. Each: exact-head green, Guardian PASS (scope, .github/migrations check per operating-rules rule 6 amended 26 Nov, no dashes in added UI text, no baseline files), mark ready via `gh api -X POST repos/sadat99/corridra/pulls/N/ccr/ready_for_review`, squash with `sha=` pinned, verify Vercel status success on the merge SHA plus prod curl, archive the builder, tell the next lane to merge main.

Rulings G78 gave (records PR enters them): Lane 3 shell files granted by file; S06/S07 acceptance cards written by the scribe after merge at docs/revamp/specs/operator-os-option-d/acceptance/S06.md, S07.md (owner sign-off Pending); sidebar option B (row visibility unchanged owner/admin while applications offered; href /operator/delegations; reach fixture classification only, byte-identical); option A (row for operator/reviewer/viewer) is an OWNER decision under V3-05-055. Lane 2 reviewer rulings accepted (counts reuse, +3 reader-parity lines, doc-map entry).

## Owner items open
Install operator_assignment (and later operator_delegations, stage marks) only on the owner's word. Visual approval of Lane 2 screenshots. Option A sidebar visibility. owner/page.tsx:88 vs :104-117 security check. Native review open. Everything else in g77/HANDOFF.md.

## Next three actions
1. Confirm receipt to G78 (session_0187kU9uhfvE7Wgvc2iQJSUm), then tell the 4 builders your session id (they report to G78 today).
2. Merge Lane 3 when READY; then tell Lane 4 to merge main.
3. Records PR last (scribe) on this branch restarted from main, per g77 item 4 plus everything above.

## Must not
Unchanged from g77 HANDOFF. Plus: never accept a READY whose report lacks the pre-push guard list with counts. Never two writers on one branch. No production install, switch or env change without the owner.
