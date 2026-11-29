# Owner rulings on v18 canvas conflicts (29 Nov 2026, first hand to G77, answer to a multi-select question)
Question asked: "The v18 canvas clashes with locked UI/UX.v4 rules in 12 places. Your newer 'apply the redesign 100%' wins unless you say otherwise, and the winning rows get amended in ui-direction.md quoting your words. Which canvas choices should win? (Unticked items keep today's rule.)"
Owner ticked ALL FOUR options:
1. "All visual layout (Recommended)": canvas wins on the horizontal six-step stage bar, underlined tabs in the request room, back-arrow context links, phone bottom bar instead of drawer, pill-shaped buttons/filters/search, progress bars, 5 fields on wizard step 1, Home without the Today card and lanes.
2. "Show 'not needed' stages": show "Visit · not needed" as in the canvas. Needs a new server record of skipped stages first (server work). Until that record exists the page shows "Not tracked yet". The record is a separate PR (architect, migration, installer).
3. "Drop Listen in signed-in header": canvas wins; Listen leaves the signed-in header (public header and rail Help sheet keep it).
4. "Canvas journey words": use Buying / Selling / Delegations everywhere.
Earlier the same session: "update the current site as per the redesign proposal 100% correctly. keep exisitng thing where redesign didnt suggest anything new" and "dont break em-dash rule".
Still binding (not overridden): honesty rules (no fake data, no dead buttons, real trust labels only, sample stays "sample" per ADR-061), the 28 Nov off switch at exactly "false" for CORRIDRA_UX_ACCOUNT_V18, no em/en dashes, Title Case actions, tokens over raw values, AA contrast, native review open (English values for new keys), no guard baseline raises without the reviewer ruling.
Amend each overridden ui-direction.md row in the same PR, quoting the owner's words above, scoped to the customer account v18 surfaces.
