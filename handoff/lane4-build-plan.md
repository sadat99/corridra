# Option D Lane 4 (Business): engineering build plan

STAMP: auth-35961e6a8215 (verified with `node scripts/authority.mjs stamp` on origin/main 878f889, 29 Nov 2026; working tree clean, not edited)

Author: corridra-architect. Plan only; no repository file was written. Every file:line below was read on 878f889. Line numbers move; the builder re-reads before editing.

Sources followed (brief FOLLOW list only): `docs/revamp/specs/operator-os-option-d/IMPLEMENTATION.md` S13 to S24, section 5 rows 2, 16, 19 to 25, 29, section 6 lane 4, page acceptance card; `INVENTORY.csv` rows S13a-01 to S24-04; `COVERAGE.csv` rows S13a to S24; `docs/agents/ui-direction.md` (version blocks, Option D row line 109, How to build a new screen, Definition of done, Layout, Plain language, Content rules, By audience, Hard limits, Verification; the file is 318 KB with 3,000-character table rows, so the remaining historical sections were read by outline, not line by line: see OPEN QUESTIONS Q9); `docs/revamp/specs/team-desk-v4-1.md` decisions 2 to 5, units D12 to D18; `docs/revamp/specs/route-pack-editor.md` sections 3 to 5; `apps/web/AGENTS.md`; `.claude/skills/corridra-squad/quality-bar.md`. ADRs in force taken from the brief: 0060 to 0065, 0092, 0093, 0029, 0056, 0088, 0080, 0090, 0091, 0010, 0023.

Requirement register search (invoice|cash|audit|member|authenticator) adds three rows to the brief's list that Lane 4 must not regress: V3-06-018 (no billing processor as a prerequisite for manual invoicing), V3-07-038 (contract versus invoice), V3-07-039 (invoice versus confirmed payment). V3-06-003 and V3-09-027 are customer-side and out of lane.

---

## APPROACH

Lane 4 is a move-and-present lane. It reuses every existing component, service, API route, SQL rule and switch, and changes only where the existing staff components are mounted and how they look. Each of the six PRs (B to G, G7 order, branch `claude/option-d-business`, one at a time) leaves main releasable on its own.

The one real move is PR C. The tenant-level billing hub (plans, sample invoices, real invoices, payments) leaves the mission-scoped `DeliveryExperience` in Reports and goes to the Money page. The hub's owner/admin gate, its `StepUpReads` group check, its block ids and every component body stay exactly as they are. Service requests go to Lane 3's Inbox tab, and the issuer link is shown beside Money to the owner only.

The rest is presentation on Lane 4-owned bodies:
- PR B: Reports, Assistance and Status pages.
- PR D: Team and access, Audit and View as.
- PR E: Control Center, Readiness and the route pack editor (G2 presentation only).
- PR F: Owner page, Authenticator, sign-in, recovery and problem reports.
- PR G: founder metrics, drawn only from the existing tenant-scoped `operations-dashboard` aggregate read. Nothing is hardcoded, and nothing is aggregated across tenants.

Rejected alternative: build a new Lane-4 "Money" page that re-implements the four Option D Money tabs (Corridra services, Facilitated trade, Programme economics, Corrections) with its own reads. That would duplicate `CommercialProgress` (`opportunities.tsx`, Lane 2) and the Dashboard economics (`operations.tsx`). It would also need new aggregate reads or new API shapes, which is a second money read path and a backend change. It breaks the "reuse before adding" and "no duplicate engines" rules for no commercial gain. Option D's four Money views are delivered instead as the existing Money body, plus the moved billing hub, plus contextual links into the existing Dashboard tabs (`dash-money`, `dash-records`). Whether to present those as four tabs is a designer decision (Q3).

Also rejected: moving billing by changing `CustomerBilling`/`CustomerServiceRequests` bodies or the `customer-billing` API route. Those are Lane 3's, and nothing in their behaviour needs to change.

---

## Cross-lane mount and diff requests (G1: send to the Guardian; Lane 4 does not edit these files)

These are needed by PR C only. PRs B and D to G need none. Each diff is the whole change for that file.

**X1. `apps/web/app/operator/workspace.tsx` (Lane 2).** Mount the Money billing hub under the Money body. The gate lives inside the Lane 4 component (same check as today), so this diff carries no authority.
```diff
+import { MoneyControls } from './money-controls';
 ...
               <CommercialProgress
                 key={`commercial-${tenant}`}
                 tenant={tenant}
                 revision={missionRevision}
               />
+              <MoneyControls key={`money-${tenant}`} tenant={tenant} role={data.role} />
               <BackToSections />
```
(Panel block today is at workspace.tsx:839-853.)

**X2. `apps/web/lib/operator-urls.ts` (Lane 1).** The block addresses follow the blocks. The section role lists are identical for both sections (workspace-navigation.ts:22-32, all five roles), so the authenticator return target and access do not change for any role.
```diff
 export const inSectionAddresses = {
-  'billing-services': 'workspace-delivery',
-  'billing-plans': 'workspace-delivery',
-  'billing-sample-invoices': 'workspace-delivery',
-  'billing-invoices': 'workspace-delivery',
-  'billing-payments': 'workspace-delivery',
+  'billing-services': <Q1: 'workspace-commercial' under Q1 option b; Lane 1 alias to Inbox under option a>,
+  'billing-plans': 'workspace-commercial',
+  'billing-sample-invoices': 'workspace-commercial',
+  'billing-invoices': 'workspace-commercial',
+  'billing-payments': 'workspace-commercial',
 } as const satisfies Record<string, SectionId>;
```
(operator-urls.ts:64-70.)

**X3. `apps/web/app/operator/operator-flags.tsx` and `apps/web/app/operator/operator-entry.tsx:112` (Lane 1).** The client cannot read `CORRIDRA_INVOICE_ISSUER`, and the issuer link must not be shown while the screen 404s (owner-access.ts:34-46).
```diff
 // operator-flags.tsx
-const Flags = createContext({ replyReview: false, supplySources: false, teamDeskV41: false, sectionAddresses: false });
+const Flags = createContext({ replyReview: false, supplySources: false, teamDeskV41: false, sectionAddresses: false, invoiceIssuer: false });
 ... prop `invoiceIssuer = false` with doc comment "CORRIDRA_INVOICE_ISSUER exactly "true": the Money page may link the owner to the issuer screen." passed into the Provider value.
 // operator-entry.tsx (server), at the existing <OperatorFlags ...>
+  invoiceIssuer={invoiceIssuerSwitchOn()}
```
`invoiceIssuerSwitchOn` is a new export of the Lane 4 file `lib/owner-access.ts`. `ownerIssuerLink` is refactored to call it, so both the Owner page and Money keep one switch rule. Any other mount of `OperatorFlags` (mission page, inbox, supply) keeps the default `false`. That is correct, because none of them shows the link.

