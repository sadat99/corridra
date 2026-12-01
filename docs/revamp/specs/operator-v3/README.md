# Operator account v3: decision record and acceptance checks

Document status: PARTLY BUILT. Built and merged by 1 Dec 2026: PR 722 (this pack, 1ac515ce), Lane C (PR 725, Supply Do Not Contact and Helpers Assigned Work tabs), Lane B1 (PRs 726 and 729, Today pills and per-currency money block, recorded figures only), Lane B2 (PR 727, Missions list and mission room, Change Owner and Next Action dialog, BulkAssign component deleted for OV3-14, the API route and the ADR-094 function stay dormant), Lane A (PR 728, five-entry menu, family rows, Business landing, back links) and the Money jump chip (PR 731). No OV3 check is recorded here as individually accepted, and no signed-in journey pass is claimed; the Inbox tabs spec was repaired by PR 732. Owner pack received 29 Nov 2026. Placed for Guardian G79 (`session_0187kU9s5XVWx9VUpKh77U9h`) by the owner's request on 30 Nov 2026: "we must ensure, everything we decided here gets 100% correctly implemented by guardian 79".

## Files

| File             | What it is                                                                          | Edited here                                         |
| ---------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------- |
| `PROTOTYPE.html` | The owner's clickable prototype, 39 screens, opens offline                          | No. Byte copy, see `SHA256SUMS`                     |
| `HANDOFF.md`     | The owner's design handoff, sections 1 to 11                                        | Only the prototype file name in its first paragraph |
| `README.md`      | This file: the owner's decisions taken after the handoff, and the acceptance checks | Yes                                                 |

Where this file and `HANDOFF.md` disagree, this file wins, because its decisions are newer. Sections 5, 7 and 10 of the handoff are amended by the decisions below.

## Scope

A presentation and navigation redesign of the staff (operator) account only. It changes no permission, role, money rule, data model, event, API, gate or customer-facing screen (`HANDOFF.md` sections 1 and 9). Every action the live operator account offers today stays reachable with the same authority.

Relation to Option D: this pack refines the presentation of the selected Option D design ([operator-os-option-d](../operator-os-option-d/README.md)). It keeps the same five places and tightens how the rows inside them are shown. Option D LOCK rows (security, money, review, organiser authority, deferred controls) stay in force. If a v3 screen conflicts with an Option D LOCK row, the LOCK row wins and the Guardian records the conflict and asks the owner once.

## Owner decisions after the handoff

Exact words, recorded once.

| #    | Date        | Question                                                                 | Owner's answer (exact)                                   | What it means                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ---- | ----------- | ------------------------------------------------------------------------ | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OD-1 | 29 Nov 2026 | Which order should both sides use for the six-step mission progress bar? | "Customer app order on both (Recommended)"               | Define, Find, Compare, Visit, Decide, Follow through on the operator mission page, as in `apps/web/lib/ux/customer-road.ts`. Only the operator page changes. The option chosen also carried two defaults: Compare and Decide hatched as "Not tracked yet" until a reviewed report or decision exists, and the same bar words for staff and customers, with the detailed status (Qualification, Targeting and so on) shown next to the bar as its own label. |
| OD-2 | 29 Nov 2026 | Settings tabs "Shortcuts" and "Communication": real or not?              | No owner answer needed. Settled from code on 29 Nov 2026 | Neither exists. The Routes and Settings group is Routes and Settings, Assistance, Control Center, Owner Controls (`apps/web/lib/ux/team-map.ts`, group `settings`). "shortcuts" in code is the team desk tool index (`RoleNavigation shortcuts`); "communications" is only a permission name. Build only the four tabs.                                                                                                                                     |
| OD-3 | 29 Nov 2026 | Bulk "Assign owners": wanted?                                            | "as per your recommendation" (recommendation: not now)   | No bulk assign. Ownership changes one mission at a time through "Change owner and next action" under More actions. A later bulk feature is a separate decision with its own design.                                                                                                                                                                                                                                                                         |

Still open, for the Guardian to settle from source before build: `HANDOFF.md` section 10 item 4. Audit, Control Center, Owner controls, Assistance and Invoice issuer were not opened on the live site. Their prototype screens are a best fit. Check each against the current source and keep the live content wherever the prototype differs.

## Acceptance checks

Each check is a testable sentence. The test for it carries the case id in its name (specs rule 2). A missing case is a finding. Checks marked (keep) guard behaviour that must not change; their tests must pass on the old code and the new code alike. Every other new test must fail on the old code.

### Navigation

