# Guardian G76 decisions for Option D lanes 2 and 3 (29 Nov 2026), stamp auth-35961e6a8215
Production read 29 Nov (Vercel): CORRIDRA_UX_TEAM_DESK_V41, SHELLS_V2, MISSIONS_V2, OPERATOR_DESK, SUPPLY_SOURCES all "true".
1. Mission room: CORRIDRA_UX_MISSIONS_V2 is "true" in production, so Lane 2 makes /operator/missions/[id] unconditional (Option D no switch); no behaviour change in production.
2. "owner/manager" for service targets (row 10) = owner and admin. No new role.
3. Row 9: operator self-claim is NOT built (needs a separately reviewed policy). Bulk assign owner/admin only.
4. Row 17 recorded consent = the customer accepts the new quote version through the existing customer quote acceptance path (or records a cancellation through an existing customer action); staff cannot record consent on the customer's behalf.
5. Row 26 approved channel = Corridra's existing outreach/messaging send path (ADR-090), in test mode until the owner says "live"; never personal channels or exported contact details; explicit per-mission scope and recorded helper consent required.
6. Row 30: inventory each manual path first; build only what has a real record path; recorded deferrals keep an honest label.
7. workspace.tsx, workspace-types.ts, desk-sections.tsx: Lane 2 owns. Lane 3 sends mount diffs to the Guardian.
8. Meetings board (access.tsx, meeting-board.css, meeting-columns.ts): Lane 3.
9. ADR numbers: Lane 2 takes 0094, Lane 3 takes 0095 (confirm next free number in docs/adr first).
10. Orphaned staff API routes (organisation-source-rights, organisation-link-closed-claims, organisation-link-redaction, organisation-suppression, network-rule, commercial-origin): out of scope; list in All Tools only if a screen already exists. Raised to the owner separately.
11. Records (ledger, PLAN_STATUS, work log), guard baselines, navigation words, operator-urls, ws-e.ts: Guardian/shell only.
12. Migrations: test install through the reviewed installer; production install waits for the owner's word.
