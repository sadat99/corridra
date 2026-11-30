# Corridra operator account v3: design handoff

For the developer (or Claude) who builds this. Read it together with `PROTOTYPE.html`, which opens in any browser and needs no server. Click the menu, the tabs and the links.

**This is a UI and UX redesign only.** It changes how the operator account is arranged. It changes no permission, money rule, data model, event or API. Everything the live operator account does today still works, with the same authority, history and gates. Build only what is listed here as changed. Do not add features that are not in the HTML.

## 1. What the HTML is and is not

- It is a clickable prototype of 39 screens. Navigation, tabs, back links, the Today view pills, the mission filter pills and the Type, Stage and Route menus all work. The Change owner form and the reply dialog open.
- Search, the other form fields and the buttons that save or send are drawn only. They do not save. Build them from the existing live behaviour.
- All names, numbers, dates and companies are invented. The live site held mostly empty or test records when it was read (29 Nov 2026), so sample data is made up. Do not copy any value as real data.
- Customer wording and stage names come from the customer app code (`apps/web/lib/ux/customer-road.ts`, `apps/web/components/mr/road-status.ts`, `apps/web/lib/ux/mission-status-words.ts`).

## 2. The rules this redesign follows

1. **One workspace.** There is no workspace selector anywhere (menu, sign-in confirmation, phone). Role rules are unchanged.
2. **Five places, like the customer side:** Today, Commercial work, Delegations, Network, Business. Nothing becomes unreachable.
3. **Why:** the customer account has five places (Home, My Work, Delegations, Companies, More). The operator account mirrors that shape so a customer action and the staff screen that answers it are easy to relate.
4. **iOS quality:** every control is at least 44 pt, each screen has one primary action, status is shown by shape and word (never colour alone), a control that looks tappable must work, every deep screen has one clear way back.
5. **Match the live site** where it is known. Where the prototype differs from live, section 5 says so and why.

## 3. Navigation map

| Place | Contains | Notes |
|---|---|---|
| Today | My work, Team operations, Business overview (three real links) | Answers "what do I do next". Unassigned is counted separately from overdue. |
| Commercial work | Missions, Meetings, Inbox (a tab row) | Mission room is one level deeper with eight tabs. |
| Delegations | Programmes, programme room | Programmes by independent organisers are read-only for staff. Applications stay in Inbox. |
| Network | Companies, Supply, Helpers (a tab row) | All are people and organisations outside the team. |
| Business | Money, Reports, Routes and settings, Team and access, System status, All tools | A landing list with a back link on every page. Mirrors More on the customer side. |

Each screen below keeps its live route. The developer maps each prototype screen to the existing page and reuses its data and commands.

## 4. Screen by screen: what changed and why

Each entry has three parts: what changed, what was removed or left out on purpose, and the reason.

### Today (My work)
- **What changed:** The three views (My work, Team operations, Business overview) are now real links, like the customer Home tabs. The number cards stay.
- **Removed or left out on purpose:** The staff workspace selector at the top of the menu. The old 15-item menu and its group labels.
- **Because:** There is one workspace, so a selector offered a choice of one. The pills used to do nothing; a control that looks tappable must work. Today answers one question: what do I do next.

### Today (Team operations)
- **What changed:** Reached from Today. Unassigned work is counted separately from overdue.
- **Removed or left out on purpose:** The workspace selector.
- **Because:** Contract decision: unassigned is not overdue, and a placeholder owner is not an owner. One workspace means no scope switch.

### Today (Business overview)
- **What changed:** Corridra's own money kept apart from customers' trade, each currency on its own line.
- **Removed or left out on purpose:** Any total across currencies.
- **Because:** Contract: exact money per currency, no conversion. Owners and admins only.

