STAMP: auth-35961e6a8215 (matches `node scripts/authority.mjs stamp` on claude/operator-os-d-phase0, head e6c97b2)

SPEC: Operator OS Option D, Phase 1, staff shared shell and navigation. Contract: UI/UX.v4 with v4.1 (`docs/agents/ui-direction.md`, read in full, 732 lines). Page bodies are not redesigned in this phase.

Read: ui-direction.md; IMPLEMENTATION.md sections 3 to 6; INVENTORY.csv and INVENTORY.md; the prototype HTML, CSS and `Today_preview.png`; `team-map.ts`, `team-frame.tsx`, `team-sidebar.tsx`, `team-nav.css`, `team-utility-menus.tsx`, `team-second-level.tsx`, `desk-frame.tsx`, `app-header.tsx` and `left-nav.tsx`.

Not read: `Mission_preview.png` (a page-body screen, so out of Phase 1), and the live app (read only, nothing run). I did not check the copy of `wse.team.nav` or the exact `NotificationsPanel` label, so those are marked "keep" or "confirm" below.

## Decisions (Guardian G76, 29 Nov)

Final. These replace the five open points of the first draft.

1. Delegations is shown to owner and admin. Its one row, "Programmes", opens `/operator/inbox?tab=applications` (existing read-only list, S06-02, gate `programme.applications.read`) and lights Programmes, not Inbox. `menuItemForAddress` changes so that exact address lights Programmes. The real staff Delegations overview and programme page are Phase 3 (INVENTORY S06-01 and S07-01 are "not in source: new work"; anything beyond the applications list is reported MISSING, never shipped).
2. The staff All Tools page is `/operator/all-tools` (new reserved segment in `operator-urls`; the builder checks it against `reservedOperatorSegments`). Never a landing, sign-in default or `operatorReturnTo` target.
3. Both: the page segment strip (`TeamPageSegments`, unit D4) becomes unconditional (same strip, no new design), and All Tools lists every permitted place, so none is orphaned.
4. Cobalt is the `--ac-cobalt` token (#2856C5, AC/1). No hex is written; the `#234aa2` in IMPLEMENTATION section 3 is not used.
5. The header notifications accessible name is renamed from "Inbox" to "Notifications". Tests that select it by "Inbox" change.

Builder fallback kept from the first draft: the Workspace select is one `<select>` mounted once, in the header at 1024 and wider and at the top of the drawer below that. If that is awkward, keep it at the top of the sidebar at every width (as today) and show the workspace name as text in the header.

## SCREENS

| Route | Purpose | Entry points that must keep working |
|---|---|---|
| Every staff page that shows the shell (`teamSidebarShown`): `/operator`, `/operator/<section word>`, `/operator#<section id>`, `/operator/missions/<id>`, `/operator/inbox`, `/operator/supply/**`, `/operator/owner`, `/operator/invoice-issuer`, `/operator/problem-reports/**` | Shared frame: sidebar, header, drawer, denied note | All 18 section ids and address words, old fragments, `?workspace=`, `?tab=settings-*`, `#problem-report-queue`, `#workspace-navigation` (opens the drawer), `operatorReturnTo` allowlist. No target may resolve to `/operator/all-tools`. |
| `/operator/all-tools` (new) | Index of every permitted place. Never the landing. | Sidebar row "All Tools" |
| Sign-in, setup, forgot and reset pages | Stay on the plain frame (unchanged) | |

Preserved ids and hooks: `id="workspace-navigation"` with `tabIndex=-1`, `id="operator-workspace-select"` (label "Workspace"), `data-menu` on the nav (builder may rename it to a stable attribute and update tests), and `role="group"` plus `aria-labelledby` per group.

## LAYOUT

Navy chrome (`--ac-navy`), light working surface (`--paper`). The header is solid and sticky and uses `--header-h-phone` (60 px) on a phone. All tokens, no raw colours.

**1440 (and any width of 1024 or more)**
- The sidebar is always visible at 17 rem (existing `left-nav`). It collapses to icons, a device-only choice, and scrolls with the page on a painted navy column, as today.
- Top to bottom: the brand (navy, links to `/operator`); "Today" as a standalone row with no heading (a heading "Today" over a row "Today" is read twice); the headings Commercial Work, Delegations, Network and Business, each over its rows; a 1 px rule (`--ac-surface-navy-hover`); "All Tools"; the existing "Collapse menu" control.
- Rows are 44 px, with a 20 px `CorridraIcon` (1.5 px stroke) and a 16 px label (`--text-base`, weight 500, 600 when current).
- Headings are `--text-sm`, weight 500, in the existing colour mix on navy. Plain text in a `<p>`, not links.
- Fit: at most 14 rows plus 4 headings plus the brand fits 1440x900 with no scroll. The existing short-window gap tightening (`max-height: 60rem`) stays.
- Header, left to right: brand (over the navy column), Live or Preview chip (existing), breadcrumb (plain text), Search trigger (wide, with "Ctrl K", existing), Workspace select, Notifications, Language, Help, Account menu.
- Page body: content column unchanged. Scroll budget impact none; header height unchanged.

**1024 to 1439**
- Same as 1440. The Search trigger shrinks (11 to 35 rem). The `kbd` hint hides when its container is under 14 rem (existing container query).
- The breadcrumb truncates with an ellipsis and keeps the destination (the last part).

**768**
- Below 1024 the sidebar is the left drawer, opened by the header "Menu" button.
- Header is one 60 px row: Menu (icon plus word), brand, chip, breadcrumb (current destination only, truncating), then Search, Notifications, Language, Help and Account. Search is icon only below 900 px (existing). The shell name is hidden (existing).
- The Workspace select is at the top of the drawer.

**390**
- Header: Menu (icon plus word), brand mark, Live or Preview chip (ellipsis), Search (icon), Notifications, Account.
- The breadcrumb is hidden; the page `h1` carries the place.
- Language and Help move into the Account menu below 640 px (existing `ux-phone-only`).
- The drawer is navy edge to edge, with a 44 px close button, and scrolls inside itself.
- No bottom tab bar, no bottom action bar (binding).

**320**
- The existing menu v3 header rules carry over: the row never wraps, 4 px gutter, the status chip shortens, rem spacing is capped so 200% text does not push controls off the edge.

**All Tools page**
- A Record, queue or report page. Budget: 4 phone screens, 2.5 desktop, nothing hidden.
- At 390 one column, about 2.8 screens. At 768 two columns. From 1024 two columns beside the sidebar, about 1 screen.
- Structure: `h1` "All Tools", one lead line, then sections. Section heading `h2` (`--text-h2`). Each row is a 44 px-or-taller link with the place name, with the description as 14 px plain text under it (not inside the link text). Each place appears once.

## COMPONENTS

Reuse first (`rg -l` in `apps/web` before adding anything):
- `LeftNavFrame` / `left-nav.tsx` (drawer, rail, focus trap, inert, wide query).
- `TeamSidebar` with the menu v3 renderer (`TeamMenuV3`) as base. New data replaces `menuV3` in `lib/ux/team-map.ts`. Keep the `menuItemHref`, `menuItemForAddress` and `menuPaletteLinks` function shapes.
- `NavLink` (plain `<a>` for `#` addresses and non-workspace pages, `Link` otherwise).
- `app-header.tsx` (`ux-team-header`): `PaletteTrigger`, `NotificationsPanel`, `LanguageMenu`, `HelpMenu`, `TeamAccountMenu` (`OverflowMenu`, `MenuButton`).
- `AccessState kind="denied"` for the denied note.
- `TeamPageSegments` and `SegmentLinks` for segments (now unconditional).
- `OperatorIcon` over `CorridraIcon`.
- The `TeamWorkspace` switcher store (`team-desk-v41.ts`, `sortTeamWorkspaces`, `teamPageForWorkspace`) with its guarded change (the unsaved-entries question).

New (only because nothing fits):
- Breadcrumb: `TeamBreadcrumb`, small header text component using `menuItemForAddress` and the group labels. Plain text, last part `aria-current="page"`, an `ol` in `nav aria-label="Breadcrumb"`.
- All Tools page: built on the existing team page frame, using `menuGroupsFor` plus the expert places. Needs its own row in the "Shared components" table of ui-direction.md before use.
- Single workspace select mount (see Decisions).

Icon source: `CorridraIcon` only, no inline `<svg>`, no new icon needed.

| Row | Icon |
|---|---|
| Today | home |
| Missions | mission |
| Meetings | calendar |
| Inbox | inbox |
| Programmes | trip |
| Companies | company |
| Supply | library |
| Helpers | network |
| Money | progress |
| Reports | document |
| Routes & Settings | settings (sliders) |
| Team & Access | people |
| System Status | shield |
| All Tools | grid |

Header icons: search, help and the existing notifications icon.

Row data (replaces `menuV3`):

| Heading | Row | Leads to | Shown to |
|---|---|---|---|
| (none) | Today | `/operator` | all |
| Commercial Work | Missions | workspace-missions | all |
| Commercial Work | Meetings | workspace-meetings | all |
| Commercial Work | Inbox | `/operator/inbox` | owner, admin (same rule as `canTriage`) |
| Delegations | Programmes | `/operator/inbox?tab=applications` (lights Programmes, not Inbox) | owner, admin |
| Network | Companies | workspace-research | all |
| Network | Supply | `/operator/supply` | only while `CORRIDRA_SUPPLY_SOURCES` is on, signed in |
| Network | Helpers | workspace-network | owner, admin, operator, reviewer |
| Business | Money | workspace-commercial | per `placeAllowed` |
| Business | Reports | workspace-delivery | all |
| Business | Routes & Settings | workspace-settings | owner, admin |
| Business | Team & Access | workspace-controls (owner), else Audit (admin) | owner, admin |
| Business | System Status | workspace-operations, else Dashboard | per `placeAllowed` |
| (foot) | All Tools | `/operator/all-tools` | all |

- Gates: reuse `placeAllowed` and `placeAllowedStrict`. Do not derive permissions from visibility; the server still decides.
- Business has exactly the five items the owner named. No extra "Settings" row.
- Parent lighting for pages that are not rows: Control Center, Owner Controls and Assistance light Routes & Settings; Audit lights Team & Access; Operations, Dashboard, Health and Readiness light System Status; Sources and Claims and Evidence Review light Companies; Invoice Issuer lights Money (today it lights nothing); the Authenticator and Problem Reports light nothing (Account menu and All Tools); All Tools lights only on its own page.

## STATES

| State | Behaviour |
|---|---|
| Loading | Server render lists the rows every role may open (the role-unknown rule in `placeAllowedStrict`). Rows for the real role appear when the client role arrives, with no skeleton and no disabled or locked rows. Shell parts keep their room while pending (existing `data-pending` min-height). |
| Empty | No workspaces: no select, existing text "Workspace access is unavailable". A group with no permitted row draws no heading and no gap. All Tools always has at least Authenticator and the problem-report page. |
| Busy | While switching, the select is `disabled` (existing). |
| Error | A failed switch or workspace list read keeps the current workspace and shows the existing error. A failed read is never shown as an empty list or a zero. No counts in navigation (team desk decision 5: no number until the fresh authenticator check). |
| Denied | The page the server sends the person to shows the AccessState note (copy below). It reads the same whether the page exists or not. No sidebar row is drawn for a place the role cannot open. |
| Conflict | Switching workspace with unsaved entries: reuse the existing guarded question. No silent workspace change; typed input is kept. |
| Success | The new workspace opens, stale scoped data is cleared, every request is re-authorised. One polite visually hidden `role="status"` line: "Now in {workspace name}." |
| Switch off | There is no switch (owner, 29 Nov 2026, Option D row). The shell replaces menu v3 and the older menus unconditionally (Guardian G76). `CORRIDRA_UX_TEAM_DESK_V41` and `CORRIDRA_UX_OPERATOR_DESK` stop affecting the shell. Flag cleanup is the builder's. |

Role-omitted groups:
- A group with zero permitted rows is not drawn: no heading, no gap, no lock, no greyed row, no "ask your owner" hint. Row spacing is the same as for a full menu.
- A group with some rows shows only those.
- Operator, reviewer and viewer see a shorter menu. Viewer sees Today, Missions, Meetings, Companies, Reports and All Tools, plus any Business item `placeAllowed` grants.
- Never "5 of 5". Hiding is convenience only; a direct link still goes through the server.

Denied copy (final, English):
- Label (existing `AccessState` word): "Access required".
- Body: "This page is not available with your role in this workspace, or the link is out of date. You are now on Today."
- Second line: "If you need access, ask a workspace owner."
- Pages that cannot send the person to Today (Inbox, Supply, Invoice Issuer, Owner Controls): the same, without the sentence "You are now on Today.", plus one text-link action "Go to Today".
- Replaces the old "This section is unavailable for your current workspace role, or the link is outdated. You are on Today. Ask your workspace owner to review your membership." Uses `role="alert"` (existing behaviour), first in `<main>`, before the page title.

## COPY

No em dashes. Action and menu labels are Title Case, written in the text (never CSS `text-transform`). Group headings are Title Case too (17 Nov rule: menu labels are Title Case); the owner's lower-case "Commercial work" is the destination name, shown as "Commercial Work". Existing sidebar words ("Sources and claims", "People and companies") are not Title Case, so some existing selectors change. The Title Case browser test covers public pages only.

New strings are English-only keys, marked `lang="en"` on translated pages (existing `english()` helper); native review still open. Existing keys `wse.team.today`, `wse.team.missions`, `wse.team.companies`, `wse.team.meetings` keep their translations. Catalogue file: `apps/web/lib/i18n/ws/ws-e.ts`.

Word catalogue, sidebar
- Navigation accessible name: keep the existing value of `wse.team.nav`.
- Rows: Today, Missions, Meetings, Inbox, Programmes, Companies, Supply, Helpers, Money, Reports, Routes & Settings, Team & Access, System Status, All Tools.
- Headings: Commercial Work, Delegations, Network, Business.
- Drawer and rail (existing, keep): Menu, Close Menu, Collapse Menu, Expand Menu.
- Workspace: label "Workspace", link "All Workspaces" (existing).

Word catalogue, header
- Brand name: existing.
- Chip: Live / Preview, with the existing "Status" label.
- Breadcrumb aria-label: "Breadcrumb". Examples: "Today"; "Commercial Work / Missions"; "Network / Companies"; "Business / System Status"; "All Tools".
- Search: "Search", hint "Ctrl K" (existing). Dialog placeholder and scopes: existing. Never "Find a screen or record".
- Notifications: accessible name "Notifications" (renamed, Decision 5).
- Language, Help: existing.
- Account menu: "Account menu"; entries "Your access: {Role}", Authenticator, Your Problem Reports, Sign Out ("Signing Out…" while busy), all existing. No invented initials; the avatar keeps the `people` icon.
- Status line after a workspace change: "Now in {workspace name}."

Word catalogue, All Tools (name, then one plain line)
- Page title: "All Tools". Lead: "Every page you can open in this workspace."
- Today: Today "Your work and what needs action."
- Commercial Work: Missions "Open, assign and move customer missions."; Meetings "Plan meetings and record what happened."; Inbox "Problem reports, erasure requests and applications."
- Delegations: Programmes "Read delegation programme applications."
- Network: Companies "Search companies and their records."; Sources and Claims "Check where company facts came from."; Evidence Review "Review evidence before it is trusted."; Supply "Supplier sources and candidates."; Do Not Contact "See and manage contact blocks."; Helpers "Helper invitations, tasks and reviews."; Helper Area "Open the helper side of Corridra." (only if entitled)
- Business: Money "Fees, quotes, invoices and cash."; Invoice Issuer "Set the details shown on invoices."; Reports "Prepare, review and share reports."; Routes & Settings "Route facts and workspace settings."; Control Center "Route readiness and release checks."; Owner Controls "Restricted setup for the workspace owner."; Assistance "Choose how assistance tools may be used."; Team & Access "Members, invitations and roles."; Audit "See who did what and when."; Operations "Check sent messages and retry failures."; Dashboard "Operations overview."; Health "Check that services are running."; Readiness "See what is ready to start."
- Account: Authenticator "Set up or reset your sign-in code."; Your Problem Reports "Problems you reported and the answers."

Denied note: above. "Operator OS" and "Option D" never appear in the interface. Use "Helpers" (never "contributor") and "Corridra Network".

## ACCESSIBILITY

Roles and names (for test selectors too)
- Sidebar: `nav`, accessible name of `wse.team.nav`, `id=workspace-navigation`. Navigation, not a menu: no `menuitem` roles.
- Each group: `role="group"` named by its heading (a `<p>`, not a heading level).
- A row is a link whose accessible name equals its visible words; the icon is decorative.
- Current row: `aria-current="page"` on its own address, `aria-current="true"` when a child, segment or other page inside it is open.
- Workspace: a `<select>` labelled "Workspace".
- Header: a `<header>` landmark. Breadcrumb: `nav` "Breadcrumb", an `ol`, last item `aria-current="page"`.
- Collapsed rail: visible label hidden but kept as accessible name; `title` is only a supplement; group names stay for screen readers and a rule marks each group start (existing).
- Account menu: `OverflowMenu`.
- All Tools: one `h1`, section `h2`s, lists of links.

Focus and keyboard order (Tab; plain links, no roving focus or arrow keys)
- 1024 and wider: skip link, brand, Workspace select (if in header), Search, Notifications, Language, Help, Account menu, sidebar rows top to bottom, All Tools, Collapse Menu, main.
- Below 1024: skip link, Menu, brand, Search, Notifications, Language/Help/Account, main. Drawer open: focus moves in to the Workspace select first, then the rows; the close button is last. Tab and Shift+Tab are trapped.
- Escape or a scrim tap closes the drawer and returns focus to Menu. Following a link closes it. Growing past 1024 closes it. The page behind is `inert` while open (existing). `#workspace-navigation` opens the drawer (kept).
- Ctrl K opens the palette: permitted places and the existing missions and companies reads only; never bodies the role cannot open; uses the new group words.
- Visible focus: 3 px outline in `--ac-paper`, offset 2 px, on navy; 3 px `--focus` elsewhere. The builder checks the drawer's overflow never clips the ring.

Targets
- 44 px for rows, the select, every header control, drawer close and collapse buttons, All Tools rows, at every width.
- Labels wrap, are not cut; rows grow at 200% text and zoom (`min-height`, never fixed height).

States (never colour alone)
- Hover: fill `--ac-surface-navy-hover` (stronger than today's `--ac-surface-navy`). Never the only way to reach anything.
- Active: fill `--selected` (= `--ac-cobalt`) with white text plus a 3 px white inline-start stripe (mirrored under `dir="rtl"`), weight 600. The stripe stays because cobalt against navy is about 2.4:1 and the Stronger Colours setting relies on it (`comfort.css`). White on cobalt is expected above 4.5:1; the builder measures and attaches the ratio.
- Focus: as above.

Contrast
- Heading text on navy, text on the hover fill, header text on a solid surface: WCAG 2.2 AA. Run axe at 320, 390, 768, 1024, 1440, 1920.
- No cobalt text or fill on navy except the selected row's fill described above.

Reduced motion (system setting or Less Movement)
- Drawer open and close, rail collapse and hover or selected changes show only the end state. Otherwise each motion is under 300 ms (`--dur` 160, `--dur-step` 260) with `--ease-product`. Nothing animates on its own.

Forced colours
- Group separators are borders, so grouping survives.
- Current row: 2 px `Highlight` outline (existing). Focus outline `Highlight`; brand `CanvasText`; Search `ButtonText`. Stripe and fills are not relied on.
- Icons use `currentColor`. The workspace select keeps a visible border.

Other: light only, no dark mode (navy is chrome, not a theme). 200% zoom and 320 px: no page-level horizontal scroll.

## FLAGS: prototype elements that break a binding rule, and what to do instead

The prototype is visual reference only. These do not carry over.

1. Raw colours (`--nav #142945`, `#31579b` active, `#5c90df` focus, `#ffffff08`, status tag hexes). Use AC/1 tokens only. The real navy is `--ac-navy` (#142438). The Design guard fails raw hex.
2. Raw px font sizes and the system font stack (10, 11, 12, 13, 28 px; `system-ui`). Use `--text-*` and the owned faces: Newsreader 500 headings (`--text-h1`, 29 phone / 40 desktop; the 28 px sans `h1` is wrong), Geist interface, Geist Mono labels. Body 16 px, secondary 14 px, 12 px only for labels. No inline `font-size` or px spacing in `style`.
3. CSS `text-transform: uppercase` on group labels, eyebrow and context caption. Write the words in the text. Group headings use the existing 14 px, 500 style, not 10 px caps.
4. Radii 4, 5, 6, 7, 10 px and custom `box-shadow`. Use 8 (controls), 12 (cards), 16 (panels), capsule for status badges only, and `--shadow-1`, `--shadow-2`.
5. Targets under 44 px (row 36, icon button 38, tab padding). Use 44 px.
6. Glyph and hand-drawn icons (the arrow brand mark, hamburger glyph, arrow glyphs, inline `<svg>` on a 24 px grid with 1.7 stroke). Use `CorridraIcon` (20 px grid, 1.5 px stroke) and the real brand. A hamburger is "Menu" as icon plus word. Inline `<svg>` fails the design-system test.
7. Lone icon buttons (Help "?", Search, avatar "OP"). Every icon keeps its word or an `Explain`; use the existing `HelpMenu` and `PaletteTrigger`. "OP" initials are invented; do not ship them.
8. Sidebar rows as `<button data-action>` swapping the screen in place. Rows must be real links with real addresses (deep links, new tab, back button, `operatorReturnTo`, test hooks).
9. A sixth row "Settings" next to "Routes & settings", and "All tools" inside Business. Business is fixed at five items; All Tools is a separate index, never a destination, pinned at the foot behind a rule. Assistance, Control Center and Owner Controls are segments of Routes & Settings and in All Tools.
10. A group heading "Today" over a single row "Today". Today is a standalone row. Delegations keeps its heading because its row has a different word ("Programmes").
11. Sentence-case actions ("Ask for help", "Open tools", "Record meeting", "Show source map"). Title Case, written in the text, for buttons, button-styled links and menu items.
12. Search placeholder "Find a screen or record". It promises record search across everything; IMPLEMENTATION section 3 allows no global search over inaccessible bodies. Use "Search", scoped to permitted places and existing reads.
13. Invented chrome: the "STAFF WORKSPACE / Corridra operations / Illustrative context" box, the "DESIGN REVIEW" banner, "Show source map", the demo footer, the "Operations / Today" breadcrumb (invented root), the invented avatar, the page title "Corridra — Operator OS" (em dash) and the words "Operator OS" and "Option D". None ship. Show the real workspace name via the selector and the existing Live or Preview chip. The sample/real mode label (`components/mr/mode-label.tsx`) is the only place a sample or real marker goes.
14. Breadcrumb as links, and in-page "View all missions" style links. The binding "No repeated links" rule allows one link per destination inside `<main>`; the menu is the only global path. The Phase 1 breadcrumb is plain text. Later Today and page-body phases must also drop the duplicate "View all missions", "Meetings" and "Inbox" buttons (exempt: count tiles, contextual `?mission=` deep links, empty-state primary actions).
15. Today mode tabs ("My work", "Team operations", "Business overview") are Phase 2, not shell. The shell adds an optional view selector only on Today and only for eligible views; a view never changes a role.
16. Fixed sidebar width 242 px, own `100dvh` scroll, header 64 px. Use the existing 17 rem collapsible rail, the scroll-with-page painted column and the 60 px phone header token.
17. Status text on light tint backgrounds (amber #8a5c14 on #fff2db etc.). Use the existing status tokens and `StatusChip`/`StatusBadge`; trust labels stay the fixed five.
18. Header Search kbd and notification dot as drawn: reuse the existing trigger and `NotificationsPanel` (counted only where a source exists). No count or dot for a read that failed.
19. Older locked text that Option D supersedes for the shell: the "Corridra team" row of the guided "Navigation (locked, at most five)" table; menu v3 (Work, People and companies, Results, Admin); the Operator desk five-group sidebar, pinned queues and `ux-team-second` second level; and decision 1 (four visible groups) of team-desk-v4-1.md.
20. "At most five primary choices per level": the five destinations satisfy it. All Tools is an index, not a destination. Keep the sidebar to five groups plus the foot index.

## UI DIRECTION RULES APPLIED

| Rule | Where in ui-direction.md |
|---|---|
| Option D, staff navigation (five destinations, All Tools never the landing, deep links resolve, no off switch, shell replaces menu v3 unconditionally, G76) | "Current locked decisions", row "Option D, staff navigation"; "Team desk in UI/UX.v4.1" open slot (amended text) |
| New designs live by default, with the Option D no-switch exception | "New designs are live by default" block |
| Navigation: left sidebar signed in only, drawer on phone, no bottom tab bar, at most five choices per level | row "Navigation"; "Keep list"; "Do-not list" |
| Brand and tokens: cobalt the one action fill, navy chrome never an action fill, tokens only, rounding B | row "Brand and tokens"; "AC/1" items 2 and 4; "How to build" step 4 |
| Type scale | row "Type scale"; "Type scale (built 2026-10-20)" table |
| Action labels Title Case, no `text-transform` | row "Action labels"; row "Header capitalisation" |
| Icons: `CorridraIcon`, no inline svg, no lone icon | row "Icons"; "Visual grammar" (Explain) |
| Top bar and solid sticky header, 60 px phone | row "Top bar"; "Superseded" (phone header 72 px) |
| No repeated links | row "No repeated links (team desk v4.1)" |
| Motion | row "Motion"; "Do-not list" |
| Copy: no em dashes, plain words, upcoming described as upcoming, no internal programme names | row "Copy"; "Plain language"; "Content rules"; Glossary |
| Page length and page frame (All Tools) | row "Page length"; "Scroll budget" table; row "Page frame and actions" |
| Sample and real data label | row "Sample and real data" |
| Targets 44 px, AA contrast, light only, forced colours kept | "Keep list"; "Foundation" (Focus, Targets); row "Dark mode" |
| Staff cognitive load: one job per screen, hide never delete, role-based defaults | "Business objective and cognitive load" rules 1 to 6 |
| Preserve ids, links, payloads, roles, test hooks; presentation only | "Hard limits"; "How to build a new screen" step 11 |
| States and widths | "How to build" steps 8 and 9; "Definition of done" |
| Checklist to audit against | "How to build a new screen"; "Definition of done for any visible change" |

## Audit checklist for the build (UX gate)

Run from a production build, not `next dev`, at 320, 390, 768, 1024, 1440 and 1920, once per role (owner, admin, operator, reviewer, viewer):
- The union of places reachable through sidebar, segments, All Tools and the Account menu equals today's union for that role (no orphan action).
- Every old URL, fragment and `operatorReturnTo` target resolves to the same component.
- Denied direct links show the note.
- Drawer: focus trap, Escape returns focus to Menu, page behind inert.
- Keyboard walk of the order above; 44 px targets; axe; 200% zoom; reduced motion; forced colours.
- `tests/design-system.test.mjs` and `tests/design-system-guard.test.mjs` baselines do not rise; `pnpm test:ux` counts do not exceed `tests/ux/ux-baseline.json`.
- Screenshots at 390, 768 and 1440, before and after.
- Any control without a working backend is reported MISSING (Delegations beyond the applications list is the known one).
