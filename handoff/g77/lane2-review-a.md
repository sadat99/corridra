# Lane 2 PR 2 review A findings (at e0bf65f0)
1. BLOCKING (same as B1, found independently) mission-withdrawal-note.tsx:69, operator-assignment.ts:332-337, 0001:357: operator on non-owned mission gets false instead of null; ReverifyLine hidden; also team-today-items.ts withdrawalRequested: withdrawn.has(id) false for non-owned missions.
2. SHOULD-FIX operator-assignment.ts:65-86 refusal(): raw Postgres messages (<=200 chars, codes 42501/23514/23505/22023/P0002) reach the client, e.g. concurrent same commandId on two missions -> "duplicate key value violates unique constraint ...". Use staffRefusal unsafe filter from apps/web/lib/staff-db-error.ts.
3. SHOULD-FIX 0001:322-331, 284-285: correlated NOT EXISTS over app.mission_command with no (tenant_id, mission_id) index; withdrawalRequested runs whole todayCounts for one boolean. Add additive partial index and a single-mission withdrawal read.
4. NOTE 0001:209,247 input hash uses target::text/due::text (session TimeZone dependent).
5. NOTE 0001:143 regex lowercase-only UUID vs zod uppercase.
6. NOTE workspaceRefusal hides commitment reason when trigger refuses (overlaps B2).
7. NOTE scripts/operator-browser-server.ts unchanged; browser spec stubs API; files outside plan FILES list (today-views.tsx, team-assignment.tsx/.css, ws-lane2.ts).
Guard edits ruled not weakening (reader-parity line, documentation-map entry).
