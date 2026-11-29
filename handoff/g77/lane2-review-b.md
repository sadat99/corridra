# Lane 2 PR 2 review B findings (at e0bf65f0)
1. BLOCKING mission-withdrawal-note.tsx:69 + operator-assignment.ts withdrawalRequested: for an operator on a mission they do not own, the boolean answers false (not null), so the ReverifyLine disappears and a customer withdrawal is silently hidden. Fix: return null for a mission outside the caller's scope. Add a test.
2. SHOULD-FIX 0001 set_mission_service_target + trigger guard_mission_target_due: commitment can be set earlier than current due_at; then close/cancel/pause/reassign that resend due_at (ms vs microsecond mismatch, missions.tsx:201/216) are refused with "That change is not allowed". Fix: refuse/warn target_at < due_at, fire only when due moves later and never on terminal transitions, map words in staff-db-error. Add close/cancel-with-commitment test.
3. SHOULD-FIX team-assignment.tsx:367-369 NextActionForm: client validation shows saveFailed "Try again" instead of what to fix; add field-level messages and length hint.
4. SHOULD-FIX REFUSED outcome has no test in operator-assignment-bulk.test.ts; prove only that item rolls back.
5. NOTE docs/adr/README.md:138 and documentation-map.json: "decided and built in PR 3" -> "to be built in PR 3".
6. NOTE today-views.tsx AssignmentExceptions summary says "Not available" while list shows PR1 exceptions.
7. NOTE withdrawalRequested runs full operator_today_counts per room open; perf.
Stamp note: HEAD stamp differs only from this PR's own ADR index row; base stamp matches.