### Missions
- **What changed:** Missions is the first tab of Commercial work, beside Meetings and Inbox. The filters work: Show (My missions, All, Unassigned, Overdue, Closed) is the quick choice, then Type, Stage and Route are dropdowns on one line. The table has the live columns: Request, Route, Stage, Due, Owner and next action.
- **Removed or left out on purpose:** The four dropdowns plus date box on the live page (Route, Job, Owner, Stage, Whose missions, Not updated since, Show missions). Owner and Whose missions are covered by My missions and Unassigned. The date box is not in this prototype. The Assign owners button in the page header.
- **Because:** Placement: the choice you make most (whose work) is a row of one-tap pills; the occasional narrowing choices are menus beside it, so the list starts high on the page. Assign owners appears only when you are looking at Unassigned, where it makes sense.

### Mission room, Overview
- **What changed:** Rebuilt from the live mission page: name, status, owner, due and route at the top; six steps in the order the customer app uses (Define, Find, Compare, Visit, Decide, Follow through); one Next step card; what the customer sees beside it; then the eight tabs. Changing the owner now happens here, under More actions.
- **Removed or left out on purpose:** The Reply and Assign owner buttons in the header, which the live page does not have there. Compare and Decide are not driven by the request's status: they light only when a reviewed report or decision exists, so they read 'not tracked yet' until then. This matches the customer app, so both sides show the same Road.
- **Because:** Seen on the live page: one main action for the current step, everything else under More actions. The live More actions also lists Begin controlled outreach, Pause mission and Cancel mission. They show by stage and role, so this prototype does not draw them.

### Reply dialog
- **What changed:** Replying asks for the five-minute authenticator code before sending. Sending never moves the stage.
- **Removed or left out on purpose:** An 'undo send' control.
- **Because:** Contract decisions: five-minute authenticator rule; a reply never advances a stage; no fake unsend, because a sent message cannot be recalled.

### Meetings
- **What changed:** Columns and tabs now follow the live page: Proposed, Accepted, Scheduled, Needs a new time, Finished; tabs Meetings, Introductions, Follow-up.
- **Removed or left out on purpose:** The Board and List switch, and the Confirmed and Held columns I had invented.
- **Because:** Checked on the live page on 29 Nov. A moved card never contacts anyone (contract).

### Inbox
- **What changed:** Inbox is a tab under Commercial work. Four queues: problem reports, erasure requests, programme applications, helper interest.
- **Removed or left out on purpose:** A separate menu entry for the inbox.
- **Because:** One triage place. Rows open the thing they are about, so no hunting.

### Delegations (Programmes)
- **What changed:** Delegations opens a list of programmes: ones Corridra runs, and independent organisers' (read only). Applications stay in Inbox.
- **Removed or left out on purpose:** The menu link that opened the read-only applications list.
- **Because:** Live: the Programmes link in the menu opens Inbox, Programme applications (read only), and programmes are created under Reports, Programmes. Putting both under Delegations means one place for one thing. Independent organisers' programmes stay read only for staff (contract).

### Network, Companies
- **What changed:** Companies is the first tab of Network, next to Supply and Helpers. Rows show how far each fact is checked.
- **Removed or left out on purpose:** The separate Companies, Supply and Helpers menu entries.
- **Because:** Customer parity: customers have a Companies place. Staff see the same companies plus where facts came from.

### Network, Supply
- **What changed:** Tabs follow the live page: Sources, Missions, Route kinds, Do not contact.
- **Removed or left out on purpose:** Candidates, Import and Review as their own tabs. On the live page they sit inside a source.
- **Because:** Checked live on 29 Nov. Corridra owns the do-not-contact list (contract), so it keeps its own tab.

### Network, Helpers
- **What changed:** Tabs follow the live page: Assigned work, Tasks, Quality, Rewards. Two actions: Create a scoped task and Invite a helper.
- **Removed or left out on purpose:** Roster, Invitations and Evidence as separate tabs.
- **Because:** Live: assigned work comes first, and completion and rewards need separate decisions. Helpers are people outside the team, so they live under Network.

### Business, Money
- **What changed:** Tabs follow the live page: Opportunities, Follow-up, Mission yield. Amounts stay exact and each currency stays on its own line.
- **Removed or left out on purpose:** The Corridra services, Customers' trade and Programme economics tabs.
- **Because:** Live: Money is opportunities and outcomes per mission. Confirming cash asks for a fresh authenticator check, and reported cash is never shown as confirmed (contract).

