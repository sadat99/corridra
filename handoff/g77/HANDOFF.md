# Guardian handoff G77 -> G78 (29 Nov 2026). Transport branch claude/option-d-shell; never merge it.
Role: Guardian for Option D lanes 2-4 and customer account v18 (PR 712). Main dc1894dc. Stamp auth-35961e6a8215 at main (re-run corridra-authority before new work). Ledger verify PASS. Read also handoff/HANDOFF.md (G76) for earlier rulings; this file supersedes it where they differ.

## Owner words this session (first hand, 29 Nov 2026, verbatim)
- "review this 100% corrcetly and find differences" (on the PR 712 owner message).
- "dont break em-dash rule, but update the current site as per the redesign proposal 100% correctly. keep exisitng thing where redesign didnt suggest anything new. we just got things done, but we were waiting for this redeisgn"
- Chose "Both, customer first": take over claude/home-v44, fix defects, build remaining canvas items, review, merge; the option said "Keep the v18 off switch unless you confirm no switch". The owner supplied the canvas (g77/v18-canvas/Home_V18_Account.dc.html).
- Canvas conflicts: ticked all four: canvas wins on all visual layout, "not needed" stages (UI waits for a server record), drop Listen in the signed-in header, canvas journey words. Full text: g77/v18-owner-rulings.md.
- Visit stage jump case: "Not tracked yet (Recommended)", with the stated defaults (g77/skipped-stage-plan.md, last section).
- "Rotate 100% correctly and safely, also launch parallel builds with appropriate models to finish fast 100% corrctly"
- Standing: 19 Nov merge-after-checks rule; 3 Nov branch count below 9; 26 Nov "always use sonnet 5.5 medium, high and opus only when the works sensitivity requires that".

## Branches and heads (8 of 8; cap below 9)
main dc1894dc | claude/option-d-today 5574c9db (Lane 2 PR 2, WIP untested) | claude/option-d-network ee2715d0 (Lane 3 PR 2) | claude/option-d-business 73bce2fa (Lane 4 PR C) | claude/home-v44 a409229d (PR 712 draft, v18) | claude/option-d-shell (this transport) | 2 dependabot. No PRs opened by G77.

## Builder sessions G77 launched (one per PR, each in its own container; report to G78)
- Lane 2 PR 2 (Opus): continue from g77/lane2-rotation-report.md. Open draft PR, FULL route.
- Lane 3 PR 2 (Opus): continue from G76 report; merge main after Lane 2 merges, keeping both installer blocks.
- Lane 4 PR C (Opus): continue from G76 report.
- PR 712 v18 (Sonnet, high effort; reviewers Opus): continue from g77/v18-phase2-report.md and g77/v18-gap-spec.md.
Each runs its own squad (authority, builder, verifier, 2 reviewers + refute, designer audit for visible work), opens/updates its draft PR, and reports READY with exact-head CI to G78. G78 merges, in order Lane 2, then Lane 3, Lane 4, PR 712, each on exact-head green, and verifies the deploy.

## Open items for G78
1. Lane 2: reviewers rule on (a) reusing the counts read for the withdrawal flag vs a reader-parity guard line, (b) the existing reader-parity classification and documentation-map entry, (c) audit-fixes-operator-ui.spec.ts:293 failure. B5 ADR wording falls to the scribe or Guardian.
2. PR 712: reviewers rule on the language freeze +3 (keys room.lens.files, room.lens.messages, room.lens.details) and the customer-search-ui-source.test.ts expectation change. ADR is 0096. Phase 1 put extra v18 additions behind CORRIDRA_UX_ACCOUNT_V18 so "false" restores today's pages (accepted by G77).
3. Skipped-stage record (ADR-0097, g77/skipped-stage-plan.md): PR 1 server starts when a branch slot frees (Lane 2 merge auto-deletes its branch). Then PR 2 Room (after 712), PR 3 staff button (Lane 2 mounts), and an ADR-071 amendment PR for "Not tracked yet". Production install only on the owner's word.
4. Records PR (scribe) last, on this branch restarted from main: everything G76 listed plus 712, lanes 2-4, the rotation, the Option D package status line and PLAN_STATUS row, the v18 spec status line, ADR index rows 094-097.
5. Owner items: owner/page.tsx:88 vs :104-117 security check; production installs (operator_assignment, operator_delegations, stage marks); native review open.
6. Max 4 builder sessions at once (operating rules). Each lane container needs its own local PostgreSQL (KNOWN_ISSUES KI-15).

## Must not (unchanged from G76 plus)
No production install, switch or env change without the owner. Real payments and D01-D08 closed; outreach and money live only on "live". Native review open. No guard baseline raises without a reviewer ruling and the file's documented procedure. Do not touch PRs 601, 527. No em or en dashes in user-visible text. Never ship canvas sample names (Amina, Acme Textiles). Do not build v4.3 designer item 15. Never pkill on a shared machine. Never two writers on one branch.

## Files in handoff/g77/
brief-g77.md (lanes brief), brief-t5-v18.md (v18 brief), lane2-review-a/b.md, lane2-fixes.md, lane2-rotation-report.md, v18-gap-spec.md, v18-owner-rulings.md, v18-phase2-report.md, v18-home-wip/ (parked Home files), skipped-stage-plan.md, v18-canvas/ (canvas, runtime, shoot.cjs; serve the folder and screenshot).
