# ADR-098: Request messages, free questions, message files, and the withdrawal reason shown to the team

Status: Proposed, 3 December 2026 (corridra-architect, stamp auth-6ac1beffa33d), for the owner's team. Authority: owner, 3 December 2026 ("build fully incl. new server commands"), which replaces the "no new server command" line of customer-account-v18.md. Number 0097 is left free on purpose: the brief names ADR-097 and PR 720 as another line of work.

Amends forward: ADR-096 contracts 3 (attachments) and 4 (messages), which this record narrows and makes buildable; and the privacy line of `customer-request-withdrawal-migrations/0002` ("never returns the reason"), by one new, separate read. ADR-056 (scanning deferred, files BYPASSED) is applied, not changed. ADR-096 is not edited.

## Context

A customer can already withdraw a request and take it back (`customer.withdraw_request`, `customer.restore_request`; events `customer.request.withdrawn` and `customer.request.restored` are appended with ids only). The team sees only "withdrawn, when" (`app.mission_request_withdrawal`); the reason stays with the customer. Team replies live in `app.mission_reply` (insert by owner, admin, operator; the customer reads them in `progress.replies`). The customer has no way to write back, ask a question or send a file. The hosting platform limits a function request body to about 4.5 MB.

## Decision

1. **One new optional module** `customer-request-message-migrations` (own installer, own applied table, file hashes recorded, additive only, nothing existing replaced). Its control starts closed; only the owner's install run opens it (same pattern as request withdrawal). Until open, every command answers "closed" and the screens say it is not available yet.
2. **Records, all append-only (`app.reject_rewrite()`), RLS on, no direct grants to runtime or auth roles; every access is through SECURITY DEFINER functions that take the actor from `customer_private.request_actor()` and never from the browser:**
   - `customer_private.request_message_control` (versioned open/closed row).
   - `customer_private.request_message(id, seq identity, request_id -> owned_request, principal_id, kind 'message'|'question', body 1..4000 chars, command_id unique, created_at)`.
   - `customer_private.request_message_file(id, request_id, principal_id, name, mime, bytes 1..4194304, sha256, storage_ref, scan_status CHECK = 'BYPASSED', command_id unique, created_at)`. A CHECK holds the type allowlist: PDF, PNG, JPG, DOCX, XLSX, CSV, TXT.
   - `customer_private.request_message_attachment(message_id, file_id unique, ordinal 1..5)`.
   - `customer_private.withdrawal_reason_share(effective_from)`: one row written at install.
3. **Customer functions** (`customer.*`, signed in, same actor rule as withdrawal): `send_request_message(request, command, body, file_ids[])`, `ask_request_question(request, command, body)`, `reserve_request_file(...)` / `record_request_file(...)` for the upload step, `list_request_messages(request)` (the one thread: customer rows plus the team's existing `app.mission_reply` rows read in place, never copied or changed, ordered by time then id; author is "You" or "Corridra team"), `request_message_state()` (open, and whether the withdrawal reason is shown to the team).
4. **Refusals.** An unknown request, a request that is not yours, a revoked request and a malformed id all raise the same `42501 'Request is not available'`, and the route answers the same 404 body. A repeated `command_id` for the same request returns the stored result and writes nothing; the same id for another request, person or kind is refused the same way. A withdrawn request can still be written to (a customer may need to explain), but a revoked one cannot. Limits are enforced in the database and again in the route: more than 5 files, a type outside the list, a size above the limit or a hash mismatch refuse and store nothing.
5. **Events.** Each message, question and file appends a `app.domain_event` and `app.audit_event` in the withdrawal pattern: ids and a type (`customer.request.message_posted`, `customer.request.question_asked`, `customer.request.file_added`), never the words, the file name or the reason. Withdraw and Undo keep their existing events; the build adds a test that proves them, no new SQL.
6. **Team side.** Read: `app.mission_customer_messages(mission)` and `app.mission_message_file(file)`, with the same checks as `app.mission_request_withdrawal` (owner, admin or operator; fresh authenticator check; same side, sample or real; mission belongs to the workspace in the session). They return the customer's messages and questions with author "Customer", and files with scan state. The team answers with the existing reply path (`app.mission_reply`, ADR-096 contract 4 "today's team replies unchanged"); nothing about that insert changes. Files are shown to the team as **"not scanned"**, never "clean".
7. **Withdrawal reason to the team.** A new read `app.mission_request_withdrawal_detail(mission)` returns the reason, only for withdrawals recorded at or after `withdrawal_reason_share.effective_from`. Older withdrawals were made under the promise that the reason stays private, so they keep it. The customer's withdraw sheet says, in words from the designer, that the Corridra team will read the reason; it shows that line only while `request_message_state()` says the reason is shared. The reason is never in events, logs or errors.
8. **Files.** Stored in the same private EU object store as evidence and profile pictures (ADR-088 pattern), under their own path `message/<request id>/<file id>`, through a new small backend in `packages/evidence/src/` that reuses `assertPrivateBlobConfiguration` and the same settings. No provider URL ever leaves the server: downloads are bytes through a signed-in route (customer) or a staff route, with `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff` and a hash check on read. **Per file limit is 4 MB, not 10 MB**, because the platform refuses a request body above about 4.5 MB; each file is sent in its own request and up to 5 are attached to one message. Reaching 10 MB needs a direct-to-store upload flow, which is new infrastructure and the owner's decision.
9. **Scan stance (ADR-056).** `scan_status` is the constant `BYPASSED` (the CHECK admits nothing else until a scanner exists). The words "scanned" and "clean" never appear for these files.

## Consequences

- Installing opens nothing: customers see the Messages composer and Ask a question only after the owner's install and enable. Before that, routes answer 503 and the screens show one plain "not available yet" line.
- The team gains a reason they could not read before; this is a deliberate, disclosed change with a cut-over date.
- Orphan files (uploaded, never attached) are never shown; their retention follows the existing customer-data retention job and is not built here.
- Unread state per person (ADR-096 contract 4) is not in this record; the tab shows no unread count until it is decided.
- Rollback: pause sets the control closed (a new immutable row); no data is removed; routes and screens return to "not available".

## Rejected options

- Copying team replies into the new table: duplicates history and risks drift. Reading in place keeps the originals.
- Putting customer messages into `app.mission_reply`: its policies admit staff only and its guard checks the actor is staff.
- A 10 MB file through the route handler: fails on the platform. Client-direct upload: new infrastructure, not invented here.
- Replacing `customer.withdraw_request` to store a "shared" flag: hash-gated replacement of a live function for no gain; a cut-over row does the same.
- Showing old withdrawal reasons to the team: breaks the earlier promise.