### Business, Reports
- **What changed:** Tabs follow the live page: Reports, Programmes, Publication, Access and requests, Mission and delegation experience.
- **Removed or left out on purpose:** The row of filter words (Audience, Owner, Date, Type).
- **Because:** Live: programmes are created and managed under Reports, Programmes. A different person must review a report before it is shared.

### Business, Routes and settings (tab 1)
- **What changed:** Routes and Settings are one place with four tabs, as on the live page: Routes, Assistance, Control Center, Owner controls.
- **Removed or left out on purpose:** The separate Settings entry, and the Shortcuts, Communication and Workspace tabs.
- **Because:** Live page checked 29 Nov is called Routes and Settings. I did not find Shortcuts or Communication pages on the live site. If they exist elsewhere they need a home: open question for the owner.

### Business, Team and access
- **What changed:** Team and access sits under Business with a link to what each role sees.
- **Removed or left out on purpose:** A menu entry.
- **Because:** Rare, sensitive, owner work. Behind Business it is found when needed and not clicked by accident.

### Business, Routes and settings (tabs)
- **What changed:** Routes and Settings are one place with four tabs, as on the live page: Routes, Assistance, Control Center, Owner controls.
- **Removed or left out on purpose:** The separate Settings entry, and the Shortcuts, Communication and Workspace tabs.
- **Because:** Live page checked 29 Nov is called Routes and Settings. I did not find Shortcuts or Communication pages on the live site. If they exist elsewhere they need a home: open question for the owner.

### Business, System status
- **What changed:** System status sits under Business with a back link.
- **Removed or left out on purpose:** A menu entry.
- **Because:** Used when something looks wrong, not daily.

### All tools
- **What changed:** Same groups and wording as the live All tools page, plus Account (Authenticator, Your problem reports). Each item opens its screen.
- **Removed or left out on purpose:** Nothing.
- **Because:** Checked live on 29 Nov. With five places in the menu, this index is how everything else stays reachable.

### Help and recovery
- **What changed:** Help and recovery is reached from All tools.
- **Removed or left out on purpose:** Nothing.
- **Because:** A person locked out must still find the way back.

### Sign in
- **What changed:** Sign in stays one email field and one code. No workspace step is added.
- **Removed or left out on purpose:** Nothing.
- **Because:** One workspace, so there is nothing to choose at sign-in.

### Confirm it is you (authenticator)
- **What changed:** Confirm it is you shows only the code field. It says the code stays valid for five minutes.
- **Removed or left out on purpose:** The Staff workspace field and its note.
- **Because:** Contract: five-minute authenticator rule. One workspace.

### Mission tab: Requirements
- **What changed:** Requirements tab: what the customer asked for.
- **Removed or left out on purpose:** Nothing.
- **Because:** Mirrors the customer's Details tab so staff and customer read the same facts.

### Mission tab: Companies
- **What changed:** Companies tab: matched companies for this mission, with how far each is checked.
- **Removed or left out on purpose:** Nothing.
- **Because:** Mirrors the customer's Suppliers or Buyers tab.

### Mission tab: Quotes
- **What changed:** Quotes tab: offers received, exact amount in its own currency.
- **Removed or left out on purpose:** Any converted total.
- **Because:** Contract: no conversion. Customers see only what staff publish.

### Mission tab: Meetings
- **What changed:** Meetings tab for this mission only.
- **Removed or left out on purpose:** Nothing.
- **Because:** Mirrors the customer's Meetings tab. The all-missions list is under Commercial work.

### Mission tab: Delivery
- **What changed:** Delivery tab: what is shipped, held or done.
- **Removed or left out on purpose:** Nothing.
- **Because:** Closes the loop the customer sees on their request.

### Mission tab: Replies
- **What changed:** Replies tab now shows the receipt replies and the Moves form from the live page: verb, what in a few words (80 characters at most), who holds it, optional due date. The old duplicated header was replaced by one compact header on every mission tab.
- **Removed or left out on purpose:** Undo send. The Reply and Assign owner buttons.
- **Because:** Seen on the live Replies tab. Setting new Moves replaces the open ones and earlier Moves stay in History. A reply never moves the stage (contract).