**X4. `apps/web/app/operator/today.tsx:1081` (Lane 2).** `sectionLink('workspace-delivery', '#billing-services')` builds `/operator/delivery#billing-services` (team-today-v41.spec.ts:705). Once the block leaves Reports, that link must name the section that holds it: `sectionLink('workspace-commercial', '#billing-services')` under Q1 option b, or Lane 3's Inbox address under option a. The bare `#billing-services` links at today.tsx:857 and :1748 keep working through X2 and need no change.

**X5. Existing shared tests and CSS that assert the old location (not in Lane 4 ownership; grant to Lane 4 for PR C, or Guardian edits).** Leaving them is not an option: CI goes red.
- `tests/integration/ux-operator-urls.test.ts:103-117,130,136` (mapping and `sectionOfFragment`)
- `tests/integration/authenticator-check.test.ts:81-99` (return target `#workspace-delivery` becomes `#workspace-commercial`, label "Commercial progress")
- `tests/integration/v41-sweep-fixes.test.ts:87` (asserts the today.tsx string)
- `tests/operator/zz-billing-phone.spec.ts` (selectors `#workspace-delivery ... #billing-plans`, address helper at :314)
- `tests/operator/zz-today.spec.ts:288-523` (billing jump links and "keep Delivery open")
- `tests/operator/team-today-v41.spec.ts:270,676,705`
- `tests/operator/team-today-layout.spec.ts:484,519,542` (bare `#billing-services`: unchanged under option b)
- `apps/web/app/operator/operator-overview.css:1081-1111` (phone rules scoped to `#workspace-delivery .billing-hub` and `#workspace-delivery #billing-plans`). These need the same rules for `#workspace-commercial`, or a Lane 4 stylesheet `app/operator/money-controls.css`; the second is preferred (Q2).
- `apps/web/app/globals.css:8403-8455` (`.billing-hub`, `.billing-jump` are not scoped to a section and keep working; no change).

**X6. `apps/web/lib/i18n/messages.ts:17` area (shared).** One import line registers the new `lib/i18n/ws/ws-lane4.ts`, following the `ws-e.ts` pattern. `tests/language-english-freeze.json` may need the new keys; the builder runs `pnpm test:docs` to see.

---

## FILES

All rows have single owner corridra-builder. "Grant" means the file is outside the brief's ownership list and is used only if the Guardian grants it (X-items above).