- OV3-01: The staff menu shows exactly five entries, in this order: Today, Commercial work, Delegations, Network, Business. No other row is drawn, including at the menu foot (the prototype menu has none). All tools is reached from Business. The command palette (Ctrl K) and the top-bar Search stay (keep).
- OV3-02: No workspace selector or workspace line appears in the staff menu, on Confirm it is you, at sign-in or in the phone drawer. Role rules are unchanged.
- OV3-03: Commercial work opens a tab row Missions, Meetings, Inbox. Network opens a tab row Companies, Supply, Helpers. Companies keeps its Sources and Claims and Evidence Review content.
- OV3-04: Business opens a landing list: Money, Reports, Routes and settings, Team and access, System status, All tools. Each page opened from it has one back link to Business.
- OV3-05: Delegations opens the programmes list (Corridra-run and independent organisers'). Independent organisers' programmes have no edit control for staff. Programme applications stay in Inbox.
- OV3-06: Every screen more than one level deep has exactly one visible back link to its parent.
- OV3-07: Every old route, `#` address and deep link still resolves to the same content (keep). Nothing becomes unreachable: every place in today's `staffMap` and `workspaceSections` is reachable from the new structure.
- OV3-08: At 390 px the phone drawer lists the same five entries without scrolling.

### Today

- OV3-09: The My work, Team operations and Business overview pills are real links that change the view.
- OV3-10: Unassigned work is counted separately from overdue work. A mission with a placeholder owner counts as unassigned.
- OV3-11: Business overview shows each currency on its own line, keeps Corridra's own money apart from customers' trade, shows no total across currencies, and is visible to owner and admin only.

### Missions list

- OV3-12: Show pills My missions, All, Unassigned, Overdue, Closed filter the list in one tap. Type, Stage and Route are dropdowns on one line beside them.
- OV3-13: The Owner and Whose missions dropdowns and the "Not updated since" date box are not drawn.
- OV3-14: No "Assign owners" button appears in the Missions page header. No bulk assign exists anywhere (OD-3).
- OV3-15: Table columns are Request, Route, Stage, Due, Owner and next action.

### Mission room

- OV3-16: The stage bar shows Define, Find, Compare, Visit, Decide, Follow through, in that order, using the same words as the customer app (OD-1).
- OV3-17: Status maps to step exactly as `HANDOFF.md` section 5: Received or Qualification to Define; Active, Targeting or Outreach to Find; Meetings to Visit; Follow up or Closed to Follow through. The detailed status shows next to the bar as a separate label.
- OV3-18: Compare and Decide are lit only when a reviewed report or a recorded decision exists. Otherwise they are hatched and read "Not tracked yet" (shape and word, not colour alone).
- OV3-19: For the same mission, the operator bar and the customer bar show the same lit steps.
- OV3-20: The header has no Reply or Assign owner button. One Next step card holds the one main action. Change owner and next action sits under More actions, with the stage- and role-dependent items (Begin controlled outreach, Pause mission, Cancel mission) unchanged (keep).
- OV3-21: Change owner and next action asks for owner, next action, a required due date and a reason. When the owner changes, the note is kept as the hand-over note. The time zone shows as Dhaka, UTC+6.
- OV3-22: All eight mission tabs share one compact header. Replies shows the receipt replies and the Moves form (verb, what in 80 characters at most, who holds it, optional due date). Setting new Moves replaces the open ones; earlier Moves stay in History.
- OV3-23: Sending a reply asks for the five-minute authenticator code, never moves the stage, and offers no undo send (keep).
- OV3-24: History cannot be edited or deleted (keep).

### Pages aligned to live

- OV3-25: Meetings columns are Proposed, Accepted, Scheduled, Needs a new time, Finished. Tabs are Meetings, Introductions, Follow-up. No Board or List switch. Moving a card contacts nobody (keep).
- OV3-26: Supply tabs are Sources, Missions, Route kinds, Do not contact.
- OV3-27: Helpers tabs are Assigned work, Tasks, Quality, Rewards, with Create a scoped task and Invite a helper.
- OV3-28: Money tabs are Opportunities, Follow-up, Mission yield. Amounts are exact, one currency per line. Confirming cash asks for a fresh authenticator check and records who and when. Reported cash is never shown as confirmed (keep).
- OV3-29: Reports tabs are Reports, Programmes, Publication, Access and requests, Mission and delegation experience. A different person must review a report before it is shared (keep).
- OV3-30: Routes and settings has exactly four tabs: Routes, Assistance, Control Center, Owner controls. No Shortcuts, Communication or Workspace tab (OD-2).
- OV3-31: Route pack keeps one-person publishing under ADR-093 (keep).

### Quality bar

- OV3-32: Every control and row is at least 44 pt. Every screen has one primary action. Status is shown by shape and word, never colour alone. Every control that looks tappable works.
- OV3-33: No customer-facing file or behaviour changes.

## Do not build

`HANDOFF.md` section 7 stands in full, with OD-3 added: no bulk assign.

## What the Guardian checks before merge

1. Every OV3 case has a test with its id, or a recorded reason it is checked by screenshot at 390 and 1440 px.
2. Every (keep) case passes on main before the change and on the PR head after it.
3. The decisions OD-1 to OD-3 are applied as written, and nothing in "Do not build" exists in the diff.
4. The open item (five pages not checked live) is resolved from source and written into the PR.
