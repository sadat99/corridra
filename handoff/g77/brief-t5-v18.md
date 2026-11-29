# Authority Brief T5 (G77, 29 Nov 2026): take over PR 712, customer account v18
STAMP: auth-35961e6a8215 (origin/main dc1894dc). The branch 28622cd2 stamps auth-16c3518b82d6 only because of its own docs/adr/README.md and ui-direction.md edits; merge main in first.
BASE: claude/home-v44 at 28622cd2 (author salma-exe), behind main by #714 and #715.
TASK CLASSES: product, visible UI, documentation.

OWNER DIRECTIONS IN FORCE (latest first)
- 29 Nov, first hand to G77: "Both, customer first": take over claude/home-v44, fix the defects, build the remaining canvas items, review, merge. The chosen option said "Keep the v18 off switch unless you confirm no switch". Also: "dont break em-dash rule, but update the current site as per the redesign proposal 100% correctly. keep exisitng thing where redesign didnt suggest anything new".
- The redesign proposal is the uploaded canvas Home_V18_Account.dc.html (scratchpad/v18-canvas/), owner-supplied in this session. It is a REFERENCE MOCKUP: replicate its values in the repo's own components and tokens; do not copy markup.
- 29 Nov ledger: "2- no need of switch" is Option D ONLY.
- 28 Nov (ui-direction.md:33): new designs are live by default with an off switch at exactly "false"; applies to CORRIDRA_UX_ACCOUNT_V18.
- 19 Nov: "u must merge and deploy and continue by yourself upon all checks and reviewes". 3 Nov: branch count below 9.

FOLLOW: docs/agents/ui-direction.md in full (28 Nov rule in its main-text form, Copy row "no em dashes", Room row "a stage with no record is \"Not tracked yet\", never Done or Later", Customer sidebar, Customer locked look, checklist, CI guard); docs/revamp/specs/customer-experience.md, home-work.md, journey-modes.md, ui-ux-v4-1.md, v4-2, v4-3 wherever v18 adds nothing new; docs/revamp/specs/README.md; docs/implementation/current-plan.md; AGENTS.md; apps/web/AGENTS.md; i18n: keys are stable, a translation replaces a value, never a key; non-English catalogues carry English until a native reviewer signs off.
EVIDENCE ONLY: docs/revamp/specs/customer-account-v18.md (no status line; re-check every claim against code); ADR-0094 v18 server contracts (Proposed).
IGNORE (no source): the branch's "owner then said no switch" text in ui-direction.md:33, customer-account-v18.md line 3 and the ADR status line; the ledger line listing claude/home-v44 as frozen.
REQUIREMENTS (NOT VERIFIED): V3-04-028 simple mode never exposes information on mode change; V3-04-086 switch context without duplicate accounts; V3-07-026 no role-switching leakage between tenants.
ADRS: 061 Plan and Invoices are samples and keep "sample". The v18 ADR is renumbered to 0096 (0094 = Lane 2, 0095 = Lane 3), with its index line and documentation-map entry.
CLOSED GATES: no production install or switch change without the owner; native review OPEN; real payments closed; server work in the ADR is not built here: keep honest not-available states; merge only after the full gate and reviews.
UNRESOLVED (owner): "write ADR and exact specs, not SQL" has no repo source; record as session words or drop the quote. The Organise wizard step words are NOT frozen by any rule: changing values with the same keys and updated tests is allowed.
CANVAS VS RULE CONFLICT TO RESPECT: the canvas shows a stage "Visit · not needed". ui-direction Room row binds: a stage with no record is "Not tracked yet". With no server record of skipped stages, show the existing honest state, never "not needed", and list this as an owner item.
