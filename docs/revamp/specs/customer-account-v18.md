# Customer account v18 (canvas Home_V18_Account, 28 Nov 2026)

Live by default; set `CORRIDRA_UX_ACCOUNT_V18` to exactly `"false"` and the earlier account comes back: the earlier navigation, sidebar and pages, with no Delegations, My Businesses or Request assistance page, the request page's earlier views and no Withdraw Request in its header (rule of 28 Nov 2026 in docs/agents/ui-direction.md: new designs ship live and keep an off switch). Presentation over existing pages; no new server command, migration or permission.

## Built

- Navigation: Home, My Work, Companies, Delegations, More (`customerTabs({ v18: true })`, `components/customer-shell.tsx`).
- My Work: Requests, Meetings, Results as one row of tabs (`components/ux/my-work-tabs.tsx`); each tab is the page that always held it. Meetings appears with `CORRIDRA_UX_SHELLS_V2`.
- Acting for: the person's active businesses (`components/ux/acting-for*.tsx`); a browser-only display choice; Start a Request opens `/account/request/<id>`, which checks the role again.
- Delegations hub `/account/delegation-hub`: Organise, Participate, and Ask Corridra to Run One, which opens Request assistance (below).
- My Businesses `/account/businesses`: the existing workspace list, team, profile, plan and invoices. While customer requests and workspaces are on, a Requests list reads this person's businesses on the server and links Start a Request to `/account/request/<id>` (which checks membership again) and My Requests to `/account?view=work`; an archived business shows Archived and no link (`app/account/businesses/business-requests.tsx`, `tests/integration/business-requests-rights.test.ts`). No count is shown.
- Working features and where v18 reaches them: restoring a withdrawn request (My Work, Requests, `/account?view=work`, the request row); the workspace invitation code, not email (My Businesses, a business's actions, Manage Team, owner only); workspace rename, archive and restore (My Businesses, a business's actions; archived ones under Archived); Report a Problem (Help menu in the header on every account page, `/account/problem-reports`, while its module is installed); programme rename, archive and restore (Delegations, Organise, choose the business, `/account/delegations/<id>`; also a business's actions, Plan Delegations); billing view (More, Plan and Invoices, `/account/billing`, and a business's actions, Plan and Billing, `/account/billing/<id>`), each showing the server's own reply.
- One request (the Room, `/account/rooms/<id>`): seven tabs Overview, Suppliers (Buyers when selling), Meetings, Evidence, Files, Messages, Details and changes, each with its own catalogue key (`room.lens.files`, `room.lens.messages`, `room.lens.details`; English in every language until native review). Files says plainly that files are not available here yet. Messages lists the team's existing replies and says plainly that replying is not available yet. Details and changes shows the answers as sent (a missing answer reads Not provided) and says plainly that changing answers and a version history are not available yet. The tabs wrap onto extra rows on a phone. Server contracts for the missing parts are in ADR-096.
- Request header: Withdraw Request through the existing withdrawal command (`/api/customer-request-withdrawals`), shown only when that command says it is open; a reason of 10 to 500 characters; restore stays in My Work, Withdrawn (`room-withdraw.tsx`).
- Delegations, Request assistance `/account/delegations/assist`: what asking the team to run a delegation means, the three steps, and a plain statement that sending the request is not available yet (ADR-096 contract 7); it links to asking the team about a delegation already set up and to Organise. The hub's Ask Corridra to Run One row opens it.
- Home says "things need your attention".
- New Request in one window: with exactly one active business it opens that business's request page at once (`newRequestFor`, `components/ux/customer-rail.tsx`); with the switch at `"false"`, the earlier link.
- Participate (`/account/delegations`) leads with "Join with an invitation code or a link, or pick up where you left off."
- More: My Businesses, Plan and Invoices, Notifications, All Tools, Help and Support.
- Companies: Fit and Evidence columns from the approved report contexts; "Your submitted information" line removed.
- No Listen in the signed-in menus and header (public header and the rail Help sheet still offer it).
- Search still finds Meetings and Results by name; the old Programmes and Registrations rail links stay under the hub.

## Still to build against the canvas (UI only, no server work)

The canvas's five-step Organise wizard (today's first-run wizard has four steps, Name and place, Dates and people, Fee and places, Review and publish; its words may change under the same keys with updated tests); Meetings detail; 320 px pass. Owner item: the canvas shows a stage as "Visit · not needed", but there is no server record of a skipped stage, so the request header keeps the existing honest state ("Not tracked yet" for a stage with no record, ui-direction.md Room row) and never says a stage is not needed or skipped. Plan and Invoices keep the word "sample" because the plans and invoices there are samples (ADR-061).

## Needs server work first (shown as Coming soon or not offered)

A request list the whole business shares (requests belong to the person who sent them; `customer.private_requests` lists only the person's own); invitations by email; versioned request edits; request attachments; invoice download; billing visibility by role on the server; programme cancel and announcements; data export request; email change; support ticket tracking; Ask Corridra to Run One; analytics events; personal workspace naming.

## Not verified

Tests, lint and Prettier were not run locally. No signed-in pass: the branch preview has no customer sign-in settings. Pixel match to the canvas not checked. Native review of new words not done.
