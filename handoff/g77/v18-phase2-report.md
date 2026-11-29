# v18 Phase 2 builder report at rotation (claude/home-v44, head a409229d, tree clean, pushed no force)
Commits: c1c3cb2a sidebar Business group, Acting for in header, Search Your Work. a409229d WIP Home: data helpers and Showing-business line (not wired); also restores literal `customerJourneyLinks(move)` asserted by tests/integration/journey-mode.test.ts, as `(!v18 || mode ? customerJourneyLinks(move) : []).map(...)`.

## Gap-spec items (file:line at a409229d)
- 1.1 New Request capsule, plus icon, action fill, v18 only: DONE (components/ux/customer-rail.tsx:64-70, customer-rail.css end, customer-bar.css end). 1.2 already matched.
- 1.3 Business group: DONE (lib/ux/customer-navigation.ts customerBusinessLinks, customerV18Here ~270-305; customer-rail.tsx V18SideNav ~330; components/customer-shell.tsx business ~215). Business pages still pass tab="more"; sidebar corrects marked row from the address client-side.
- 1.4 No Your Journeys / Groups with v18 on: DONE (Journey switcher stays when journey modes are on). 1.5, 1.6 matched.
- 2.1 Acting for in header before Search: DONE (server read in components/ux/acting-for.tsx, handed via acting-for-store.ts; ActingForMenu in acting-for-menu.tsx placed at customer-header.tsx:24-28; below 640 px label is screen-reader only, name truncated; stays in header on phones).
- 2.2 Start a Request uses --action: DONE (acting-for.css .acting-for-go).
- 2.4 Acting for filters Home and My Work: PARTLY. Built: cookie corridra_business path /account (lib/ux/acting-for-choice.ts); ?business= wins; only the person's own business ids count; lib/ux/acting-for-server.ts actingForView; "All Businesses" choice; BusinessNote quiet line (acting-for-menu.tsx end). NOT DONE: no list filters by it yet.
- 2.5 Search Your Work field: DONE (customer-search.tsx, lib/ux/customer-search-status.ts triggerV18, customer-search.css end). 2.6-2.9 matched.
- 2.10 Listen: DONE per owner ruling 3 (already hidden; comment quotes ruling, utility-menus.tsx:189-190).
- 2.3 and Personal everywhere: NOT AVAILABLE STATE (no Personal row drawn).
- 3.1-3.6 Home: NOT DONE, WIP. Committed helpers: app/account/move/journeys.ts workItemOfTask, inProgressOf; lib/ux/account-v18-words.ts; lib/work-items/load.ts routeOf (route only with v18 on); types.ts route. Parked files (now in handoff/g77/v18-home-wip/): move-v18.tsx (two-column component; move-v18.css never written), greeting.tsx ("· acting for <b>"), home-page-wiring.diff (move/page.tsx: actingForView, taskBusiness, taken, progress, businessNames).
- 4.x My Work, 5.x Room, 6.2, 7.x Companies, 8.x Delegations hub, 9.x Organise, 10.x Participate, 11.x Request assistance, 12.x My Businesses, 13.x Plan and Invoices, 14.x More, 15.x phone bottom bar: NOT DONE.
- NEEDS SERVER items (2.3, 4.5, 5.8, 5.10, 5.12, 6.3, 6.4, 7.5, 8.3, 9.8, 11.4, 12.5, 12.6, 13.3, 14.2): no new controls; honest states untouched.

## Baselines and test expectations
- Moved baselines: none in Phase 2 (Phase 1 cee42dca did move the language freeze by +3 English keys and untranslated counts +3 via LANGUAGE_FREEZE_WRITE=1, tests/integration/language-base.test.ts; reviewer must rule; name the three keys room.lens.files, room.lens.messages, room.lens.details in the PR).
- Changed expectation for reviewer ruling: tests/integration/customer-search-ui-source.test.ts "the button is mounted once, first in the tools row": regex now allows <ActingForMenu /> before <CustomerSearch />; also asserts the shell keeps {v18 ? <ActingFor /> : null}.
- New tests in tests/integration/account-v18-nav.test.ts: Business group gates, current-row marking, no Journeys/Groups in v18 nav, Acting for address-then-cookie with planted/stale ids ignored, business filter, cookie string, header order and action fill.
- ui-direction rows amended: none yet. customer-account-v18.md update: not done.

## Receipts (worktree work/, lost with container)
At c1c3cb2a: typecheck 0; test:docs 138/138; design 41/41; vitest journey-mode, customer-sidebar-counts, account-v18-nav, new-design-switches-off, customer-search-ui-source, revamp-cx2-move 127/127; eslint and prettier clean. Not rerun at a409229d. No PostgreSQL, browser, e2e or screenshots.

## Next builder, in order
1. Stamp; rerun the related vitest set at a409229d.
2. Finish Home: apply home-page-wiring.diff (or rebuild); MoveView props business, taskBusiness, progress, businessNames; with v18 on use v18JourneyWords, filter unread replies and cards by business, render MoveV18Columns with AttentionCards and ProgressList instead of Today card, lanes, Latest card; add progress hrefs to linkedAbove; BusinessNote when a business is chosen; write move-v18.css.
3. Production Home is Your Move (/account/move): CORRIDRA_UX_NAV and CORRIDRA_UX_MOVE default off in code, but the 25 Oct ledger records the nine CORRIDRA_UX_* switches on in production. Build both homes consistently.
4. Carry the request reference with v18 on; changing load.ts reference line breaks journey-mode.test.ts:206 (pins source text): move that assertion deliberately and report.
5. Then: My Work, Room (horizontal stage bar showing "Not tracked yet" with a hook for the ADR-0097 record; underlined tabs; back-arrow context line), Companies, Delegations hub, Organise, Participate, Request assistance, My Businesses, Plan and Invoices, More, phone bottom bar (LeftNavFrame narrow='tabs' with a v18 five-item bar below 1024 px only when journey modes are off; raise Pocket above it; My Businesses and Plan and Invoices stay in More on phones).
6. Docs: amend ui-direction rows quoting v18-owner-rulings.md, scoped to v18: ruling 1 (Type scale / Superseded capsule row, Navigation, Keep and Do-not lists bottom bar, Programme Room stages, Room, Progress as words, No repeated links, Forms, Your Move, Customer sidebar); ruling 3 (Top bar, Step two principle 5); ruling 4 (Glossary journey words). Then update customer-account-v18.md.

## Guardian G77 answers to the builder's open questions
1. Journey words: apply Buying / Selling / Delegations on v18 surfaces; non-English catalogues keep their current values (native review open); with v18 at "false" today's words stay.
2. Phone bottom bar vs Journey switcher: keep the drawer when journey modes are on (builder's plan accepted).