### Mission tab: History
- **What changed:** History tab: the full record of who did what. It cannot be edited.
- **Removed or left out on purpose:** Edit or delete.
- **Because:** Contract: exact history is preserved.

### Programme room
- **What changed:** Programme room with a back link to Delegations.
- **Removed or left out on purpose:** Editing on independent organisers' programmes.
- **Because:** Contract: read-only for staff.

### Company record
- **What changed:** Company profile with a back link to Network.
- **Removed or left out on purpose:** Nothing.
- **Because:** Facts show their source so nobody has to ask where a claim came from.

### Confirm cash
- **What changed:** Confirm cash records who confirmed and when.
- **Removed or left out on purpose:** Nothing. Reported cash is never shown as confirmed.
- **Because:** Contract: reported cash is not confirmed cash.

### Report
- **What changed:** Report detail with a back link to Reports.
- **Removed or left out on purpose:** Nothing.
- **Because:** Review decisions stay independent.

### Route pack
- **What changed:** Route pack with one clear publish action.
- **Removed or left out on purpose:** A second approver.
- **Because:** ADR-093: one-person publishing.

### Invoice issuer
- **What changed:** Invoice issuer reached from All tools.
- **Removed or left out on purpose:** A menu entry.
- **Because:** Rare, owner-only.

### What each role sees
- **What changed:** What each role sees, with a back link to Team and access.
- **Removed or left out on purpose:** Nothing.
- **Because:** Lets an owner check access before changing it.

### Phone (390 px)
- **What changed:** The phone drawer lists the same five places as the desktop menu.
- **Removed or left out on purpose:** The workspace line in the header and in the drawer.
- **Because:** One workspace, and five entries fit a phone without scrolling.

### Business landing
- **What changed:** Business is a list of pages, like the customer More tab. Each opens with a back link to here.
- **Removed or left out on purpose:** The seven Business entries that used to sit in the menu.
- **Because:** Customer parity, and these are checked now and then, not worked through all day.

### Change owner and next action
- **What changed:** The live form 'Update ownership and next action' for one mission: owner, next action, due date and a reason.
- **Removed or left out on purpose:** Nothing.
- **Because:** If you pick a new owner, the note is kept as the hand-over note for them. Due date is required, as on the live form. Time zone shows as Dhaka, UTC+6.

## 5. Where the prototype follows the customer code, not the live operator page

| Item | Prototype | Live operator page | Decision needed |
|---|---|---|---|
| Mission stage bar order | Define, Find, Compare, Visit, Decide, Follow through (customer app order) | Showed a different order | Owner confirms one order for both sides. Recommended: the customer order. |
| Compare and Decide | Light only when a reviewed report or decision exists. Shown hatched as "Not tracked yet" otherwise | Not shown this way | Keep. A step must not claim progress nobody reviewed. |
| Status to step | Received or Qualification = Define; Active, Targeting, Outreach = Find; Meetings = Visit; Follow up or Closed = Follow through | Status words differ | The detailed status stays next to the bar as its own label. |

## 6. Decisions behind the changes

