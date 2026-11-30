# Customer account v18 (canvas Home_V18_Account, 28 Nov 2026)

Document status: PARTLY BUILT. Built in PR 712 (draft) behind `CORRIDRA_UX_ACCOUNT_V18`; the items under "Open owner items" and "Needs server work first" are not built. Evidence for the work, not a source of requirements: the rules are in docs/agents/ui-direction.md, the server contracts are ADR-096 (Proposed).

Live by default; set `CORRIDRA_UX_ACCOUNT_V18` to exactly `"false"` and the earlier account comes back: the earlier navigation, sidebar and pages, with no Delegations, My Businesses or Request assistance page, the request page's earlier views and no Withdraw Request in its header (rule of 28 Nov 2026 in docs/agents/ui-direction.md: new designs ship live and keep an off switch). Presentation over existing pages; no new server command, migration or permission.

## Owner rulings of 29 Nov 2026 (relayed via Guardian G77, not first hand)

The owner asked to "update the current site as per the redesign proposal 100% correctly" and to "keep exisitng thing where redesign didnt suggest anything new", and ticked all four options on the clashes with UI/UX.v4: (1) the canvas wins on all visual layout (horizontal six-step stage bar, underlined tabs in the request room, back-arrow context links, phone bottom bar instead of drawer, pill-shaped buttons, filters and search, progress bars, five fields on wizard step 1, Home without the Today card and lanes); (2) show "Visit · not needed" stages, but only after a new server record of skipped stages exists, until then the page shows "Not tracked yet"; (3) Listen leaves the signed-in header (the public header and the rail Help sheet keep it); (4) the journey words Buying / Selling / Delegations everywhere. The rows they changed are amended in docs/agents/ui-direction.md, each scoped to the v18 surfaces. Source: handoff/g77/v18-owner-rulings.md.

## Built in PR 712, by screen

- Shell: the sidebar's five destinations (Home, My Work, Companies, Delegations, More) and a Business group (My Businesses, Plan and Invoices); no Your Journeys or Groups headings; New Request is a capsule. Below 1024 px, with journey modes off, the five places are a bottom bar and there is no drawer; with journey modes on the drawer stays. Acting for sits in the header before Search, Search is a capsule field reading "Search Your Work", and Listen is not in the signed-in header.
- Home: no Today card and no holder lanes; two columns, Needs your attention and In progress, a pill filter with Buying, Selling and Delegations, the chosen business applied to the lists already read.
- My Work: one title and a helper per tab; Requests, Meetings and Results as underlined tabs; pill filters with counts; requests in a grid with a compact stage bar; saved requests as one "Continue your request" block.
- Request Room: the request title is the one h1; context line "My Work · business · reference"; a horizontal six-segment stage bar; seven underlined tabs; Details and changes as two cards; Withdraw Request as an outlined pill button.
- New Request: a "Sending for" card above the signed-in request form.
- Companies: All, Suppliers and Buyers pill filter; Role, Came from and How far checked columns.
- Delegations hub: three cards (Organise, Join or Continue, Request Assistance) and an All, I organise, I take part pill filter.
- Participate: a context link back to Delegations, three cards (invitation code, public page link, Acting for), the apply card, the Continue list with a place status and a six-segment way-in bar.
- Request Assistance: the sentence title, the "What this means" card and three step cards; no form, because sending needs the server.
- Organise: a context link, no frame h1, four labelled progress bars with "Step N of 4: Name · Next: Name", step 1 with five fields and a live preview of the public page, and after Publish a live page with the public link, Copy Link and share links. The Organiser Room has the horizontal six-segment bar and underlined views.
- My Businesses: one row per business (profile line, role capsule, Manage), an Invite a colleague card, a Business profile card with the profile's real trust label.
- Plan and Invoices: Invoices first, then Plan and Quotes; an invoice table with the exact amount in its own currency.
- More: six whole-card links (Help and Support, Notifications, Account and Privacy, Language and Reading, All Tools, Delegation Templates and Series); My Businesses and Plan and Invoices are two cards under More on a phone.

## Built earlier on this branch