| PR | Path | create or change | why |
|---|---|---|---|
| B | apps/web/app/operator/delivery.tsx | change | S15 Reports: one list, actual status words, layout and copy |
| B | apps/web/app/operator/report-list.css | change (verify ownership; else grant) | Reports list layout |
| B | apps/web/app/operator/intelligence.tsx | change | S20 Assistance presentation |
| B | apps/web/app/operator/connect-ai-form.tsx, connect-ai-copy.ts, connect-ai-form.css | change | S20 words "Connecting is not turning on AI" (ADR-089/091) and layout |
| B | apps/web/app/operator/operations.tsx | change (Operations and Health panels only: `workspace-operations`, `ops-health`) | S21a/S21b layout and words |
| B | apps/web/lib/i18n/ws/ws-lane4.ts | create | Lane 4 English words (Title Case actions, no em dashes) |
| B | tests/ux/lane4-pages.spec.ts | create | widths, states, axe for B pages |
| B | tests/operator/lane4-reports-status.spec.ts | create | Reports status words from actual values; Status role split |
| C | apps/web/app/operator/money-controls.tsx | create (grant: new file; fallback export from customer-real-invoicing.tsx) | the billing hub, moved verbatim, plus the owner-only issuer link |
| C | apps/web/app/operator/money-controls.css | create (grant) | phone rules now scoped to `#workspace-commercial` |
| C | apps/web/app/operator/delivery-experience.tsx | change (mount lines only, G1) | remove hub at :619-646 and the six now-unused imports (:6, :8-12) |
| C | apps/web/lib/owner-access.ts | change | add `invoiceIssuerSwitchOn(env)`; `ownerIssuerLink` calls it (no rule change) |
| C | apps/web/app/operator/operations.tsx | change (`dash-money` panel, :969-1100) | money words and layout, a link back to Money |
| C | apps/web/app/operator/customer-real-invoicing.tsx, customer-invoicing.tsx, customer-simulated-payments.tsx | change only if needed for heading level on the new page (h3 to h3 kept); default no change | presentation only |
| C | tests/operator/lane4-money.spec.ts | create | move, role matrix, issuer link, approver, race, MFA expiry, compensation |
| C | tests/integration/lane4-money-addresses.test.ts | create | addresses, return target, issuer switch helper |
| C | X1 to X6 files | Guardian diff or grant | see above |
| D | apps/web/app/operator/workspace-controls.tsx | change | S18 presentation |
| D | apps/web/app/operator/workspace-audit.tsx | change | S19 presentation, honest denominator |
| D | apps/web/app/operator/view-as/** | change (view-as.css, [role] page presentation) | S19-02 presentation |
| D | apps/web/lib/ux/team-help.ts | change (words only) | help links words |
| D | tests/operator/lane4-access-audit.spec.ts | create | per-role direct denial, last-owner, version race, MFA expiry |
| D | tests/integration/lane4-access.test.ts | create (real DB) | membership change, last owner, audit read refusal per role |
| E | apps/web/app/operator/operations.tsx | change (`ops-center`, `ops-gates` panels) | S17/S21c presentation |
| E | apps/web/app/operator/route-pack-*.tsx/.ts/.css, apps/web/lib/route-pack-editor-*.ts (words and view modules only) | change (G2 presentation only) | S16/S17 words and layout |
| E | tests/operator/lane4-routes-readiness.spec.ts | create | manual route without pack, readiness owner/admin, no publish change |
| F | apps/web/app/operator/owner/page.tsx, owner-page.css, lib/owner-gaps.ts, lib/owner-switches.ts (words), lib/owner-waiting.ts, lib/decision-card-owner.ts | change | S22 presentation |
| F | apps/web/app/operator/invoice-issuer/** | change (page and form presentation only) | S14 presentation |
| F | apps/web/app/operator/authenticator-check.tsx | change | S23 presentation |
| F | apps/web/lib/ux/step-up.ts | change (additive only, if any) | e.g. a shared kept-work message; no timing |
| F | apps/web/app/operator/signin/**, setup/**, forgot-password/**, reset-password/**, problem-reports/**, recovery-form.tsx | change (presentation only) | S24 |
| F | tests/operator/lane4-owner-auth.spec.ts, tests/ux/lane4-support.spec.ts | create | owner/issuer denial, step-up keep-work, support states |
| G | apps/web/app/operator/operations.tsx (`dash-summary` panel) | change | Business overview block from the existing aggregate |
| G | tests/operator/lane4-founder-metrics.spec.ts, tests/integration/lane4-founder-metrics.test.ts (real DB) | create | counts equal the aggregate read; unknown on failure; tenant isolation |
| any | .github/workflows/ci.yml | change (one line, at most once) | only if lane4 specs need the shells-on step (see TEST PLAN) |

Not touched by any Lane 4 PR: `customer-billing.tsx`, `customer-service-requests.tsx`, `app/api/workspace/customer-billing/route.ts` (Lane 3); `opportunities.tsx`, `review-settings.tsx`, `workspace.tsx`, `app/api/workspace/[action]/route.ts` (Lane 2, except X1); shell files (Lane 1, except X2/X3); `apps/web/app/account/**`; guard baselines; records.

---

## REUSE

| existing service or component | path |
|---|---|
| Billing hub children: CustomerBilling, CustomerInvoicing, CustomerRealInvoicing, CustomerSimulatedPayments, CustomerServiceRequests | apps/web/app/operator/customer-*.tsx |
| Group re-verify for billing reads | apps/web/components/ux/step-up-reads.tsx (StepUpReads, useStepUpRead) |
| In-place step-up and retry once | apps/web/lib/ux/step-up.ts:46 requestStepUp, :83 sendWithStepUp, :94 withStepUp; components/ux/step-up-dialog.tsx |
| Issuer switch and owner-only link | apps/web/lib/owner-access.ts:41-46 ownerIssuerLink |
| Money formatting, exact minor units, no cross-currency sums | apps/web/lib/ux/money.ts; @corridra/domain/locale displayMoney; @corridra/domain/opportunities formatMoney |
| Money body (reported receipts, confirmed cash, compensations) | apps/web/app/operator/opportunities.tsx (Lane 2; read only for Lane 4) |
| Dashboard economics and founder aggregate | packages/missions/src/operations.ts:606 dashboard (owner/admin/operator; financeAvailable owner/admin :766) |
| Section addresses and block addresses | apps/web/lib/operator-urls.ts (operatorSlugs, inSectionAddresses, dashboardTabHome) |
| Page pattern and kit | components/ux/ (PageHeader, PageFrame, SubTabs, StatusChip, EmptyState, Dialog, ShowMoreList), CorridraIcon |
| Shared UI fixtures for staff components | pattern in tests/operator/v3-real-invoicing-staff-ui.spec.ts:15-40 (esbuild mount with mocked fetch) |
| Real-DB invoicing suites (regression evidence) | tests/integration/customer-invoicing-real.test.ts, customer-invoicing-real-issuer.test.ts, customer-owner-issuer.test.ts, opportunities.test.ts, ws-d-team-control.test.ts, team-owner-audit.test.ts, view-as-database.test.ts, owner-page.test.ts |

---

## Preserved gates, fresh checks and approver rules (evidence, 878f889)

None of these lines is edited by Lane 4, except the mount move in PR C, which copies the gate verbatim.

| rule | where it is enforced |
|---|---|
| Billing hub only for owner and admin | delivery-experience.tsx:619 `['owner','admin'].includes(props.role)`; copied into MoneyControls |
| Billing reads need owner/admin plus fresh MFA plus live session | SQL customer-billing-real-migrations/0001_real_billing.sql:105-115 billing_staff_actor_scoped (`app.fresh_mfa()`); route comment customer-billing/route.ts:25 |
| Real invoicing only in a real deployment and only with its switch | customer-real-invoicing.tsx:159-161 realCustomerInput(); customer-billing/route.ts:44-45 customerRealInvoicingEnabled; sample invoices :66 customerInvoicingEnabled |
| Independent approver (ADR-064, G4) | customer-invoicing-real-migrations/0001_real_invoicing.sql:312-327 (preparer cannot approve while second approver required; self approval recorded; only the named finance approver); default `require_second_approver true` :30, :198 |
| Issue blocked while issuer details are made up | customer-billing/route.ts:126-134 withIssueRule |
| Issuer screen owner only, switch exact "true" | invoice-issuer/page.tsx:42 notFound; issuer-access.ts:4-6 owner filter; details/route.ts:35 switch, :12 SQL repeats owner role and fresh check on save; owner-access.ts:45 |
| Accounting (record, confirm, reverse, rebuild) owner/admin plus fresh MFA | opportunities.tsx:583; domain index.ts:80 `opportunities.accounting`; SQL 0011:75,102, 0021:67, 0012:44 (INVENTORY S13a-03) |
| Reports share (publish, revoke, disclosure) owner/admin plus fresh | delivery.tsx:439-440; delivery-experience.tsx:603,607-616; domain index.ts:77 `delivery.share`; SQL 0016:90, 0025:54 |
| Team and access owner only (G3) | workspace.tsx:1048 `data.role === 'owner'`; domain index.ts:97 `members.manage: ['owner']` |
| Membership writes owner plus fresh MFA in RLS | migrations/0001_identity_tenancy.sql:106-107; fresh_mfa 5 minutes :95-99 |
| Expected version and last-owner protection | packages/auth/src/access.ts:116-124 (409 "membership changed", "must retain an active owner") |
| Invites switch | api/team-control/[action]/route.ts:128 CORRIDRA_TEAM_INVITES |
| Authenticator reset by owner with step-up | workspace-controls.tsx:284 withStepUp |
| Audit owner/admin | workspace.tsx:1020; domain index.ts:99 `audit.read`; access.ts:181-189 (latest 50, no payload) |
| View as | view-as/[role]/page.tsx:37-49 (switch, role available, session, tenant); audited open at :54 |
| Assistance excludes viewer | workspace.tsx:876; workspace-navigation.ts AI roles |
| Operations owner/admin/operator; Health and Readiness owner/admin by address | workspace.tsx:865; workspace-navigation.ts:98-109 sectionRefusedForRole; operations.ts:555-559 reliability 403 |
| Dashboard owner/admin/operator; finance owner/admin | operations.ts:606-609, :766 |
| Readiness and release (ADR-093) | operations.tsx:504-557; SQL 0028:69 fresh_mfa; Control Center owner/admin |
| Route pack writes config.manage owner plus fresh; switch and module | domain index.ts:98; team-control route.ts:196,243,261 routePackModuleOn, :303 CORRIDRA_ROUTE_PACK_FORM |
| Owner page | owner/page.tsx:97 switch; :104-117 session plus owner/admin; owner-access.ts:5-28 |
| Fresh window is server-side 5 minutes | 0001_identity_tenancy.sql:98; the client has no timer |

---

## BLAST RADIUS

| area | effect | rollback |
|---|---|---|
| auth | None. No session, sign-in, MFA, step-up timing or return allowlist change in any PR. PR F changes words and layout on sign-in and recovery only; operatorReturnTo (workspace-navigation.ts:111-122) untouched. | revert PR |
| RLS | None. No SQL or policy is read differently or added. | n/a |
| roles | None. Every gate above is kept. PR C moves the owner/admin hub gate with the component, verbatim; the hub appears for exactly the same roles. Admin keeps no Team and access (G3). | revert PR |
| money | PR C only. The location changes: real invoices, payments, credit notes, sample invoices and simulated payments are now reached on Money, not on Reports or the mission Replies tab (delivery-experience is also mounted at mission-page.tsx:1281, so the hub leaves the mission room too; this is recorded in COVERAGE). Commands, payloads, `commandId`, `expectedPosition`, approver rules, issue block and switches are unchanged. No total is computed in the client; each figure is a server value shown in its own currency (formatMoney/displayMoney). No FX or cross-currency sum. Reported receipts and confirmed cash stay separate server fields (opportunities.tsx:89-90, :737-743, figures :101-107). | Revert PR C and X1/X2 together; the hub returns to Reports with nothing lost, because no record is written by a move. |
| events | None. No new event, no outbox change; audit read unchanged (latest 50). View as keeps its audited open. | n/a |
| migrations | None. Builds never migrate. | n/a |
| privacy | None new. The founder metrics in PR G are counts and exact-currency totals already returned to these roles by `operations-dashboard`, tenant-scoped (`m.tenant_id=$1`); no cross-tenant aggregate; no personal data added. The billing hub's personal data (bill-to name and address) stays behind the same owner/admin-plus-fresh gate. | revert PR |

Moving the hub has one behavioural side effect: before, the billing reads ran when a person opened the Reports "Mission and delegation experience" view or a mission's Replies tab. Now they run when an owner or admin opens Money. With `CORRIDRA_UX_SHELLS_V2` on, only the viewed panel mounts (workspace.tsx:343), so no extra reads run elsewhere. With the shell off (CI), all panels mount, as Reports did before. The StepUpReads probe means a lapsed check costs one refused read and one quiet line, not four.

---

## ADR

None needed. Lane 4 moves mounts and changes presentation only. No permission, MFA window, approver rule, evidence distinction, canonical state, tenant isolation, outbox or append-only money rule changes (brief: "NEW ADR: none if Lane 4 only moves mounts and presentation"). Row 16 stays as is (G4); row 9 bulk assignment and rows 19/23 cleanup are not built here (G6). If the Guardian chooses to expose `CORRIDRA_INVOICE_ISSUER` to the client as a boolean (X3), that is a presentation flag for a link and not authority, because the screen and the save route still check the switch and owner role server-side. No ADR is needed for it either, but the decision goes in the ledger.

---

## PER-PR PLANS

### PR B: visual pages, no behaviour (LEAN review)

Pages: S15 Reports (`/operator/delivery`, `#workspace-delivery`), S20 Assistance (`/operator/assistance`), S21a Operations (`/operator/operations`), S21b Health (`/operator/health`).

What changes: layout, headings, words and states only, on delivery.tsx, intelligence.tsx, connect-ai-*, and the `workspace-operations` and `ops-health` panels of operations.tsx.
- No element `name`/`id`, payload, link destination, role check or step-up call is edited.
- delivery-experience.tsx is not touched in B.
- LEAN holds only while that is true. If the builder finds a step-up call, a share form or a readiness form must change, B stops and that work moves to a FULL PR.

Reports words come from actual values only: "Approved" (publication not revoked) and "Withdrawn" (revoked) as today (delivery.tsx:479-480), plus link "Expires 15 Dec 2026" or "Expired" computed from `expires_at` in the viewer's time zone, plus "Revoked". No "Reviewed" or "Prepared" chip is shown unless a field carries it. The existing programme filter stays. No new filters that would need a server query; Q6 covers the audience, owner, date and type filters the package asks for.

Acceptance checks: S15 single index with actual states; S20 "connect is not inference activation", viewer excluded; S21 operations for owner/admin/operator, health owner/admin only, "no green badges from deployment alone".

### PR C: financial control move (FULL review, Opus)

1. Create `money-controls.tsx` exporting `MoneyControls({ tenant, role })`:
   - It returns null unless `['owner','admin'].includes(role)`, which is the copied gate.
   - Otherwise it renders `<section aria-label="Plans, invoices and payments" className="billing-hub">` with the heading, the jump nav and the same `<StepUpReads what="plans, invoices and payments">`.
   - The child `div`s keep ids `billing-plans`, `billing-sample-invoices`, `billing-invoices`, `billing-payments` with `tabIndex={-1}`, and the same order. Under Q1 option b, `billing-services` comes first, exactly as today.
   - Beside the heading it shows the issuer link: `role === 'owner' && invoiceIssuer`, linking to `/operator/invoice-issuer?workspace=<tenant>` with the label `ownerIssuerLinkLabel` ("Invoice issuer details"), through `useOperatorFlags()`.
   - No other logic. Bodies are imported unchanged.
2. delivery-experience.tsx: delete lines 619-646 and the imports at :6 and :8-12. Remove the `StepUpReads` import only if nothing else in the file uses it (today only the hub does).
3. Under Q1 option a, `CustomerServiceRequests` is mounted by Lane 3 in `inbox/inbox-lists.tsx` before PR C merges. PR C does not merge until that tab is on main, so the capability is never unreachable.
4. lib/owner-access.ts: `export function invoiceIssuerSwitchOn(env = process.env) { return env.CORRIDRA_INVOICE_ISSUER === 'true'; }`. `ownerIssuerLink` uses it. Behaviour is identical; customer-owner-issuer.test.ts and owner-page.test.ts must stay green.
5. operations.tsx `dash-money`: words and layout only, plus one text link "Open Money" to `operatorSectionPath('workspace-commercial')`. The existing separation of Corridra fee economics, customer trade and programmes stays. "Collected fees" is never labelled confirmed cash unless the field is confirmed.
6. Guardian lands or grants X1 to X6 in the same PR, so main is never half-moved.

Money view of reported vs confirmed cash: the body is Lane 2's opportunities.tsx.
- Today, confirmed cash sits in the figures strip (opportunities.tsx:101-107, :642-656) and reported receipts sit in the Mission yield card (:737).
- Both are shown per currency, exactly, and separately. No change is needed for correctness.
- If the owner wants them side by side, the Lane 2 diff is one array entry: `['Reported, not confirmed', 'reported_cash_minor']` added before `'Confirmed cash'` in `moneyFigures`. That makes six figures instead of D12's five, so it is a designer and owner decision (Q4). Lane 4 does not edit it.

Acceptance checks: S13 billing and real-invoicing controls on Money; S14 issuer link beside Money for the owner only; row 21 issuer, approver and activation survive; row 22 reported is not confirmed, compensations append, exact original currencies; no live payment processor (V3-06-018, V3-09-047 GATED); sample/real isolation.

### PR D: access and audit presentation (FULL review)

Pages: S18 Team and access (`/operator/controls`, owner only), S19 Audit (`/operator/audit`, owner and admin), S19-02 View as.

Presentation of the existing members list:
- It shows role, revoked state, and the country, purpose and classification scopes the members read already returns (access.ts:58).
- Pending invitations come from the invites read; when CORRIDRA_TEAM_INVITES is off, the invites block is absent and the page says nothing about it.
- The last-owner refusal (409) and the version conflict show the server's words with the current list reloaded and the chosen change kept.

Audit:
- The existing list of the latest 50 events, with a denominator line "Latest 50 changes, newest first".
- An optional client filter by event type and actor over those 50, labelled "Filtering the latest 50 changes" (designer flag Q5).
- No export, because none is supported.
- No payload is shown, because none is read.

Blank-page distinction: error (read failed, Retry), denial (role text), and empty ("No members yet" cannot occur for owner, so empty applies to invitations and audit only).

No access change (G3): admin still reaches Audit but not Team controls.

### PR E: routes and readiness presentation (FULL review: readiness)

Pages: S16/S17 (`/operator/settings` route pack editor; `/operator/control-center`; `/operator/readiness`).
- route-pack-* and lib/route-pack-editor-* changes are words, layout and states only (G2).
- No change to the `route-pack-facts`, `route-pack-publish`, sheet import/dry-run/save or export actions, their payloads, the warn-only rule or 2a/2b/2c state copy. 2c is not shown as installed.
- operations.tsx `ops-center`/`ops-gates`: the readiness and release forms (:504-557) keep their action names, readings and the ADR-093 single-person copy. Presentation only.
- The Routes list body is review-settings.tsx (Lane 2), so a route-list change there goes to the Guardian as a G1 diff. None is planned.
- Manual route without pack: the existing copy "no line saying qualification needs a pack" (D17) stays.

### PR F: owner, authenticator, support (FULL review: step-up and owner)

Pages: S22 Owner (`/operator/owner`), S14 Issuer page (`/operator/invoice-issuer`), S23 Authenticator (`/operator/authenticator`, StepUpDialog), S24 sign-in, setup, forgot and reset password, problem reports.
- Presentation only. step-up.ts gets additive exports only (for example one shared "Your typed work is kept" word), never timing.
- Issuer page keeps "OWNER ONLY", the made-up GST and bank marking until the owner enters real ones, and "saving is not activating" (ADR-092).
- Owner page keeps every address, no secrets, no env edits.
- VERIFY item: the owner/page.tsx:88 comment says "Staff session and fresh authenticator check", but :104-117 check only session and owner/admin role, and INVENTORY S22-01 repeats the comment. F neither adds nor removes a check; the builder records which is true (Q7).

### PR G: founder metrics via authorised aggregate read (FULL review: money figures)

- A "Business Overview" block at the top of the Dashboard `dash-summary` panel (operations.tsx:827). It shows only fields from the existing `operations-dashboard` response: summary counts with their denominators, corridraMoney/economics per currency when `financeAvailable`, and the programme and customer trade counts.
- Tenant-scoped; no cross-tenant aggregation.
- A failed read shows "Not available" with Retry, never zero.
- No count is written in code, docs or tests as a fact. The Nov 24 figures (11 missions, 6 overdue, 8 sample companies, AL>AU) and the 14/15 claim are recounted by the owner's authorised read in production and written into the page acceptance card with date, tenant label and SHA.
- Row 8 (unassigned is not overdue, placeholder vs eligible owner) needs fields the aggregate does not return today (summary keys at operations.ts:672-685 have no unassigned or sample-provenance count). Adding them is a backend change for a separate reviewed PR, not G (Q8).

---

## TEST PLAN

Rule: every move test fails on 878f889, because the component is not where the test looks.

Preservation guards (denials, approver rule, gates) cannot fail on old code by nature, because the rule already holds. Each is written so it is not vacuous: it asserts the page loaded and the request was or was not sent. The builder proves each guard can fail by deleting or inverting the guarded line locally and recording the red run in the PR (mutation check).

Fixtures: esbuild mount with mocked fetch, as in v3-real-invoicing-staff-ui.spec.ts, for UI protocol. The seeded browser database (`.cache/part03-browser.json`) is used for full-page role runs.

### PR B
| acceptance check | test file and case | kind | suite | fails on old |
|---|---|---|---|---|
| S15 actual states | lane4-reports-status.spec.ts "a revoked publication reads Withdrawn, an expired link reads Expired with its date, nothing reads Reviewed" | positive | operator | yes (Expired word is new) |
| S15 denial | same file "viewer sees reports without share controls; no publish request is sent" | denial guard | operator | no (mutation-checked: remove `shares` check) |
| S21 role split | same file "operator opens Operations and is turned away from /operator/health with the safe note" | denial guard | operator | no (mutation-checked) |
| S20 words | lane4-reports-status.spec.ts "Assistance says connecting does not turn on AI; viewer has no Assistance" | positive plus denial | operator | yes (new words) |
| widths, axe, states | tests/ux/lane4-pages.spec.ts at 320/360/390/768/1440: no horizontal scroll, one h1, axe clean, loading/empty/error/denied | ux | ux | yes for new copy; layout rows mutation-free |

### PR C
| acceptance check | test file and case | kind | suite | fails on old |
|---|---|---|---|---|
| Hub on Money for owner and admin | lane4-money.spec.ts "owner and admin see Plans, Invoices and Payments on Money, and Reports no longer has them" | positive | operator | yes |
| Per-role matrix | same "Money for operator, reviewer and viewer shows Commercial progress and sends no customer-billing request" (combined with owner row, so the test as a whole fails on old) | denial | operator | yes (owner row) |
| Hub left mission room | same "a mission Replies tab has no billing section" | positive | operator | yes |
| Old addresses resolve | same "/operator?workspace=..#billing-invoices opens Money and focuses the Invoices block; #billing-plans the same"; lane4-money-addresses.test.ts "inSectionAddresses maps the four billing blocks to workspace-commercial" | recovery | operator plus integration | yes |
| Authenticator return | lane4-money-addresses.test.ts "the way back after a billing address goes to Commercial progress for owner and viewer" | recovery | integration | yes |
| Issuer link owner only | lane4-money.spec.ts "owner with the switch on sees Invoice issuer details beside Money; admin does not; owner with the switch off does not"; lane4-money-addresses.test.ts "invoiceIssuerSwitchOn is true only for exactly 'true'" | positive plus denial | operator plus integration | yes |
| Independent approver | lane4-money.spec.ts "on Money, the preparer is told a second person approves and the server refusal of a self approval is shown, nothing issued" | denial | operator | yes (mount) |
| Self approval when allowed | same "when one person may do both, the document is marked self approved" | positive | operator | yes (mount) |
| Expected-version race | same "a stale invoice position answers 409; the new invoice state is shown and the typed amount and reference stay" | recovery | operator | yes (mount) |
| MFA expiry while typing | same "payment amount typed, the check lapses (401 STEP_UP_REQUIRED), the dialog opens, after the code the same commandId is sent once and the typed values remain" | recovery | operator | yes (mount) |
| Compensation | same "a payment entered in error is reversed by a prepared reversal with a reason; the original stays listed as reversed" | positive | operator | yes (mount) |
| Reported vs confirmed | same "for BDT and USD records, Money shows Reported receipts and Confirmed cash as separate labelled values in their own currency, no combined total" | positive | operator | no (preservation; mutation: remove confirmed figure) |
| Sample/real isolation | same "a sample deployment shows Sample invoices and no Invoices block, and sends no ?invoicing=real request" | denial | operator | yes (mount) |
| Group re-verify | same "a lapsed check shows one re-verify line for the Money billing group, not four" | recovery | operator | yes (mount) |
| Phone | zz-billing-phone.spec.ts updated (X5) plus lane4-money.spec.ts 320/390 "no horizontal scroll, jump links land on blocks" | ux | operator | yes |
| Real DB | unchanged suites as regression: customer-invoicing-real.test.ts, customer-invoicing-real-issuer.test.ts, customer-owner-issuer.test.ts, opportunities.test.ts | integration/RLS | integration | n/a (must stay green) |

### PR D
| acceptance check | test | kind | suite | fails on old |
|---|---|---|---|---|
| Direct denial per role | lane4-access-audit.spec.ts "admin at /operator/controls gets the role text and a way back; operator, reviewer and viewer at /operator/audit the same; owner sees both" | denial | operator | no (mutation: workspace.tsx:1048/:1020 are Lane 2, so mutation is run locally only) |
| Last owner | lane4-access.test.ts (real DB) "the only owner cannot be demoted or revoked: 409 and the row unchanged" plus UI "the refusal text is shown and the list reloads" | denial plus recovery | integration/RLS plus operator | UI part yes (new presentation) |
| Version race | lane4-access-audit.spec.ts "a change on a stale list answers 409, the current list is shown, the chosen role stays selected" | recovery | operator | yes (keeps choice: verify current code; if it already keeps it, mutation-check) |
| MFA expiry | same "role change after the check lapsed opens the dialog and retries once with the same commandId" | recovery | operator | mutation-checked |
| Audit denominator | same "Audit says Latest 50 changes and the filter says it filters those 50" | positive | operator | yes |
| RLS | lane4-access.test.ts "membership insert or update without fresh MFA is refused by policy" | denial | integration/RLS | no (existing rule; guard) |

### PR E
| check | test | kind | suite | fails on old |
|---|---|---|---|---|
| Manual route without pack | lane4-routes-readiness.spec.ts "a route without a pack reads Manual, no readiness is claimed, qualification is not blocked" | positive | operator | yes for new words |
| Readiness owner/admin | same "operator cannot open Control Center or Readiness by address" | denial guard | operator | no (mutation) |
| No behaviour change | same "publish, import and save send byte-identical payloads to the fixture recordings of 878f889" | guard | operator | no (golden payload) |
| 2c not installed | same "without the 2c marker the screen never says installed" | denial | operator | no (guard) |

### PR F
| check | test | kind | suite | fails on old |
|---|---|---|---|---|
| Issuer owner only | lane4-owner-auth.spec.ts "admin at /operator/invoice-issuer sees the owner-only text; switch off is 404" | denial | operator | no (mutation) |
| Keep work on step-up | same "a typed issuer detail survives the in-place check and is sent once" | recovery | operator | no (mutation) |
| Owner page | same "operator gets the role text; admin and owner see the board; no secret value is in the HTML" | denial plus positive | operator | no (mutation) |
| Support states | tests/ux/lane4-support.spec.ts "problem report: loading, network timeout, success only after the response" | recovery | ux | yes for new copy |
| Sign-in return allowlist | lane4-owner-auth.spec.ts "an outside next= address returns to /operator" | denial | operator | no (guard) |

### PR G
| check | test | kind | suite | fails on old |
|---|---|---|---|---|
| Counts equal the read | lane4-founder-metrics.test.ts (real DB) "the Business Overview numbers equal operations.dashboard for the same tenant" plus spec "the block renders the fixture's numbers and denominators" | positive | integration plus operator | yes |
| Unknown on failure | spec "a failed read shows Not available and Retry, never 0" | recovery | operator | yes |
| Finance only for owner/admin | spec "operator sees counts without money" | denial | operator | yes |
| Tenant isolation | lane4-founder-metrics.test.ts "a second tenant's missions are not counted" | denial | integration/RLS | no (guard) |
| No hardcoded totals | lane4-founder-metrics.test.ts "the source of operations.tsx contains no literal count from the Nov 24 record" (pattern test) | guard | integration | yes (test is new) |

CI: lane4-*.spec.ts files sit in tests/operator and are distributed by the existing six-shard rule (tests/operator-shards.test.mjs). The one allowed ci.yml line is used only if the Guardian wants lane4-money.spec.ts run again with `CORRIDRA_UX_SHELLS_V2` on. That would be added beside the existing shard-4 shells-on step (ci.yml:342-346), because the move behaves differently with the shell on (one panel mounted). Recommended: yes, for PR C.

---

## QUALITY

| section | how this plan meets it |
|---|---|
| clean | One new component (MoneyControls) that only composes existing bodies; no logic copied; unused imports removed from delivery-experience; one switch helper shared by Owner page and Money. |
| secure | No server entry point, schema or SQL changes. Every gate stays server-side (SQL fresh_mfa, RLS, owner-only issuer). The client issuer flag only hides a link; the screen re-checks. No new data reaches a role that did not have it. |
| easy to use | Money now holds all money controls in one place, so the owner no longer opens a mission's Reports or Replies view to issue an invoice. The re-verify for billing is one line for the group. Typed work is kept across the check. Denials say why and give a way back. |
| durable | Commands keep commandId and expectedPosition/expectedVersion; retry once after the check; append-only money untouched; loading, empty, error, denied, conflict states tested per page. |
| maintainable | Tests named by behaviour; move tests fail on old code; guards are mutation-checked; COVERAGE.csv rows S13a, S14, S15-07 updated by the Guardian's records PR with the old and new location. |
| easy to change and scale | No country forks; currencies stay per row; block addresses stay a closed list in one file; Lane 3 can move services without touching Money. |
| observable | Not affected beyond existing logging; no new silent job. Read failures are visible as "Not available", never zero. |
| fast enough | No new query. Billing reads move from Reports to Money; with the shell on, only the open panel reads. The Business Overview reuses the dashboard read already made on that page. |

---

## UI (per page; UI/UX.v4 with v4.1 desk rules and the Option D row; no separate designer for this lane)

Common to every page:
- Shared team shell. One h1 (the page title). One purpose sentence. At most one primary cobalt action per region, left-aligned.
- Tokens only: no raw colours, no inline font size or px spacing, no `text-transform`.
- Title Case for actions only. No em dashes. Sample data labelled "Sample". Unknown shown as "Not available", never 0.
- ISO currency code with exact original amounts, and real dates like "15 Dec 2026" with time zone where a time is shown.
- Touch targets of 44 px up to 768. Axe clean.
- States: loading, empty, error, denied, conflict, success. Each new design ships without a switch (Option D), but every functional switch keeps its off state (G5).
- Measured at 390, 768 and 1440; the UX gate also runs 320, 360, 1024 and 1920. Page length: desktop 1 screen, phone 1.5 to 2 screens with disclosures closed.

**S13 Money (`/operator/commercial`)**
- 1440: title "Money", purpose "Recorded amounts, invoices and payments, in the currency they were recorded in." Figures strip (Lane 2), list tabs (Lane 2), then "Plans, Invoices and Payments" section with jump links (Plans, Sample Invoices, Invoices, Payments) and, for the owner, a text link "Invoice Issuer Details" at the right of the section heading line (left-aligned under the heading on phone). Contextual text links "Facilitated Trade" and "Programme Economics" to Dashboard tabs.
- 768: one column, jump links wrap.
- 390: one column, the billing section folds per block (existing phone fold), the jump links become a wrapping row of 44 px targets.
- States: hub hidden for operator, reviewer and viewer (no empty box). One re-verify line when the check lapsed. Real invoicing off says what is needed (existing words). Made-up issuer notice stays.
- Copy: the heading stays "Plans, invoices and payments" exactly as today. Headings are not actions, so sentence case is correct, and the section's accessible name (`aria-label`) is what existing tests find. Jump links are actions, so they are Title Case: "Plans", "Sample Invoices", "Invoices", "Payments". Today's "Sample invoices" link word changes, and zz-today.spec.ts:385-470 must follow (X5).
- Designer flags: Q3 (four Option D Money views as tabs or links), Q4 (six figures), whether the issuer link sits in the section heading or in the page header actions.

**S14 Invoice issuer (`/operator/invoice-issuer`)**
- All widths: existing WorkspaceShell with eyebrow "OWNER ONLY" kept, form one to three fields per step (existing), "Back to Your Workspace" becomes "Back to Money" linking to `/operator/commercial` only if section addresses are on; otherwise unchanged.
- States: switch off 404, non-owner denial text, saving success only after the response.
- Designer flag: none.

**S15 Reports (`/operator/delivery`)**
- 1440: one table-like list of publications: title, mission short reference, audience, StatusChip (Approved, Withdrawn, Expired), date. Detail in the existing panel.
- 768: two-line rows.
- 390: labelled cards.
- States: EmptyState "No reports yet" (existing icon), read error with Retry, viewer read-only.
- Designer flag: StatusChip tone for Expired and Withdrawn (Q6 also covers filters).

**S18 Team and access (`/operator/controls`)** and **S19 Audit (`/operator/audit`)**
- 1440: members table (name, role, scopes, status) with Change Role and Revoke Access in the centred Dialog. Invitations below. Feature controls in a disclosure.
- 390: member cards; actions open the same Dialog.
- Audit 1440: list of the latest 50 (time, event, record, actor) with ShowMoreList at 10. 390: cards.
- States: denial text for admin on controls, version conflict dialog keeping the choice, last-owner refusal in words.
- Designer flag: Q5 audit filter.

**S16/S17 Routes and settings, Control Center, Readiness**
- Route pack editor layout stays as route-pack-editor.md section 5 (already measured). Control Center and Readiness get the page pattern title and one purpose line. Readiness rows use StatusChip with the recorded readiness label (operations.tsx:114-126), never green from deployment.
- Designer flag: none (spec exists).

**S20 Assistance (`/operator/assistance`)**
- 1440: policy summary, Connect AI form (existing steps), runs list. 390: one column.
- Copy: "Connecting a provider does not turn on AI. An owner turns it on separately, and every answer is reviewed."
- Designer flag: none.

**S21 Status (`/operator/operations`, `/operator/health`, `/operator/readiness`)**
- Operations: recovery list and retry. Health: owner/admin only. Deferred items named as "Not available yet: scanning; real payments and payouts", once, where functional.
- Designer flag: none.

**S22 Owner (`/operator/owner`)**
- Existing board (Status, Waiting on the Corridra team, switches read only) in the page pattern; workspace choice links kept.
- Designer flag: whether the board moves under Business > System status in the breadcrumb (Lane 1 word).

**S23 Authenticator** and **S24 Support and recovery**
- Centred StepUpDialog unchanged in behaviour. Authenticator page keeps "Verification does not grant a new role or change your country scope." Sign-in, setup, forgot and reset keep their steps, with presentation polish only. Problem reports: success only after the response; timeout says "We did not hear back. Your report is kept. Try Again."
- Designer flag: none.

**Dashboard Business Overview (PR G)**
- 1440: one row of up to six counts with denominators ("Qualified 4 of 11 submitted"), then per-currency fee economics for owner/admin.
- 390: two columns of counts.
- Designer flag: Q8 placement versus the Today "Business overview" view (Lane 2).

---

## Page acceptance card (per page; the builder fills one per merged PR)

For S13, S13b, S14, S15, S16, S17, S18, S19, S20, S21a/b/c, S22, S23, S24a/b:
1. Page ID and exact production URL with a tenant-safe test workspace; merged and deployed SHA (read the Vercel deployment, not the PR).
2. Capabilities retained or moved, each with its test: for S13, the four billing blocks now on Money; for S15, billing removed with its new home named.
3. Real role evidence for owner, admin, operator, reviewer and viewer: allowed or denied, with redacted screenshots. Direct-link denial for each role without access.
4. Screenshots at 390, 768 and 1440, before and after; 320 no-scroll proof.
5. States shown separately: loading, empty, error, denied, conflict, success, and functional switch off where it applies (issuer, owner page, view as, invites, route pack form, AI connect, real invoicing).
6. Money pages: reported vs confirmed cash per original currency; approver rule shown; made-up issuer marking present or replaced by the owner's real details (never by the team).
7. Remaining limitations and deferrals named: real payments and payouts closed, D01 to D08 closed, scanning deferred, native review open, 2c not installed.
8. Owner sign-off: Pending.

---

## FOCUSED CHECKS FOR THE BUILDER (from /home/user/corridra)

Every PR:
```
node scripts/authority.mjs stamp
node scripts/check-git-branch-budget.mjs
node scripts/gate.mjs format -- pnpm format:check
node scripts/gate.mjs lint -- pnpm lint
node scripts/gate.mjs typecheck -- pnpm typecheck
node scripts/gate.mjs test -- pnpm test
node scripts/gate.mjs build -- pnpm build
node scripts/gate.mjs docs -- pnpm test:docs
node --test tests/design-system.test.mjs tests/design-system-guard.test.mjs
node scripts/gate.mjs ux -- pnpm test:ux
node scripts/gate.mjs e2e -- pnpm test:e2e
node scripts/gate.mjs operator -- pnpm test:operator
```
PR-specific (focused first, then the full suites above):
```
# B
node scripts/gate.mjs lane4-b -- pnpm test:operator tests/operator/lane4-reports-status.spec.ts
node scripts/gate.mjs lane4-b-ux -- pnpm test:ux tests/ux/lane4-pages.spec.ts
# C
node scripts/gate.mjs lane4-c -- pnpm test:operator tests/operator/lane4-money.spec.ts tests/operator/v3-real-invoicing-staff-ui.spec.ts tests/operator/v3-invoicing-ui.spec.ts tests/operator/zz-billing-phone.spec.ts tests/operator/zz-today.spec.ts tests/operator/team-today-v41.spec.ts tests/operator/team-today-layout.spec.ts
node scripts/gate.mjs lane4-c-int -- pnpm test:integration tests/integration/lane4-money-addresses.test.ts tests/integration/ux-operator-urls.test.ts tests/integration/authenticator-check.test.ts tests/integration/v41-sweep-fixes.test.ts tests/integration/customer-owner-issuer.test.ts tests/integration/owner-page.test.ts
node scripts/gate.mjs lane4-c-db -- pnpm test:integration tests/integration/customer-invoicing-real.test.ts tests/integration/customer-invoicing-real-issuer.test.ts tests/integration/opportunities.test.ts
# D
node scripts/gate.mjs lane4-d -- pnpm test:operator tests/operator/lane4-access-audit.spec.ts tests/operator/v3-member-roles-ui.spec.ts tests/operator/zzz-view-as.spec.ts
node scripts/gate.mjs lane4-d-db -- pnpm test:integration tests/integration/lane4-access.test.ts tests/integration/ws-d-team-control.test.ts tests/integration/team-owner-audit.test.ts tests/integration/view-as-database.test.ts
# E
node scripts/gate.mjs lane4-e -- pnpm test:operator tests/operator/lane4-routes-readiness.spec.ts tests/operator/route-pack-editor.spec.ts tests/operator/route-pack-editor-edit.spec.ts tests/operator/route-pack-editor-pack.spec.ts tests/operator/route-pack-editor-data.spec.ts tests/operator/route-pack-editor-more.spec.ts
# F
node scripts/gate.mjs lane4-f -- pnpm test:operator tests/operator/lane4-owner-auth.spec.ts tests/operator/zzz-owner-page.spec.ts tests/operator/v3-invoice-issuer-ui.spec.ts tests/operator/v41-step-up-recovery.spec.ts tests/operator/zz-authenticator-result.spec.ts tests/operator/v3-code-signin.spec.ts tests/operator/problem-report-queue.spec.ts
# G
node scripts/gate.mjs lane4-g -- pnpm test:operator tests/operator/lane4-founder-metrics.spec.ts
node scripts/gate.mjs lane4-g-db -- pnpm test:integration tests/integration/lane4-founder-metrics.test.ts
```
Integration with a real database is required for C, D and G (money, membership and audit, aggregate). Neither design baseline may rise. Record exact receipts and what was not run in the work log.

---

## STEPS (G7 order; one open PR at a time on `claude/option-d-business`; each leaves main releasable)

1. **PR B (LEAN).** Reports, Assistance, Operations and Health presentation, plus ws-lane4.ts (X6 import line through the Guardian). Merge, verify the release SHA, update docs.
2. **PR C (FULL, Opus, 2 independent reviewers).**
   - Precondition: Guardian answers Q1 and Q2 and lands or grants X1 to X5. Under Q1 option a, Lane 3's Inbox Service Requests tab is on main first.
   - Content: MoneyControls, delivery-experience mount removal, owner-access helper, dash-money words, tests.
   - Rollback is one revert of the PR, X-diffs included.
3. **PR D (FULL).** Team and access, Audit, View as presentation.
4. **PR E (FULL for readiness).** Control Center, Readiness and route pack editor presentation. No action change.
5. **PR F (FULL).** Owner page, issuer page, authenticator, sign-in and recovery, problem reports presentation.
6. **PR G (FULL).** Business Overview from the existing aggregate read. After merge, the owner's authorised production read fills the acceptance card counts.

The records PR A is the Guardian's: it updates COVERAGE.csv rows S13a, S13b, S14 and S15-07 with the new homes, and adds the work log and ledger entries.

---

## OPEN QUESTIONS (for the Guardian unless marked owner)

**Q1. Where do service requests go in PR C?**
- (a) Lane 3's Inbox tab lands first. PR C then removes services from Reports, and Lane 1 makes `#billing-services` open the Inbox tab.
- (b) Recommended if Lane 3's tab is not on main: PR C moves all five blocks to Money unchanged, `billing-services` maps to `workspace-commercial`, and the Today links keep working through X2. Lane 3 later moves services from Money to Inbox and updates X2 and X4.

Either way, no capability is unreachable at any merge.

**Q2. Ownership grants for PR C.**
- New files `app/operator/money-controls.tsx` and `money-controls.css`. The fallback is to export MoneyControls from customer-real-invoicing.tsx and put the CSS rules in globals.css (not owned, worse).
- Edit rights on the X5 test files and the operator-overview.css billing rules.
- The X6 messages.ts import line.

**Q3 (designer or owner).** Money as Option D's four tabs (Corridra services, Facilitated trade, Programme economics, Corrections), or the existing Money body plus links into the Dashboard tabs?
- Tabs need a Lane 2 change to opportunities.tsx SubTabs and risk a second tab bar.
- Links need nothing new. Recommended: links.

**Q4 (designer or owner).** Add "Reported, not confirmed" to the Money figures strip (six figures, amending D12), or keep reported receipts in the Mission yield card as today? Both are already shown separately and exactly. It is a Lane 2 one-line diff if chosen.

**Q5 (designer).** Audit: a client filter over the latest 50, labelled as such, or no filter until a reviewed server filter, pagination and export exist (backend, separate PR)?

**Q6 (designer).** Reports filters (audience, owner, date, type) across all reports need a server query. Should they wait for a reviewed backend PR, while B ships status words only (recommended)?

**Q7 (VERIFY).** The Owner page comment (owner/page.tsx:88) and INVENTORY S22-01 claim a fresh authenticator check at page level, but the code (:104-117) checks only session and owner/admin role. Which record is corrected? Lane 4 changes neither the check nor the gate.

**Q8 (owner, via Guardian).** Founder metrics for row 8 (unassigned vs overdue, placeholder owner, sample vs real provenance) need new aggregate fields. Should that be a separate reviewed backend PR after G, or deferred? Also: should the Business Overview block sit on Dashboard (Lane 4) or only in Today's Business overview view (Lane 2)?

**Q9 (process).** ui-direction.md is 318 KB with very long table rows. This plan read the binding sections and the Option D row in full and the historical sections by outline. Confirm that is acceptable for the brief's "read whole", or have the builder of each PR read it whole before the first visible change, as its Definition of Done requires.

**Q10 (INVENTORY discrepancy, no action in Lane 4).** S16-02 records `config.manage` owner in the permission map while the page gate and SQL for synthetic config allow owner or admin. Lane 4 changes neither (G3/G5). The Guardian may want it recorded.

## Guardian G76 answers (29 Nov 2026, final)
1. PR C waits until Lane 1 (shell) and Lane 2 PR1 merge; then the Guardian grants the X1-X5 edits to the Lane 4 builder on the then-current main (no cross-lane edits while those lanes are in flight).
2. Q1: option (b), all five blocks move to Money in PR C; Lane 3 moves services into its Inbox tab later. Nothing becomes unreachable.
3. Q2 granted: app/operator/money-controls.tsx and money-controls.css (new), the messages.ts import line for ws-lane4.ts (X6, additive), and edit rights on the existing test files that pin billing in Reports (PR C only).
4. Money views: links into Dashboard, not tabs. "Reported, not confirmed" strip: deferred to after Lane 2 PR1 merges. Audit and Reports filters: not in this lane (backend change, separate later PR).
5. Q7 owner page fresh check: change nothing in Lane 4; the Guardian records the comment/code mismatch for a separate security check.
6. Q8: founder metrics needing new aggregate fields are out of PR G; PR G uses only existing reads.
7. Q9: builders read the binding sections, the Option D row and How to build / Definition of done in full; history sections by outline. Accepted.
8. Q10: recorded by the Guardian; Lane 4 changes neither rule.
Order now: PR B first on claude/option-d-business.