| # | Before | Now | Why | Source |
|---|---|---|---|---|
| D1 | Staff workspace selector at the top of the menu, on Confirm and on phone | Removed everywhere | There is one workspace. A selector with one option is noise. Role rules unchanged. | Owner instruction, 29 Nov |
| D2 | 15-entry menu in five groups | Five places | Same count and shape as the customer side. Nothing becomes unreachable. | Contract (five destinations), customer parity |
| D3 | Missions, Meetings, Inbox as separate entries | One place with a tab row | A customer request holds its own tabs. Staff get the same pattern. | Customer parity |
| D4 | Companies, Supply, Helpers as separate entries | One place (Network) with a tab row | All are people and organisations outside the team. | Customer parity |
| D5 | Seven Business entries in the menu | A Business landing list with back links | Checked now and then, not worked all day. Mirrors More. | Customer parity |
| D6 | Today view pills that did nothing | Working links | A control that looks tappable has to work. | iOS quality rule |
| D7 | Deep screens with no way back | A back link on every deep screen | One clear way back, always. | iOS quality rule |
| D8 | Buttons and rows under 44 pt | Minimum 44 pt | Reachable on a phone. | iOS quality rule |
| D9 | Unassigned counted with overdue | Counted separately | Not having an owner is not being late. | Contract decision |
| D10 | Authenticator asked on every action | Asked for sensitive actions only, valid for five minutes | Safe without nagging. Behaviour is unchanged by this design. | Contract decision |
| D11 | Possible unsend and stage moves on reply | Neither exists | A sent message cannot be recalled, and a reply is not progress. | Contract decisions |
| D12 | Money totals across currencies | Each currency on its own. Reported cash is not confirmed cash | Exact money only. | Contract decisions |
| D13 | Assign owners button at the top of Missions | Per-mission "Change owner and next action" under More actions | The live site has no bulk assign. It changes one mission at a time from inside the mission. | Live site, 29 Nov |
| D14 | Four dropdowns and a date box above the list | Show pills (My missions, All, Unassigned, Overdue, Closed), then Type, Stage, Route menus | The most used choice is one tap. The rest sit on one line. The date box is not built. | Live site, owner instruction |
| D15 | Mission stage bar in a different order | Customer-app order, Compare and Decide lit only from a reviewed record | Both apps show the same Road. | Customer code, live site |
| D16 | Routes and Settings as two entries | One place with four tabs | The live page is one place. | Live site, 29 Nov |
| D17 | Programmes opening read-only applications | Delegations list. Applications stay in Inbox | One place for programmes. | Live site, contract |

## 7. Left out on purpose. Do not build these

- **Bulk "Assign owners".** Not on the live site. Ownership changes one mission at a time (screen "Change owner and next action"). If the owner later wants bulk, it is a separate decision with its own design.
- **A workspace selector,** the old 15-item menu and its group labels.
- **The date box ("Not updated since") on Missions** and the Owner and Whose-missions dropdowns. The pills cover them.
- **The Board and List switch, and the Confirmed and Held columns, on Meetings.** The live columns are Proposed, Accepted, Scheduled, Needs a new time, Finished.
- **Unsend and stage moves on a reply.** Neither exists and neither is wanted.
- **Settings tabs "Shortcuts" and "Communication".** They could not be found on the live site. Build only the four tabs in the prototype. Open question below.
- **Anything that makes the customer account depend on this redesign.** No customer-facing change is part of this work.

## 8. Controls that are drawn only

Search ("Find a screen or record"), the form fields on every screen, and the Save, Send and similar buttons do not save in the HTML. Build their behaviour from the live pages. The Today pills, the menu, tabs, back links, mission filter pills, the Type/Stage/Route menus, the reply dialog and the Change owner form open and navigate.

## 9. What must stay exactly as it is today

Original actions, authority and permission checks, sources of truth, exact money and history (append-only), the authenticator rule, and the closed real-operation gates. A different person must review a report before it is published. A customer never records a decision. A reply never changes the stage. Staff cannot change programmes run by independent organisers.

## 10. Open questions for the owner

1. **Stage bar order.** Keep the customer-app order on both sides? (Recommended: yes.)
2. **Settings tabs.** Were "Shortcuts" and "Communication" real tabs? They could not be found live.
3. **Bulk assign.** Does the owner want it at all? It is not on the live site.
4. **Pages not opened on the live site:** Audit, Control Center, Owner controls, Assistance, Invoice issuer. Their screens in the HTML are a best fit and need checking against live before build.

## 11. Related customer-and-operator journeys (separate files)

Three side-by-side boards show how data moves between the customer account and the operator account: Buy, Delegation run by Corridra, and Delegation organised by the customer. They are on the same canvas and are design references for the operator side. Sell is not done yet. The operator screens they show that are not in this HTML and would need design before build: a proposal builder for managed delegations, a link from a managed delegation mission to its programme room, and a read-only Programme Desk for independent organisers' programmes.
