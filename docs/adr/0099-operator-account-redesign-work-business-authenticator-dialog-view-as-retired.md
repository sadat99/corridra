# ADR-099: Operator account redesign: Work, Business as five tabs, the Authenticator as a dialog, and View As retired

Status: Accepted, 13 December 2026. The owner approved it in these words: "yes build it in code AND MERGE WHEN GREEN". Written by corridra-architect (stamp auth-b96ba0c170f8) for the owner's approval of the build plan. Authority: the owner's approval of the clickable canvas prototype of the operator account and the owner decisions listed below. Number 0097 stays free as ADR-098 says. Amends ADR-059 (View As is retired, its audit history is kept) and the destination list of the Option D row in the UI/UX.v4 locked decisions (names only). It does not amend ADR-020 (authenticator step-up) or any money, RLS, role or event rule.

## Context

Operator v3 (OV3-01 to OV3-08) gave staff five sidebar rows: Today, Commercial Work, Delegations, Network and Business. Business opens a landing list, All Tools is a second index, the Authenticator is a workspace section drawn as a page, and View As (ADR-059, stage 1, off by default) is a read-only customer preview with its own route, switch, method gate and audit function. The owner approved a redesigned operator account (canvas prototype) and decided: remove the All Tools page and the Business list page (Business stays in the sidebar and opens Business, Money); remove View As; make the Authenticator a pop-up reached from the account menu; rename "Commercial Work" to "Work"; keep every Business function; keep the Missions Type, Stage and Route dropdowns and the focus views.

## Decision

1. **Names.** The sidebar row `commercial` is shown as "Work" (the key and every address stay). The five rows are unchanged in number and order. Option D has no off switch, so none is added.
2. **Business.** The row opens the first page of Business the role may open (Money, else Reports, else System), not a list. `/operator/business` and `/operator/all-tools` stop being pages. Every old address still resolves: a redirect in `apps/web/proxy.ts` (flag aware, keeping `workspace`) sends each to the Money address. Every Business place keeps its address and `#` address; the pages draw one Business strip (five segments, then the tabs of the segment) made of links to those addresses. The strip is navigation only and grants nothing; each page and the server still decide who may open it.
3. **Authenticator.** `#workspace-authenticator` and `/operator/authenticator` stay valid. The section is shown in the shared `Dialog` over the page the person came from, opened from the account menu and from every existing "Verify current access" link. `AuthenticatorCheck`, the TOTP call, the five-minute freshness rule, the step-up dialog and the sign-in return are unchanged (ADR-020).
4. **View As is retired.** The page, sample screens, styles, the method gate, the response headers, the footer and quiet-shell special cases, the owner switch row `CORRIDRA_VIEW_AS_ENABLED` and the tests of the route are deleted. `/operator/view-as/*` redirects like the other old addresses. The database function `app.record_view_as_open`, its migration folder and every audit and event row it wrote stay: migrations are append-only, installed databases keep them, and no history is deleted. `packages/auth/src/view-as.ts` stays as an unused service until a later reviewed clean-up (not part of this build). ADR-059 is marked "Superseded by ADR-099 for the route and switch; its audit history stays".
5. **Presentation.** The staff shell takes the site's own look from existing tokens (the `--cv-*` canvas palette and the semantic tokens in `globals.css`); no raw colour is added.

## Consequences

- Blast radius: presentation and navigation only. No auth, RLS, role, money, event or migration change. Rollback is a revert of the PR; nothing is migrated or dropped, so a revert restores View As against the unchanged database.
- Old bookmarks and in-app links keep working through redirects; a signed-out visitor to an old address is redirected the same way, then asked to sign in, and learns nothing about roles.
- Tests that pin the Business landing, All Tools, View As or the "Commercial Work" word are rewritten to the new contract in the same PR, never skipped or loosened. Baselines only fall.
- The View As preview of what a customer sees is lost until a later design; the mission room shows what the customer sees (prototype) and is out of this ADR.

## Rejected options

- Keep the Business list page as a hidden landing: it repeats the sidebar and the strip, and the owner removed it.
- Keep All Tools as an index: every place is one click from the strip, the palette or the sidebar.
- Delete the View As migration and the audit function: breaks installed databases and erases append-only history.
- Authenticator as a new route with its own form: a second copy of the step-up check would drift from ADR-020; the dialog reuses the one component.
- A new off switch for the redesign: Option D has none by owner decision, and a second switch would double every test.
