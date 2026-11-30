# ADR-096: Server contracts the customer account v18 screens wait for

Status: Proposed, for the owner's team. Date: 29 November 2026. The screens it serves are customer account v18, live by default behind `CORRIDRA_UX_ACCOUNT_V18` (off only at exactly `"false"`, docs/agents/ui-direction.md, 28 Nov 2026 rule).

This record contains no SQL, migration or installer change, and adds no switch. Class A work (auth, money, history, migrations) follows after the owner accepts it, under the full process. Until each contract below exists, the v18 screens say plainly that the part is not available yet and show no control that would do nothing.

## Context

The v18 customer screens (Home, My Work, one request with seven tabs, Start a request, Companies, Delegations, My Businesses, Invoices, More) are built on the records that exist today. Requests are private to their creator (`customer.private_requests` lists only the creator's own). The parts below have no record or function yet.

## Contracts

Each contract names the function, who may call it, what it returns, what it must refuse, and the test that proves it. Every write keeps the original as sent and records who, when and what changed.

1. **Shared business requests.** `list_business_requests(business_id)` and `read_business_request(request_id)`: callable by a member of the business whose role allows requests; returns only requests whose business matches; refuses non-members and unknown ids with the same answer. Test: member sees a colleague's request; a non-member sees nothing and cannot tell it exists.
2. **Versioned request edits.** `change_request_answers(request_id, expected_version, answers)`: creator or authorised member; appends version n+1 and never edits version n; refuses a stale `expected_version`; refuses after the request is closed. `list_request_versions(request_id)` returns every version with date and author. Test: v1 stays readable byte for byte after a change.
3. **Attachments.** `add_request_file`, `list_request_files`, `remove_request_file` (hides, never deletes history): size and type limits set by the owner; malware scan result recorded before the file is shown; same access as the request. Test: a file added by one member is listed to the others and not to outsiders.
4. **Two-way messages.** `send_request_message(request_id, body)` and `list_request_messages(request_id)`: customer and team messages in one ordered thread; today's team replies migrate in unchanged; unread state per person. Test: order and authorship are stable; a customer cannot post into another business's request.
5. **Customer meeting answers.** `answer_meeting(meeting_id, answer, proposed_times?)` with answers `accept` or `ask_other_time`: only the invited customer; records the answer and time; the team sees it; refuses past meetings. Test: answering twice keeps both records and the latest wins.
6. **Invoices.** `list_invoices(business_id)`, `read_invoice(invoice_id)` and a download of the issued document: visible by role (owner and billing roles); amounts are exact money from issued records, never recalculated; no sample or placeholder plan is shown. Test: a member without billing role gets a refusal.
7. **Ask Corridra to run one (programme).** `request_run_for_me(programme_id)`: creates a task for the team; no money moves; the customer sees it as asked.
8. **Programme controls.** Cancel, announcements and publish-live as separate functions, each with role, audit record and a refusal when the programme is already live or closed.
9. **Account.** Data export request, email change (confirm at the new address before it takes effect), support tickets, one notifications page (read and mark read), personal workspace naming. Each is its own function with its own audit record.
10. **Analytics events.** Named events for the v18 steps, with no personal text in them; the owner decides the sink.

## Screen states until each contract exists

Files, Messages (reply), Details and changes (edit and history), meeting answers, invoices and programme controls show a short "not available yet" line. They never show a button that does nothing and never invent a record.

## Acceptance

Each contract is accepted only when its test passes against the real database in CI and the matching screen reads the real record. Nothing moves to VERIFIED from this record alone.