- Navigation: `customerTabs({ v18: true })`, `components/customer-shell.tsx`.
- My Work tabs: `components/ux/my-work-tabs.tsx`; each tab is the page that always held it. Meetings appears with `CORRIDRA_UX_SHELLS_V2`.
- Acting for: the person's active businesses (`components/ux/acting-for*.tsx`); a browser-only display choice (the `corridra_business` cookie, read only against the person's own businesses); Start a Request opens `/account/request/<id>`, which checks the role again.
- New Request in one window: with exactly one active business it opens that business's request page at once (`newRequestFor`, `components/ux/customer-rail.tsx`); with the switch at `"false"`, the earlier link.
- Working features and where v18 reaches them: restoring a withdrawn request (My Work, Requests, the request row); the workspace invitation code, not email (My Businesses, Create Invitation Code and a business's Manage actions, owner only); workspace rename, archive and restore (a business's Manage actions; archived ones show Archived); Report a Problem (Help menu in the header on every account page, `/account/problem-reports`, while its module is installed); programme rename, archive and restore (Delegations, Organise, `/account/delegations/<id>`; also a business's actions, Plan Delegations); billing view (More, Plan and Invoices, `/account/billing`, and a business's actions, Plan and Billing, `/account/billing/<id>`), each showing the server's own reply.
- Request header: Withdraw Request through the existing withdrawal command (`/api/customer-request-withdrawals`), shown only when that command says it is open; a reason of 10 to 500 characters; restore stays in My Work (`room-withdraw.tsx`).
- The Room's seven views each have their own catalogue key (`room.lens.files`, `room.lens.messages`, `room.lens.details`; English in every language until native review). Files says plainly that files are not available here yet. Messages lists the team's existing replies and says plainly that replying is not available yet. Details and changes shows the answers as sent (a missing answer reads Not provided) and says plainly that changing answers and a version history are not available yet. Server contracts for the missing parts are in ADR-096.
- Request assistance `/account/delegations/assist`: what asking the team to run a delegation means, the three steps, and a plain statement that sending the request is not available yet (ADR-096 contract 7); it links to asking the team about a delegation already set up and to Organise.
- My Businesses `/account/businesses`: while customer requests and workspaces are on, a Requests list reads this person's businesses on the server and links Start a Request to `/account/request/<id>` (which checks membership again) and My Requests to `/account?view=work`; an archived business shows Archived and no link (`app/account/businesses/business-requests.tsx`, `tests/integration/business-requests-rights.test.ts`). No count is shown.
- Search still finds Meetings and Results by name. Programmes and Registrations are no longer sidebar links on v18; Organise and Participate are cards in the Delegations hub.
- No Listen in the signed-in menus and header (owner ruling 3; the public header and the rail Help sheet still offer it).

## Open owner items

These are not built and are not claimed as built.

- New Request four-segment progress bar: not drawn; it is shared with the public `/plan` page.
- Participant room two-card layout: not built. There is no participant-room page; the fee blocks live inside the registrations page.
- Hub programme stage bars: the Delegations hub rows carry no stage bar, because the reads that feed the hub do not hold a stage.
- Organise step 2 has four lines (Who should apply is required, then eligibility, places and apply by), more than the owner's ruling on step 1 covers. Organise stays four steps; the canvas's other step shapes are not drawn.
- Company detail page: not built.
- The skipped-stage record: until that server record exists a stage with no record reads "Not tracked yet", never Done, Later or not needed. `StageBar` already takes a `skipped` hook that nothing passes. The record is a separate server change (architect, migration, installer).
- Language freeze changes: three keys added in Phase 1 (`room.lens.files`, `room.lens.messages`, `room.lens.details`); eight English values changed under the same keys (`home.v44.acct.del.*`) and one English-only key added (`home.v44.acct.del.run.open`). The freeze and untranslated counts were moved by the documented procedure and await the reviewers' ruling. Native review of new words is open.
- Meetings detail and a 320 px pass: not done.
- Plan and Invoices keep the word "sample" because the plans and invoices there are samples (ADR-061).

## Needs server work first (shown as Coming soon, an honest "not available yet" line, or not drawn)

A request list the whole business shares (requests belong to the person who sent them; `customer.private_requests` lists only the person's own); invitations by email; versioned request edits; request attachments and files; replying to messages; invoice download, Download PDF, declaring a payment and a Billing Details tab; billing visibility by role on the server; programme Cancel Programme and Write an Announcement; structured eligibility, minimum to run, the waiting list and Save and Finish Later in Organise; a Managed by Corridra segment, stage, status and places count in the Delegations hub; the team table, people count and who owns the work in My Businesses (an owner-only team read and no ownership transfer); a personal filter in Results; data export request; email change; support ticket tracking; sending a Request Assistance request (Ask Corridra to Run One); analytics events; personal workspace naming.

## Not verified

No signed-in pass: the branch preview has no customer sign-in settings. Pixel match to the canvas not checked. Native review of new words not done. Each screen group was committed with its own focused checks; the full release checks remain required before merge.
