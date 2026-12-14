# Known issues and lessons

**Document status: CURRENT.** Read before debugging CI. Entries are lessons, newest last. See the [plan status register](../PLAN_STATUS.md).

Read this before debugging CI or deciding who may merge. Add an entry when a failure takes more than one run to explain. Each entry gives what was seen, the cause (proven or inferred), the fix and how to avoid a repeat. Dates are 2026, UTC.

## CI and test failures

### KI-01 Scoped delivery test red on about half of runs (fixed)

- **Seen (22 Oct):** `operator (3)`, `tests/operator/workspace.spec.ts`, scoped delivery test, a 180 s wait on the workspace read. Main CI39800962758 on the PR132 merge, then PR133 and PR134 heads.
- **Cause, proven in one run (39842482886):** the MFA verify returned `429 Too many requests`. Sign-in and `/two-factor/*` are limited to 5 per 60 s with database storage (`packages/auth/src/index.ts:59-69`), and the operator tests run serially, so counters from earlier sign-ins can still be live. **Inferred, not traced:** the shared test address is the counter key. Earlier failures had the same signature but did not print the status.
- **Fix:** PR134 (`becb052`). The test clears `identity."rateLimit"` in the browser-test database before its sign-in and throws the verify status and error body. Main CI was green on `becb052`, `c23ea62` and `62205d2`. The limiter is unchanged.
- **Avoid:** print the failing response status before naming a cause. If another test returns 429, give it the same reset. Never raise a limit or disable the limiter to pass a test.

### KI-02 `operator (2)` stalls in the browser runtime install (explained 23 Oct, mitigated)

- **Seen twice on 23 Oct and 22 Oct, both `operator (2)`:** (1) main run 39800962758, cancelled by the 30-minute job timeout: `playwright install --with-deps chromium` printed its last `apt-get update` line at 15:04:23 and nothing until the cancel at 15:32:10, while the same step took 22 to 38 seconds in the other jobs of that run. (2) PR146 run 39926542807: the same step reached the package download and crawled (a 3.5 MB package took 67 s and was ignored, later ones took minutes) until the 6-minute step timeout. No test ran either time.
- **Cause:** the Ubuntu package mirror on the hosted runner (`azure.archive.ubuntu.com`) is intermittently very slow, at the index step in the first case and at the package download in the second. It is runner infrastructure, not the application or the tests.
- **First mitigation was wrong:** a step timeout stops the step but not the root-owned `apt-get` it started, which kept the dpkg lock; the retry then failed with `Could not get lock /var/lib/dpkg/lock-frontend`. Lesson: never assume a step timeout cleans up a root child.
- **Current mitigation (`ci.yml`, `browser` shards and `operator` jobs):** a step writes `/etc/apt/apt.conf.d/99-ci-resilience` (15 s HTTP timeouts, 3 retries) so a stalled connection fails inside apt; the first install has `timeout-minutes: 4` and `continue-on-error`; the retry (12 minutes: on PR146 a slow mirror made the retry need almost 6) kills any leftover `apt-get` and `dpkg`, runs `dpkg --configure -a` and installs again. The `browser` and `operator` jobs have a 45-minute limit instead of 30: on PR146 the recovery worked (the retry installed after a stall) but the old 30-minute limit then cancelled the `browser` job, which then needed about 19 minutes by itself. (Since 17 Nov 2026 `browser` is three shards and the integration tests are their own `integration` job; see KI-42.) Not yet seen to pass end to end after a stall.
- **Seen working (23 Oct, PR146):** in the `browser` job the first install stalled to its limit, the retry killed the leftover apt, installed in about 5 minutes and the tests started; the old 30-minute job limit then cancelled that job, which is why the limit is now 45. Later the `operator (3)` retry timed out at 6 minutes one second before Chrome finished, which is why the retry now has 12. The final PR146 head passed every job; whether that run met a stall was not checked.
- **Chromium cache (PR224, 31 Oct):** the Chromium download is cached, keyed on runner image, architecture and the exact Playwright version; apt is deliberately not cached, so `--with-deps` still installs fonts and system libraries through apt on every run.
- **If it recurs:** read the step durations (`list_workflow_jobs`) and the last apt lines; if the retry also fails, the mirror is down and one re-run is the answer. Do not change tests for it.

### KI-03 `validate` red on a superseded head (fixed at source 23 Oct)

- **Seen:** PR134, PR144, PR146. `validate` ran with `if: always()`, so when a newer push cancelled the older run it still rolled up the cancelled jobs and went red on a head nobody cares about, and each report woke the session.
- **Fix:** `ci.yml` now uses `if: ${{ !cancelled() }}`. A cancelled (superseded) run skips the roll-up; a failed job, or a job cancelled by its own timeout, still fails it, so real failures stay red. This takes effect for runs started after the change reaches main.
- **Reading events:** a check event whose `head_sha` is not the PR's current head is stale. Compare it with the head you last pushed and ignore it without comment. Only the current head counts.

### KI-04 Two wrong causes written as facts (process)

- **Seen:** for KI-01, tenant ordering (`tenants[0]`) was named as the cause and a ported fix changed nothing; then the cause was left open. Four CI cycles of about 15 minutes were spent.
- **Avoid:** state a root cause only after a run prints the evidence. Push a diagnostic first, then fix.

## Process and tooling

### KI-05 CI logs are hard to reach

- `gh run view --log-failed` returned 403 in the cloud session, and the failure artifact excludes `test-results/workspace-*`.
- Use the GitHub MCP `get_job_logs` with `tail_lines` near 130 so the failure message is included. The protected operator suite runs locally on a native PostgreSQL 16 (KI-15); CI stays the proof for the exact head.

### KI-06 Oversized tool output

- `list_workflow_jobs` returned tens of thousands of tokens for one run. Use `pull_request_read` with `get_check_runs` for status and `get_job_logs` for one job. Never list all jobs of a run. `actions_list list_workflow_runs` ignores `per_page` and the head_sha filter and returns about 25 full runs (tens of thousands of tokens): use `pull_request_read get_check_runs` instead. Never grep CSS or `apps/web` without excluding `.next`: the compiled stylesheet is one line of tens of thousands of tokens.

### KI-07 Two sessions on one area

- Two sessions fixed the same test and edited the same ledger and work-log lines at once, and the PR132 receipt branch cited only pre-merge CI.
- Fetch main and open PR metadata before editing and check other branches for the same file. Record main CI of the merge commit, not only the PR CI, before calling a change released.
- **Working beside another session (23 Oct, PR147 and PR148):** list the other PR's files before editing (`pull_request_read get_files`) and keep your set disjoint. The shared hot files are `docs/V3_LEDGER.md` (cap 12 KiB: change one line, never reflow), `docs/agents/work-log.md` (append-only, so two appenders always conflict at the end: whoever merges second merges main in and keeps both entries), `tests/ux/ux-baseline.json` and `docs/documentation-map.json` (add entries, never reorder). The session that merges first owns the main; the other merges main in, resolves, re-runs the checks and only then continues. Never push to or edit another session's branch. Disjoint files are not enough: two PRs can still collide on a shared page-length or height budget in a spec (KI-62), so a PR merges only when its exact head contains the current main and CI on that head is green.

### KI-08 Merge authority

- An agent merged its own PR without a human review and the auto-mode classifier then blocked the next command.
- **Owner decision, 22 Oct 2026 (chat):** agents commit, merge and deploy their own PRs without asking once required checks are green on the exact head. This never covers real operations, provider activation, or bypassing a check or gate.
- **Replaced, 25 Oct 2026 (chat, relayed):** no merge, Pulse opening, production setting or redeploy without his command. **Narrowed again, 29 Oct:** draft PRs only, and the owner gives a merge command for each PR. No agent acts on the 22 Oct decision. See the [ledger](../V3_LEDGER.md).
- **Narrow exception, 4 Dec 2026 (chat):** customer redesign only. Claude may push small documentation or customer-UI changes straight to `main` under the conditions in [operating-rules.md](../agents/operating-rules.md). Everything else in this entry is unchanged.
- **Narrow exception, 4 Dec 2026 (chat):** for the customer redesign only, Claude may push small documentation or customer-UI changes straight to `main` under the conditions written in `AGENTS.md` (no migrations, auth, RLS, money, providers, workflows, installers, settings, CI or dependencies; checks before the push; CI and deployment watched after it; revert at once if either fails). Everything else in this entry is unchanged.

### KI-09 Always-read cap

- CLAUDE.md, AGENTS.md, START_HERE and the ledger had 1.5 KB of headroom under a 32 KiB cap. The owner raised the cap to 36 KiB on 22 Oct 2026. Condense or archive before raising it again. The ledger keeps its own 12 KiB cap.

### KI-10 Connector disconnects

- MCP connectors disconnect and reconnect during a session and tool schemas must be loaded again. Reload with `ToolSearch select:` after a reconnect notice; do not search for tools while the server is disconnected.

### KI-11 Buttons and links badly spaced on phones (fixed for access pages)

- **Seen (owner screenshots, 22 Oct):** on `/contributor` and `/signin` at 390 px, stacked outlined links have different widths and almost no gap, and a wrapped row (`Team sign-in`, `Start page`, `Local helper tasks`, `Plan a mission`) is ragged.
- **Measured cause:** standalone actions were `inline-flex` with auto width. In a block parent they flow inline, so stacked ones sat 0 to 8 px apart at different widths, and the wrapped row mixed baselines (a 16 px stagger on `/signin`). The sign-in form also mixed a 310 px primary with 295 px links.
- **Fix (AC1-02, first slice):** one action-group block at the end of `globals.css`: forms and the "other ways in" grid use equal full-width cells, and page-level actions stack full width on phones with 12 px gaps and share a wrapping row from 640 px. After the fix every action in a group has one width and one edge.
- **Slice 2 (PR138, `7940135`):** the same rule for the gateway and state pages, with action-layout metrics added to the UX gate (stacked actions at least 8 px apart and equal width on phones, row members on one top edge). The gate reports 0 issues on all 42 static routes.
- **Slice 3 (in progress):** signed-in, private and staff pages. A generic rule for actions that share a parent (`main section/div/form/article/li > a|button` with `.text-link`, `.primary-link`, `.secondary-link`, `.button`, `.button-secondary`) makes them full width on phones and gives them a 12 px gap. Containers that already lay out their own row are excluded (`.guide-actions`, `.guide-actions-row`, `.ux-controls-section-heading`); without that exclusion the rule caused horizontal overflow at 390 px on `/plan` and in the controls panel, caught by the protected operator suite.
- **Lesson:** a presentation rule that touches a shared selector must run through the full operator suite before merge; the static UX gate cannot see signed-in layouts. The audit copy used for this (axe wrapper that also measures action geometry) is described in KI-16.

### KI-12 Browser gates fail in milliseconds in the cloud container

- **Seen:** `pnpm test:e2e` and `pnpm test:ux` reported 124 and 42 failures at 2 to 5 ms each. The pinned Playwright wants a Chromium build the container does not have (`chromium_headless_shell-1248`; the container has 1194).
- **Fix:** run with `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium-1194/chrome-linux/chrome`. Mass failures of a few milliseconds mean the browser did not launch, not that the product broke.
- **Path note (10 November 2026):** the paths above are dated history. On 10 November the container had `/opt/pw-browsers/chromium-1243/chrome-linux64/chrome` and no `chromium-1194`; `AGENTS.md` now names that path. Use whichever path exists.

### KI-13 Local tooling side effects

- `next dev` rewrites the tracked `apps/web/AGENTS.md`; restore it with `git checkout apps/web/AGENTS.md` before committing, or use `next start` for layout checks.
- `pkill -f "next dev"` matches the shell that runs it; write the pattern as `[n]ext dev`.
- To see the real sign-in form without a database, run `next dev` with `CORRIDRA_NEON_AUTH_ENABLED=true`, a dummy `NEON_AUTH_BASE_URL` of the form `https://ep-x.neonauth.eu-central-1.aws.neon.tech/x/auth`, a 32 character `NEON_AUTH_COOKIE_SECRET` and `APP_ORIGIN` set to the local origin. These are layout-check values only.

### KI-14 Subscription notices are large

- Each "subscription created" PR notice carries about 5,000 tokens of boilerplate. Subscribe once per PR and do not re-subscribe.

### KI-15 Running the protected operator suite locally (no Docker daemon)

- The cloud container has the Docker client but no daemon, and `pnpm db:local` needs one. PostgreSQL 16 server binaries are installed natively and give the same result, about 17 minutes for all 380 tests.
- **Start the database:** run `initdb` as the `postgres` user into an empty directory such as `/tmp/pg54329` (`-U postgres`, a password file, `-A scram-sha-256`), start it with `pg_ctl ... -o "-p 54329 -c listen_addresses=127.0.0.1 -c unix_socket_directories=/tmp"`, and `createdb corridra_test`. Write `.cache/part03-local.json` with four random 32 to 48 byte hex values (`ownerPassword`, `runtimePassword`, `authPassword`, `authSecret`); the owner password must match the one used for `initdb`. Then `pnpm db:prepare-local`.
- **Run:** `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium-1194/chrome-linux/chrome UX06_EVIDENCE_STAGE=after pnpm test:operator` (the stage must be `baseline` or `after`; any other value captures nothing).
- **Two specs read old commits** (`git show <sha>:path`), so run `git fetch --unshallow` first or they fail with "Command failed: git show".
- **The run rewrites tracked evidence images** under `docs/implementation/evidence`, `docs/v3/phase-4` and `docs/design-system/evidence/ux-repair-2026-10-29/after` (the last from `ux-first-question.spec.ts`, `specification-confirmation.spec.ts` and `v3-service-requests-ui.spec.ts`; seen during a local preflight on 31 October). Run `git checkout docs/implementation/evidence docs/v3/phase-4 docs/design-system/evidence/ux-repair-2026-10-29` before committing; never commit them.
- **Browser path:** on 31 October the container had no `chromium-1194`; the runs used `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium`. Use whichever path exists.
- **Path note (10 November 2026):** the paths above are dated history. On 10 November the container had `/opt/pw-browsers/chromium-1243/chrome-linux64/chrome` and no `chromium-1194`; `AGENTS.md` now names that path. Use whichever path exists.
- The ClamAV scanner tests are vitest integration tests, not part of this suite, and need the Docker scanner; they are not run locally.

### KI-16 Signed-in layouts are only visible through the operator suite

- **Seen (23 Oct):** the UX gate covers 42 static routes. Signed-in screens (customer, delegation, contributor, operator) are mounted as fixtures by `tests/operator/*.spec.ts`, so the static gate cannot measure them, and a real `/account` route cannot render without a session.
- **Method that worked:** a throwaway copy of the operator specs with the axe import swapped for a subclass that also measures action geometry (gap, width, stagger) and writes one line per page and width to `.cache/action-layout/report.jsonl`; run it on the local native PostgreSQL (KI-15). Optionally inject a draft stylesheet with `page.addStyleTag` to prove a rule before building. About 17 minutes for 380 tests.
- **Pitfalls found:** sorting controls by top before left made a row look like a negative gap (compare left edges within an 8 px band); running one test of the serial workspace file alone fails at MFA enrolment because it depends on the earlier test; fixture URLs are `/?mode=...`, not the real routes. `zz-operator-overview.spec.ts` (and others after `workspace.spec.ts`) also depend on state from earlier files, so a hand-picked subset fails at the MFA step with a 180 s timeout on "Six-digit code"; run the whole suite (CI does) before calling it a regression.
- **Real-frame view (found 23 Oct):** the fixtures mount a component inside `<main class="operator-page ux-workspace"><div id="fixture">`, but the real page renders it directly under `main.ux-customer`, and the customer kit styles `.ux-customer > section` as a card. For a faithful screenshot add `ux-customer` to `main`, drop its inline style and move the children of `#fixture` up one level for the screenshot only. Without that, rules written for the customer frame never apply and the view misleads (a first "no vertical rhythm" finding was partly this artefact). Running axe with the frame class also found a real bug: `.ux-customer button:not([class])` restyled the class-less tab buttons of the pricing and terms tabs, so hovering the selected tab gave white text on a pale surface (contrast 1.11).
- **Flags that are not defects (23 Oct):** the audit's width and stagger measures flag the operator home tool index (one navy featured tile beside four cards) and the phone area bar (the Overview link above two-column area links). Both are deliberate featured compositions. A uniform grid was built and compared (`docs/design-system/evidence/signal-tool-index/bento-vs-uniform-1440.png`): it orphaned the fifth tile on its own row at 1440 px and crowded the navy tile, so it was reverted. Do not flatten them to satisfy the measure.
- **Not committed:** the audit copy is a local tool. If it is wanted in CI, add it as an explicit work package with owner approval.

### KI-17 Reused branch after a squash merge hides CI

- **Seen (23 Oct):** after PR138 was squash-merged, new commits on the same branch had the old pre-squash commit in their history. The next PR conflicted with main in every file both touched, so GitHub created no `pull_request` CI run and `get_check_runs` showed only the Vercel comment check.
- **Avoid:** if a PR has no CI checks a minute after opening, check mergeability first (`git merge-tree --write-tree origin/main HEAD`). After any squash merge, restart the branch from main (`git checkout -B <branch> origin/main`) and cherry-pick only the new commit, then `git push --force-with-lease`.

### KI-18 Do not read the UX gate against `next dev`

- **Seen (23 Oct, PR153):** `PLAYWRIGHT_BASE_URL=<dev server> pnpm test:ux` failed 7 cases (`invisibleFocus` on `/client`, `/plan`, `/programme`, and the four specimen widths with `getComputedStyle ... not of type 'Element'`). The same cases passed on a production build. The dev server mounts a focusable dev indicator and re-renders the body, so the gate and the specimen fixture misread it.
- **Do:** build (`pnpm build`), run `next start --port 3100` and point the gate at it. Use the dev server only for screenshots.
- **Organiser views without a session (23 Oct):** the fixture dumps hold only the component, so a faithful render rebuilds the real frame around it: `div.site-shell > main.operator-page.ux-workspace.ux-customer` with `header.ux-page-heading`, `p.ux-testmode`, `nav.guide-tabs`, then the fixture children. Replace the dump's inlined CSS with the current `.next/static/chunks/*.css` (the dumps age as rules change) and add `<meta charset>` (file loads show mojibake otherwise). A small script that lists framed boxes inside framed boxes (border, radius, height over 40 px) finds nested frames across all views in seconds.
- **Fast iteration on signed-in views:** the audit copy (KI-16) can dump each view's DOM with all CSS inlined (`DOMS=<dir>`). Load a dump from disk with the fonts re-attached and add a draft stylesheet to test a rule in seconds instead of the 21 minute run. Dumps without the frame classes lack the customer shell; add `operator-page ux-workspace ux-customer` to `main` first for fixture pages.

### KI-19 Operator test 8 fails in the cloud container, also on clean main

- **Seen (23 Oct):** `tests/operator/workspace.spec.ts:2403` (governed SDK fixture review) fails here at the first of four large claims with `claim: The record or policy changed` (a 409 from a database limit error). It fails the same way on `origin/main` `7a4613a`, with and without the Phase 0 changes, while CI passes it. Cause not found; suspected difference in the local PostgreSQL. The other 13 cases in `workspace.spec.ts`, `zzz-owner-page.spec.ts` and `zzz-view-as.spec.ts` pass.
- **Do:** compare with a clean `origin/main` run before blaming a change. The `zzz-*` specs need the authenticator that `workspace.spec.ts` enrols in the same run (the database is rebuilt every run), so run them together with it. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium`.
- **Path note (10 November 2026):** the paths above are dated history. On 10 November the container had `/opt/pw-browsers/chromium-1243/chrome-linux64/chrome` and no `chromium-1194`; `AGENTS.md` now names that path. Use whichever path exists.

### KI-20 Two clean ledger edits can exceed the 12 KiB cap when both merge

- **Seen (23 Oct, PR160 after PR161):** each PR passed `verify` alone, git merged both ledger edits without a conflict, and `main` ended at 12,357 bytes, over the cap, so `node scripts/v3-context.mjs verify` failed on `main` and would have failed every later PR.
- **Do:** after merging main into a branch, and straight after your own merge, run `node scripts/v3-context.mjs verify` and `wc -c docs/V3_LEDGER.md`. Edit the ledger lines in place and condense old history instead of adding lines; keep the ledger under about 12,000 bytes: `status` prints it plus a 23 byte footer and `tests/context-tools.test.mjs` runs it, so the real cap is about 12,265 bytes, not 12,288 (PR164 failed `checks` at 12,279). Fixed by removing a repeated action-group sentence and the two CI failure details already kept in this file.

### KI-21 Red marks that are not code failures, and a stacked-PR routine (24 Oct 2026)

- **A pull request with no CI runs at all** is usually conflicted ("dirty") against `main`: GitHub does not start `pull_request` workflows on a conflicted PR. Merge `origin/main` into the branch, push, and the runs start. Do not push an empty commit.
- **Vercel preview "Resource is limited ... api-deployments-free-per-day"** is the owner's account limit, not a code failure and not a required check. It counts deployments created (more than 100 in a day on the free plan), so deleting old previews is not shown to clear it; on 25 Oct the API answered 402 with `retryAfter` 86400. In the PR it shows as a `Vercel` status that fails within about a second with `BUILD_FAILED: Resource provisioning failed` and an empty build log, while other previews and production may still be READY because they were created before the limit was reached. Wait for the window or have the owner change the plan; a redeploy attempt is refused the same way.
- **A main run shown "cancelled"** was superseded by a newer push to `main` (main CI cancels older in-flight runs). Look at the newest main run, not the cancelled one.
- **Local container only (CI passes):** `customer-mission-shares.test.ts` fails alone (database locale); `y-ux05-governance.spec.ts` alone fails at "Six-digit code"; `workspace.spec.ts:2403` is KI-19. Postgres stops when the container restarts: start it again with the command in KI-15 before any database test or `pnpm preflight`.
- **Stacked PRs:** after each squash merge, merge `origin/main` into each remaining branch. Expected conflicts: `docs/agents/work-log.md` and `docs/adr/README.md` (keep both sides), `docs/documentation-map.json` (keep both entries) and the audit table in `docs/product/real-use-audit-2026-10-24.md` (take main's version, then re-apply your row edits by line prefix, because prettier pads tables).
- **Preflight:** start it detached (`setsid nohup node scripts/preflight.mjs quick < /dev/null &`), do not switch branches or run database tests while it runs, stop it by process id, and once your own work is committed run `git status`; generated files under `docs/design-system/evidence` or `docs/v3` that you did not write can be dropped with `git checkout -- <path>`. Never run that command on paths you edited and have not committed.

### KI-22 Two local traps while building stacked lanes (25 Oct 2026)

- **Never `git add -A` in a tree where `node_modules` is a symlink** (for example a second worktree that links the first one's dependencies). `.gitignore` says `node_modules/`, which does not match a symlink, so it is committed, and checking that commit out in the real tree replaces the real `node_modules` directories with links to themselves. Recovery: `git rm --cached` the links, delete them, amend, then `CI=true pnpm install --frozen-lockfile --prefer-offline` (about 20 seconds from the store). Better: run tools in the one real tree and switch branches there.
- **Database tests share one database.** Two `vitest` runs at once (for example the full suite and one file) clobber each other and make dozens of tests fail at 7 ms. Run them one at a time, and do not switch branches while a background run is going.

### KI-23 The secret scan reads every commit of a pull request (25 Oct 2026)

- **CI's `checks` job runs gitleaks over the whole history of the pull request.** A line that looks like a key in any commit fails it, even if a later commit removes the line. The usual cause in tests is one line that holds a word such as `secret`, `token` or `key` and a quoted high-entropy value (a UUID, 43 characters of base64). Build the value in a variable on its own line instead (`const another = id.replace(...)`).
- **Preflight used to hide findings.** Its security step was `a && b || echo skipped`, so a finding (exit 1) printed the skip message and passed. It now fails on a finding. Before pushing a branch with many commits you can also run `node scripts/security-scan.mjs` (all local history, which can include old local-only branches) or `.cache/security/gitleaks git . --log-opts='origin/main..HEAD'` (this branch only).
- **If a commit already has a finding:** on your own pull request branch, rebuild the branch with the line fixed in the commit that introduced it (cherry-pick `-n`, edit, `commit -C`), and force-push with a lease on the old head. Adding the commit to `.gitleaksignore` only works for a commit that will keep its hash, which a squash merge does not.
- **Public JSON identifiers can trigger the generic rule.** The archived audit metadata produced two demonstrated false positives. Its scoped `.gitleaks.toml` exception retains default rules and matches only the two exact public values AND that exact path. [Seven boundary controls](../qa/current-plan-gaps/verification/2026-11-02-security-controls.json) prove representative same-path/same-line credentials, other paths, changed values and another default rule remain detected (scanner exit 1). Never ignore the whole file or globally disable a rule; preserve the raw evidence and require new controls for a different exception.
- **A shallow checkout reports a false gitleaks finding (26 Nov 2026).** In a `--depth` clone the oldest commit looks like it adds the whole tree, so a `.gitleaksignore` entry keyed to an older commit stops matching and the reviewed SHA-256 line in `docs/ux10x/evidence-sha256.json` (rule `generic-api-key`, line 3) shows up as 1 finding. It is a file checksum, not a credential, and CI (`fetch-depth: 0`) never saw it. `scripts/security-scan.mjs` now runs `scripts/ensure-full-history.mjs`, which unshallows first and fails with a clear message if it cannot; `tests/security-scan-history.test.mjs` covers it. Do not add the shallow boundary commit to `.gitleaksignore`.

### KI-24 Direct dependency pins do not cover vulnerable peer copies

- Seen on 28 Oct, PR210: the app used Better Auth 1.7.10, but Neon UI peers still resolved 1.6.23. CI correctly failed the dependency audit for GHSA-965c-763c-88jm, GHSA-q84f-53jg-9ppm and GHSA-r4xp-prcw-77qf. The bounded `better-auth@<1.7.7` override aligns those copies with the existing 1.7.10 dependency. Keep the audit gate; changing only the direct dependency does not establish that the lockfile is safe.
- Local release checks share a two-CPU quota. Running integration, compilation and multiple browser workers together produced SQL and browser timeouts. On disposable loopback PostgreSQL only, disabling optional JIT reduced the unchanged accounting suite from 453s/six failures to 215s/one timeout while browsers still overlapped. Its remaining private-opportunity closure case passed alone in 6.47s. This is diagnostic evidence, not a whole-suite pass. Keep accounting assertions, RLS, MFA and timeouts unchanged; run heavy local suites sequentially. CI uses separate jobs and serial integration/build/browser phases. Production configuration was not changed.
- Public country selectors must wait for hydration before accepting a choice. A fast native selection before React restored its state could reset Japan to the default country. PR210 disables those selectors until the existing hydration marker is ready; all four retained desktop/mobile corridor assertions passed after the fix.

### KI-25 Manual workflow input limit (29 October 2026)

- GitHub.com permits at most 25 top-level `workflow_dispatch` inputs ([GitHub documentation source](https://github.com/github/docs/blob/main/data/reusables/actions/inputs-vs-github-event-inputs.md), checked 29 October 2026). PR210 raised the installer from 24 to 26. Push run 40763273060 (39) failed at 20:26:17 UTC on 28 October, with zero jobs and matching start/end timestamps. The Actions API exposed no check runs or annotations, so the exact validator message could not be retrieved. The parsed count and GitHub's published limit independently identify the invalid workflow.
- Replace the two field-module inputs with `field_modules_action` (`unchanged`, `specification_confirmation`, `commercial_arrangements`, `both`). Each still maps to the existing installer value `install` or `unchanged`; the exact-head check includes the combined input. All 24 earlier inputs retain their definitions. No workflow was dispatched.
- `tests/workflow-inputs.test.mjs`, included in `test:docs`, parses every workflow and rejects more than 25 inputs, undeclared input references and duplicate YAML keys. The actual 26-input source failed before the repair. The repaired workflow has 25 inputs: zero headroom. The next optional module needs a restructure. OWNER decision proposed: replace the repeated `*_reason` inputs with one shared reason. Do not implement that proposal without the owner's decision. After merge, the owner checks that the next push has no workflow-validation failure.
- Superseded, replaced by 17 Nov 2026 (PR 532): the 25 inputs and zero headroom above. `real_invoicing_supplier_json` was removed (owner: "hide supplier input"; `set_supplier` reads the `REAL_INVOICING_SUPPLIER_JSON` environment secret, ADR-064 amendment), so the workflow has 24 inputs and one free slot. The guard still rejects more than 25.

### KI-26 Specimen replacement must wait for hydration

- Seen 29 October: the full UX suite lost both 1440px specimen nodes after its driver replaced the document while React was still hydrating `/how-it-works`. The same selectors passed at the narrower widths. Commit 8bb194f moved both specimen drivers (`tests/ux/specimen.spec.ts:89`, `tests/ux/mr-specimen.spec.ts:134`) from `/how-it-works` to `/plan` to get a hydration marker, and they now wait for its enabled Continue control before inserting their document. Widths, measurements and assertions are unchanged. Do not treat a pre-hydration document replacement as a product layout result. (Corrected 30 October: the first version of this entry said routes were unchanged and that the page was `/plan`.)

### KI-27 A mocked OTP response is not a server session

- Seen 29 October: `v3-code-signin` mocked a successful OTP response but then navigated to protected `/account`. The server correctly redirected the unauthenticated fixture. The test now uses `/plan` as its allowed return target and asserts that exact destination. It still checks unknown-account denial, rate limiting, keyboard and accessibility. Genuine managed-auth session acceptance remains a separate gate; never grant a fake server session to make this fixture pass.

### KI-28 Text that fits locally can be cut in CI's fonts (30 October 2026)

- **Seen (PR 215):** the closed job select test (`tests/operator/ux-plan-languages.spec.ts:915`, "at 390 every job fits the closed job select in every language") passed locally and failed in CI twice. CI run 41046574378 on `fe04dbb`: Spanish "Comprar productos o componentes" 3 px over, because the test measured the select's content box and ignored the room the native select keeps for its arrow (about 20 px). CI run 41051179440 on `7f124b1`, after that fix: Arabic "الاستفادة أكثر من المعارض التجارية" 21 px over and a second Arabic label 9 px over (both runs' annotations). As relayed, CI renders Arabic in a different system font, about 19 percent wider than the cloud container's, and its Chromium build is newer. The test stopped at the first language that failed, so each run named one language only.
- **Do:** measure each label with a hidden copy of the select that holds one option at its natural width, check every language before failing so one run lists every cut label and prints its width (`9c0eef2`), and leave headroom instead of fitting to the local pixel: after `9c45f04` every Arabic and Bangla label is at most 76.8 percent of the 254 px text box locally, and CI run 41058504369 on `cf6338e` passed. Shorten the words, and list them for the native review, rather than widening the control or weakening the check.
- **Do (PR224, 31 Oct):** before blaming fonts, compare the "Browser runtime fingerprint" notice (Playwright version, browsers, cache hit, font and font package hashes, image) across jobs; any difference between a cached and an uncached run blocks merge until explained.

### KI-29 Member roles test fails now and then in long local runs (31 October 2026)

- **Seen (PR 219 verifier, head `76df4b4`):** `tests/operator/v3-member-roles-ui.spec.ts:120` ("an owner changes a role only after confirming, with one exact request, and the list reflects the new role") failed once in `pnpm preflight` (1 of 740 affected operator tests; receipt `work/pf-operator-affected-2026-10-31T05-01-02-382Z.log.receipt.json`, so preflight exited 1). The panel showed "Team access could not be loaded. Try again." and the button "Make Synthetic Dhaka buyer lead an admin" was not found at spec line 151. The same test passed in the full `pnpm test:operator` run on the same head (825 passed, exit 0) and in 4 of 5 isolated repeats (`work/operator-member-roles-repeat-2026-10-31T05-52-05-579Z.log.receipt.json`). Its bundle imports none of PR 219's changed files.
- **Cause, inferred, not traced in a request log:** right after the helper clicks Manage team, the test removes and re-adds its mocked access route (lines 125 to 128). A request made in that gap can reach the fixture server, which answers 404, so the panel shows its load error.
- **Do:** rerun the test and compare with the full operator run before blaming a change. Do not edit the test without the owner. Print the access request's status before naming a cause (KI-04).

### KI-30 A soft return through operator sign-in doubles or keeps an old `#` (31 October 2026)

- **Seen (PR 220):** "Verify workspace access", when it was a Next `<Link>` with a return address, failed its own round trip. After sign-in and the authenticator code the page landed on `/operator?workspace=T#workspace-sources#workspace-sources`, which is not a listed section, so the person saw "This section is unavailable…" instead of Sources (`tests/operator/zz-workspace-access-return.spec.ts:195`, `work/operator-3-2026-10-31T08-34-45-664Z.log.receipt.json`; local repros `work/repro-hash-2026-10-31T08-46-04-799Z` and `work/repro-hash2-2026-10-31T08-49-08-844Z`). The same href opened with a full page load returned once. PR219's "Sign in again" link had the same fault after a fresh load of `#workspace-authenticator` (`#workspace-authenticator#workspace-authenticator`, `work/signin-again-link-2026-10-31T08-56-37-578Z`). Signing out with `router.replace` plus `router.refresh` brought back the old section: the next sign-in, with no return address, landed on `/operator#workspace-sources` instead of the overview (`work/signout-old-2026-10-31T09-15-16-419Z`). Receipts are local under `work/`, not committed.
- **Cause, traced in the installed code:** Next 16.4.3 `next/dist/client/components/app-router-state.js:204` builds `canonicalUrl = route.canonicalUrl + url.hash` from a cached route entry. If that entry was first loaded with a `#`, the sign-in form's unchanged `router.replace(next)` adds the `#` again, or a bare `/operator` return gets the old one back. `router.refresh()` clears the cache for the current route only, so the signed-in session's entries survive a soft sign-out. The old bare sign-in links never showed it because they returned to a different address.
- **Rule:** every link into operator sign-in, and signing out, is a full page load: a plain `<a>` (with `operatorSignInPage` or `operatorSignInPath(...)` from `apps/web/lib/workspace-navigation.ts`) or `window.location.replace`. Never a Next `<Link>` or `router.push`/`router.replace`. `tests/integration/ux-operator-urls.test.ts` pins each link and scans every `<Link>` in `apps/web`; a `target="_blank"` Link is exempt because a new tab is a fresh document. Since PR 221 the guard in `tests/integration/sign-in-navigation-guard.ts` reads the syntax tree: it sees a sign-in path held in a variable in the same file, `operatorSignIn*` helpers, spread props, an aliased `next/link` import and `push` or `replace` on a router from `useRouter()`. It does not follow a constant or helper imported or renamed from another file, a path built in pieces, a wrapper component that passes `href` on to `Link`, or a server `redirect()`, so read new sign-in links by eye too.
- **Root fix (PR 221, `855d350`, approved by the owner as "approve item 1"):** the sign-in form leaves with `window.location.replace(destination)` once the authenticator code is accepted, so the page after sign-in is always a fresh document, whichever way the person reached the form. Contributor sign-out is a full page load too (`0b0fb5d`). Some entries into sign-in can still be soft: the server `redirect()`s in `apps/web/app/operator/operator-entry.tsx`, `apps/web/app/operator/owner/page.tsx`, `apps/web/app/signin/page.tsx` (only where customer sign-in is not configured) and `apps/web/app/contributor/page.tsx`, and the `accountAccessPath('/signin', ...)` Links in `apps/web/app/plan/intake.tsx` (they reach operator sign-in only through that `/signin` redirect). They are safe because the form now always leaves with a full page load. The four redirects stayed byte-identical, as in the blast radius the owner approved.
- **Open gap:** if the person stops the navigation after a successful sign-in (the browser's Stop button), the form stays busy until the page is reloaded. The owner approved this behaviour with item 1.

### KI-31 A future-meeting fixture became past on 2 November

- **Observed:** main CI41416900700, job125182931636: meetings.test.ts ran at09:10:03 UTC on2 November2026; its rescheduling fixture hard-coded `2026-11-02T10:00:00+01:00` (09:00 UTC). The final HELD command correctly succeeded for that now-past meeting, so the unchanged `rejects.toThrow('future meeting')` assertion failed. The integration log reported1 failed/1865 passed/1 skipped. PR233's earlier pre-merge run passed before that instant.
- **Fix in PR234:** construct the rescheduled meeting one day ahead with matching Madrid wall times; preserve every assertion and the application's meeting guards. Do not rerun an expired immutable fixture expecting a different result. No application meeting code changed.

### KI-32 Fee rows accepted edits before their draft restored

- **Observed:** PR241 CI41516407408, operator job125522118971, lost the edited second fee label after row removal/reload. A paused-timer browser case reproduces enabled fields before the new editor storage key finishes restoring, even though title controls already waited.
- **Fix:** expose the fee form only when both its keyed draft and initial row restoration have settled. Track the restored editor in state so the readiness transition renders atomically with its restored rows. Preserve the original row-removal/version/money assertions and add the delayed-restoration regression; do not hide the race with test sleeps.

### KI-33 Shared field grid overflow needs the preceding workspace state

- **Observed:** PR242 CI41546518647/operator125623398842 failed UX-01 page width (139 other shard cases passed). Bootstrap plus the isolated mission case passed locally. Adding the existing preceding SDK scenario reproduced a320px viewport with330px document width: a shared field's label/row/input occupied a256px implicit grid column.
- **Fix:** constrain the existing field grid to `minmax(0, 1fr)`; keep the original viewport/axe/permission assertions and add bounded geometry to failure messages. The identical4-case sequence now passes all six widths after a fresh build. Do not hide overflow or substitute the isolated passing case for this reproduction. Evidence: [layout verification](../qa/current-plan-gaps/verification/2026-11-03-gap009-layout-local.json).

- KI-33 diagnostic follow-up: use `Array.from` for DOM node lists under the repository test TypeScript library. The app-only build does not typecheck operator test sources; full root `pnpm typecheck` verifies this path.

### KI-34 Startup-recovery operator test timed out once on a slow runner (4 November 2026)

- **Observed:** PR257 head 4309ec5, operator shard (6): `tests/operator/z-startup-recovery.spec.ts` (UX-01 startup outage) failed once with "Test timeout of 180000ms exceeded". In the same run operator (2) and browser took about 15 and 18 minutes against about 5 for the other jobs. One re-run of operator (6) passed with no code change.
- **Cause:** inferred (runner slowness), not proven. The test starts its own `next start` and normally needs about 120 s.
- **If it recurs:** on a normal-speed run, reproduce it locally before changing anything. Do not raise the timeout blindly.

### KI-35 Local database preparation lost its connection once on a fresh runner (4 November 2026)

- **Observed:** main push CI run 41775257221 (PR258 merge, 4f2870e), attempt 1: only job `ux (2)` failed. `pnpm db:prepare-local` ended with `Error: read ECONNRESET` (pg-pool, `packages/db/src/migrate.ts`) at 04:48:02Z, two seconds after the runner's Postgres container reported started and before any test ran. `validate` was red only as the roll-up. One re-run of the failed jobs passed (attempt 2 success).
- **Recurred (5 November 2026):** PR 295's browser job (run 41980734589) died at `pnpm db:prepare-local` with `ECONNRESET` about 1 s after the container started, and PR 294's `ux (3)` (run 41969707752) died at the same step with `error: the database system is starting up` (code 57P03). Both ended before any test ran, and both passed on one re-run of the failed job.
- **Cause (now understood):** `scripts/local-database.mjs` waited with `pg_isready` run inside the container. The Postgres image first starts a temporary server for its init scripts, and that one answers `pg_isready` inside the container before the real server listens on the published port. The first connections from the host then fail with a reset or "starting up".
- **Fix (5 November 2026):** `scripts/prepare-local.ts` waits until a query over the real connection (`SELECT 1` on port 54329) is answered, up to 30 tries one second apart, logs each try ("Waiting for local PostgreSQL, try N of 30: ...") and the try that succeeded, and then fails with a clear message. No workflow or test changed. Checked locally by stopping the database, starting the script, and starting the database a few seconds later: the script waited and then migrated; with the database down for the whole time it failed after 31 s.
- **If it recurs after this:** the job log will now say "Local PostgreSQL did not answer a query on port 54329 after 30 tries (...)" with the last error. That means the container did not come up at all, which is a runner problem; re-run the failed job once and report it.

### KI-36 Two parallel runs shared one local database and one lost its results (4 November 2026)

- **Observed:** on the decision card database work (E3b, 4 November) two builders ran in parallel and both used the KI-15 sandbox at `/tmp/pg54329` and port 54329. One changed the other's password, stopped its server and deleted its data directory, so that builder's first test results were lost and no result came from it.
- **Cause:** a fixed data directory and a fixed port shared by two processes; KI-15 describes one run, not two.
- **Fix used by the later runs:** give each run a private network namespace (`unshare -n`, loopback only; the container has no `ip` binary, so raise loopback with a small Python ioctl script), a data directory unique to that run, and port 54329 inside the namespace (the tests need that port). Run every database test through `nsenter -t <pid> -n`.
- **Rule:** when running database suites in parallel always isolate them this way, and never share `/tmp/pg54329`. A run whose database was touched by another run proves nothing; rerun it in its own namespace.

### KI-37 Local preflight e2e lost a trace file while the ux gate ran at the same time (4 November 2026)

- **Observed:** S3's local `node scripts/preflight.mjs` run on 4 November reported an ENOENT for a Playwright trace file in the e2e step while the ux-gate step ran alongside it. Run on its own, the same e2e step passed 198 of 198, and exact-head CI was green.
- **Likely cause, not proven:** two Playwright runs in one container wrote under the same output directory, and one cleaned files the other still needed.
- **Rule:** before treating a local trace ENOENT as a failure, rerun the e2e step alone. Do not change a test because of it. CI on the exact head is the verifier.

### KI-38 Preflight operator-affected selection ran a spec without its setup spec (5 November 2026)

- **Observed:** S3's local `node scripts/preflight.mjs` selected `y-ux05-governance.spec.ts` as affected, but not `workspace.spec.ts`, which creates the user it signs in as. The spec failed in the preflight, and passed when both ran in order (11 of 11) and in CI, which runs the whole operator suite in order.
- **Cause:** the affected-spec selection does not follow the order dependencies between operator specs.
- **Rule:** before treating a preflight-only operator failure as real, rerun the spec together with its setup spec in suite order. CI on the exact head is the verifier. Do not change a test because of it.

### KI-39 A CI job's PostgreSQL service container did not start (5 November 2026)

- **Observed:** on PR 310 one CI job failed before any test ran: "PostgreSQL container could not start". The other jobs on the same head passed. Re-running only the failed jobs on the same head turned them green, with no code change.
- **Cause:** a transient runner or service-container start failure, not the change under test.
- **Rule:** when a job fails at service start-up with no test output, re-run the failed jobs once on the exact head (`gh api -X POST repos/<owner>/<repo>/actions/runs/<run>/rerun-failed-jobs`) and say so in one PR comment. A second failure is treated as real. Never change a test because of it.

### KI-40 The team sidebar had an Account stopgap group, a known deviation from Navigation v1 (6 November 2026, resolved the same day)

- **What:** the Navigation v1 board gives the team sidebar five first-level items and an Admin group for owner and admin, and no door for the Authenticator; Health and Readiness (which an operator may open) sat only in Admin, which an operator is not shown. The first team PR (#341) therefore carried a small Account group in the sidebar (Authenticator for every role; Health and Readiness for a role that may open them and is not shown Admin), so an owner saw seven first-level entries.
- **Resolved:** the team header's avatar menu (Navigation v1 part 3, after S2's shared utility menus) now carries those places (`teamAccountPlaces` in `apps/web/lib/ux/team-map.ts`), and the Account group, its map entry and its tests are removed. The reachability walk (NAV-06) includes the avatar menu's links and proves each place is still reachable for every role.
- **Rule kept:** a place a role could reach before must stay reachable from the new navigation; when a menu is removed, the test that walks the navigation is what proves it.

### KI-41 G4/G5 enabled in production before its post-merge fixes and privacy review (9 November 2026, follow-up installed the same day)

- **What:** PR 355 (G4 workspace lifecycle, G5 account close and erasure request) merged on 7 Nov without a Guardian review, and install run 42364802587 the same day installed both modules and enabled both controls (the 7 Nov enable stands and was not changed since). The post-merge review (9 Nov, stamp auth-c8b26adfa5f2) was FIXES-NEEDED.
- **Fixed and installed 9 Nov:** the follow-up PR 362 (merged as cd341229) was installed by run 42654373889 (input `lifecycle_install` only). It holds B1 (Undo and the staff erasure steps for a person removed from their only workspace), B2 (a former owner demoted by transfer), B3 (the unreviewed privacy words), Codex 1 and 3 (the close dialog identity headers; close and provisioning serialized), `file_erasure` while the control is closed, the sample and real erasure queue split, the late re-run guard and the sign-in recency check.
- **B4, merged but not reachable:** the staff erasure queue is merged (PR 366), but real staff cannot reach the page, because every staff route in the web layer uses the purpose `synthetic_validation`. Real requests need another path before any real legal deadline (30 days from filing).
- **B4 correction (S15, 10 November 2026): inaccurate as written.** With `CORRIDRA_REAL_USE_ENABLED=true`, `withTenant` (`packages/db/src/index.ts:69-77`) maps `synthetic_validation` to the tenant's processing purpose, so a real owner or admin with fresh MFA reaches the erasure queue and can move a real request. Only with the switch not `'true'` is it refused. It also needs the lifecycle switch and `real_use_configuration.enabled`. The production switch values have NOT been observed. Proof: the new tests in `tests/integration/revamp-g5-staff-erasure-route-database.test.ts` (commit b3d00e4) passed 9/9, and two bite proofs failed when the mapping or the switch was broken.
- **Still open:**
  - The privacy wording review (drafts A and B in the PR 355 body). **Update, 10 November 2026:** the owner answered S15 directly, "Approve both as live (Recommended)", for wording A (close dialog) and B (erasure dialog), exactly as live (`closeBody` and `erasureBody` in `apps/web/app/account/account-lifecycle-words.ts`). Still pending the owner's named review: the two dialog titles ('Close Your Account?' and 'Ask Us to Erase Your Personal Data'), the typed phrase, the section heading and rows, and the privacy contact line.
  - A preview check that the live provider returns `session.createdAt` (the recency check fails closed without it). **Traced 10 November 2026 (S15):** `signedInAt` comes from `apps/web/lib/foundations.ts:233-241` (`new Date(data.session.createdAt)` from Neon Auth `getSession`). If it is missing, the date is invalid, the age is NaN and the action is refused (`packages/auth/src/customer-session.ts:166-170`), so it fails closed for everyone. Not seen on a preview. Owner step: try Close Account once in a private window after signing in.
  - A former owner stays admin until a step-down change (now refused honestly).
  - A sole owner may close while the workspace is archived, and after day 30 nobody can restore or transfer it.
- **Safe pause:** the install workflow input `lifecycle_pause`. A closed account stays closed while paused and Undo still works; turning the app flag off instead would give closed accounts full access again.
- **Removal trigger:** the wording review is recorded, the `createdAt` check is seen on a preview, and real staff have an erasure path.
- **Trigger status, 10 November 2026:** still holds. Wording A and B are approved, the rest is pending; the `createdAt` check is not seen on a preview; real staff now have a proven code path, but the production switch values are not observed. Both lifecycle controls stay open; `lifecycle_pause` was not run.

### KI-42 GitHub-hosted runners abandoned or never started CI shards (9 November 2026)

- **Observed:** on main cfa22c2a, attempt 1 had abandoned shards: the runners dropped operator 1, 2, 3 and 5, ux 1 and 2, and verification, and the `validate` aggregate said "abandoned". Attempt 2 of the failed jobs passed (run 42674117115). On ff51afb4, run 42673037794 ran only the `checks` job and failed with 0 test jobs; cfa22c2a superseded that head.
- **Cause:** a runner problem on the provider side, not the change under test. It differs from KI-39, where a job started and its service container did not.
- **Rule:** rerun the failed jobs once on the exact head, never push an empty commit, and record the run id. A second failure is treated as real.

### KI-43 The receipt-memory "older than thirty days" browser test can read storage before the page drops the value (9 November 2026)

- **Seen (S13, PR 374):** `tests/browser/receipt-memory.spec.ts:72` ("a request that is older than thirty days, or a bad value, is not shown") failed in 3 of 3 full `pnpm test:e2e` runs on the PR's branch after main was merged in (twice on mobile, once on desktop; 538 other tests passed each time), and in none of the two full runs before the merge. It failed 1 of 80 on clean main 15637875 under 8 workers, and 0 of 160 on the PR's build under 8 workers. Main's own single full run passed (529). The PR may make the race more likely in full runs; that is not settled.
- **Cause, inferred, not traced:** the test seeds an expired receipt in `localStorage`, waits for the Commercial job select, then reads storage once and expects it empty. The select is in the server-rendered HTML, so it is visible before the page's mount effect runs. That effect calls `readReceipt` (`apps/web/lib/receipt-memory.ts`, from `apps/web/app/plan/intake.tsx`), which drops an expired value. Under load the single read can come first.
- **Fix in PR 374:** the test polls the same assertion (storage is empty) instead of reading it once. It still fails if the value is never dropped.

### KI-44 The step bar on /plan overflows at 320 px with text at 200 percent (found 9 November 2026, resolved by PR 376 on 10 November 2026)

- **Seen (S13, PR 374):** adding `/plan` to the whole-page guard in `tests/browser/public-large-text.spec.ts` failed at 320 px: `Error: /plan at 320`, offender `li. 1Goal`. That guard measures the whole page, header and footer included, so it found something the form's own guard (`#main` only, English, German and Arabic) did not report.
- **Cause, inferred from the CSS, not traced:** the step bar (`apps/web/components/journey-bar.tsx`, `.guide-journey-bar` in `apps/web/app/globals.css`, around lines 4193 to 4260) is five columns of `minmax(0, 1fr)`; at 200 percent text on a 320 px phone a column is about 52 px, and the step label ("Goal") in `--text-sm` is wider. PR 374 does not change the journey bar or its CSS, so this is not new in that PR; it was not separately measured on main.
- **Why `/plan` is not in `public-large-text.spec.ts` yet:** adding it fails until this is fixed. The compact `/plan` footer has its own 320 px, 200 percent test in `tests/browser/layout-budget-plan.spec.ts`.
- **Repro:** open `/plan` at 320 x 800, add `html { font-size: 200% !important; }`, wait for fonts, and list boxes whose right edge is past the window (the guard's `problems` helper in `public-large-text.spec.ts`).
- **Do:** fix it in its own pull request (shorter labels under the dots, or let the step labels wrap or stack at that size), then add `/plan` to the guard's page list.
- **Resolved (10 November 2026):** PR 376, squash-merged as 2bc003b3 (Guardian PASS at bc69a201, stamp auth-e40f1504ea5f; CI 18 success and 1 neutral): the step bar and choice cards fit at 200 percent text, and `/plan` is in the `public-large-text.spec.ts` page list. Reviewer's follow-up notes: (1) `public-large-text.spec.ts:147` `toHaveText` reads `textContent`, not the accessibility tree (use `toHaveAccessibleName` or an aria snapshot); (2) `globals.css:4273` the bar is compact at 320 and 360 px at 100 percent text (agreed boundary, owner awareness); (3) `globals.css:4349` the cards are 190 px wide at 320 px and 200 percent and break every few characters because the form padding is 128 px; a follow-up could reduce the form padding on narrow screens. Not checked by the review: real translated pages (`CORRIDRA_LANGUAGES_FORM` unset), Safari and Firefox. A new failure in the same guard is KI-45.

### KI-45 The /plan receipt disclosure fails the whole-page 200 percent guard at 320 px, seen only on one local machine (10 November 2026, traced and resolved by PR 381 on 10 November 2026)

- **Seen (S16's local machine, native PostgreSQL, chromium-1243):** on clean main 2bc003b, `tests/browser/public-large-text.spec.ts:97` fails at "/plan where step at 320" with offender `details.receipt-disclosure Check a Mission Request.Receip`. It failed 1/1 there and 3/3 on S16's branch.
- **Seen only on S16's local machine:** it passes in CI on main 2bc003b3 (18 success, none failed, the e2e shards included) and in PR 376's CI on bc69a201.
- **Cause:** not traced; a font difference is suspected (compare KI-28).
- **Do:** the conductor owns a fix PR. Until then, a failure at this exact place on a local run is this issue, not the change under test; compare with clean main first.
- **Traced (S19, 10 November 2026):** reproduced 3/3 on clean main. The closed `<details class="receipt-disclosure">` (`apps/web/app/plan/intake.tsx:1634`) keeps a stale layout box for its hidden child `form.operator-form` (left 73, right 295, `checkVisibility()` false), laid out before the 200 percent text style; the details box is 73 to 247. The `problems` helper's `contentRight` in `tests/browser/public-large-text.spec.ts` counted that invisible child, so the guard reported `details.receipt-disclosure`. Opened, the form measures 73 to 247 and fits, so the page is not at fault. Suspected, not established: timing decides whether Chromium has refreshed the hidden box, which would explain why it fails on one machine and passes in CI, and a font difference is not the cause.
- **Fix (this PR, branch s19-ki45-guard):** the `problems` helper now skips content that is not rendered, which is the content of every closed disclosure (`<details>`) on the page: `contentRight` skips element children whose `checkVisibility()` is false, and an element that is not rendered is never an offender. To make up for this, a new helper `problemsWithFoldsOpen` opens every closed fold on the page, measures again and closes those folds again. It runs after each closed measurement: on every page and width of the page-list test, and on the `/plan` where and contact steps at every width. A temporary 2000 px width inside the `/how-it-works` Show More fold, or a 600 px width on the opened receipt form on the where step, makes the new check fail at 320 px.
- **Resolved (10 November 2026):** PR 381, squash-merged as 2e26d949 on head fa6668bc (Guardian FIXES-NEEDED on fcd0f074, PASS on fa6668bc; CI 18 success and 1 neutral; Production deployment 7674060424 success). Reviewer's follow-up note, not done: the "did not open" check reads the `open` attribute only. KI-44's note on the 190 px cards at 320 px and 200 percent (128 px form padding) is still open.

### KI-46 The W10 Team sidebar focus-ring test can count the sidebar before it is ready (11 November 2026, fixed in W6-A, PR 407)

- **Seen (main CI 42951732751 on 18e88ee2, the PR 402 merge, attempt 1):** the verification job failed at `tests/e2e/verification/revamp-s2/w10-stronger-colours.spec.ts:441` ("with the device setting the focus ring on the navy Team sidebar reaches 3 to 1 ..."), project w1280, with `Error: the sidebar has focusable items at 1440` from `expect(rings.length).toBeGreaterThan(5)` at line 456; validate failed as the rollup. The same spec passed on PR 402's head 02cb64cb (CI 42940329139) and on PR 404's head d17be663, which contains 18e88ee2. S40 re-ran the failed jobs once: attempt 2 success.
- **Cause, traced (W6-A):** the Team sidebar lists the places the person's role allows, and the role arrives with the workspace read (`publishTeamContext` in `apps/web/app/operator/workspace.tsx`), after the page has drawn. Until then it lists only what every member sees and has no Admin group, so a count taken when the heading showed was of a half-built sidebar. Reproduced by holding the workspace read back 5 s.
- **Fixed in W6-A (PR 407):** the test waits for the owner's Admin group (attached; at 800 px wide it is drawn hidden) before it counts; the bound of more than 5 items and every other assertion are unchanged. A new test holds the read back and shows the sidebar has 5 or fewer links first, then waits and counts more than 5. Nine runs (3 each of both cases and the slow case) passed while another suite ran. A failure at this place now is a different problem.

### KI-47 CI runs the operator suite with the team shell off, except one step (11 November 2026, open, by design for now)

- **Seen:** the CI operator job runs `pnpm test:operator` with the defaults, which leave the navigation and team shell switches off. Pages that only exist with a shell on (for example the left bar and the Team sidebar) are measured there only by the verification job and by the one extra step PR 409 added, which runs the operator workflow links check once with the team shell on.
- **Effect:** a layout or link regression that shows only with a shell switch on can pass the operator job. The verification job (which turns the program switches on) and local runs with the switch set (`CORRIDRA_UX_NAV=true`) catch more.
- **Do:** when a change touches a shell-only page, run the matching spec locally with the switch on and say so in the PR; do not treat a green operator job as proof of a shell-on page. A full shell-on operator pass is not scheduled.

### KI-48 The Settings tab is over the hard page-length limits (11 November 2026, open)

- **Seen (reported by the orchestrator, S28, on 11 November 2026; not re-measured in this docs change):** the Settings tab measures 4.2, 2.97 and 1.68 screens at the three widths the layout-budget guard reads. The hard limits are 2.0 screens at 390 by 844 and 1.0 at 1440 by 900 ([layout budget](../revamp/specs/layout-budget.md)).
- **Do:** restructure the tab so its overflow goes to in-page tabs (the standing rule), then measure with `tests/ux/page-length-lib.ts` and record the real figures. Until then the tab is a known breach, not a pass.

### KI-49 A word-removal retry that removes zero words (Report a Problem, PR1b, 11 November 2026, open, noted by the Guardian)

- **Seen (reported by the orchestrator, S28; the source is the PR 396 and PR 403 reviews; not re-traced in this docs change):** the bounded word removal added in PR 396 can be retried after a first call has already removed the words, and the retry then removes zero words.
- **Do:** decide whether a zero-removal retry should answer as a replay of the first result (the same exact answer, no second audit entry) or as "nothing left to remove", and pin it with a test in `tests/integration` before the screens rely on it. Until decided, treat the answer to a zero-removal retry as undefined and do not claim it.

### KI-50 `TeamControl.list()` casts every matching verification row to jsonb (11 November 2026, open)

- **Seen:** `packages/auth/src/team-control.ts` (`list`, around lines 132 to 150) joins `identity.verification` on `v.value::jsonb->>'userId'` and filters on `v.value::jsonb->>'tenantId'` and `'role'` for every row whose identifier starts with the invitation prefix, then `JSON.parse`s each value again. The cast is not guarded.
- **Effect:** one malformed `value` in a matching row makes the cast raise, and the whole list of pending and expired team invitations fails for that workspace instead of skipping the row.
- **Do:** guard the cast (select only rows whose value is valid JSON, or parse in application code and skip and log a row that does not parse), with a test that has one bad row next to good ones. Not fixed here; `Sensitive: yes` (auth package).

### KI-51 The install job used about 35 of its 45 minutes because every migrator re-checked all its prerequisites (11 November 2026, fix in the installer speed PR, not yet measured on a live run)

- **Seen (work log timings of install run 43003370618):** the base run took about 6 minutes (10:30:09 to 10:36:20), the real-use step and the first optional-module refresh were silent for about 16 minutes more, the second refresh before "Install complete" took about 12.5 minutes, and the run finished at 11:05:12 against a job limit of 45 minutes. Nothing was wrong with the database or the files: every step found everything current.
- **Cause (derived from the code, not profiled):** a migrator first calls every migrator it depends on, and each of those does the same. `migrateCustomerRealUse` alone makes about 95 migrator calls through its 22 direct prerequisites, and moves, mission mail, notifications and request withdrawal each go through real-use, so about 96 each. One refresh is about 385 calls. Each call opens a connection, begins a transaction, takes the migration lock, reads its registry, checks the hashes and commits, about 2 seconds against Neon from a runner. The second refresh repeated all of it with nothing to do.
- **Fix:** (1) `packages/db/src/migration-run.ts`: an opt-in per-run memory. Only `scripts/install-customer-modules.ts` starts a run (apply path) and ends it in its `finally`. While a run is started, each exported `migrate*` function in `packages/db/src/*-migrate.ts` executes its body at most once per pool and later calls share the first result; a failure is never kept, so a retry runs again. With no run started (the application, every test, any other script) the functions behave exactly as before. (2) `refreshInstalledOptionalModules` reads one registry per installed module and compares it with the module's files by name and sha256; if equal the module is current and its migrator is not called, and any difference calls the migrator as before. The migration lock, the hash checks and every refusal are unchanged, and no control or switch row is touched. No workflow input was added.
- **Deliberately not memoised:** `migrateCustomerWorkspaceLifecycle` (its `_late` files repeat on every call) and `refreshCustomerWorkspaceLifecycle` (the programme lifecycle install re-runs it so the programme guard gets its archive gate), and the core `migrate()`. A static test pins that list.
- **Do:** a new `migrate*` function in a `*-migrate.ts` file follows the wrapper pattern (a test fails if it does not); a function that must run again in the same installer run stays un-memoised and is added to that test's list with the reason. Do not start a run anywhere else. After the next install, record the real duration here.

### KI-41 Ubuntu mirrors did not resolve on the runner, so every browser job failed together (11 November 2026)

- **Seen:** PR 420 (runs 43028259244, 43032983768, 43038421496) and the removed-member PR (43030584381) failed `browser`, `verification`, `ux (1-3)` and `operator (1-6)` at `Browser runtime` and `Browser runtime (retry)`, about 15 minutes per job. The log shows `Temporary failure resolving 'azure.archive.ubuntu.com'`, `archive.ubuntu.com` and `security.ubuntu.com` for every fetch and `E: Unable to fetch some archives`, exit 100; `packages.microsoft.com` resolved in the same step. Earlier runs the same day on the same image (`ubuntu-26.04`, release 20261101.186) fetched at 5 to 30 MB/s. `validate` was red only as the roll-up. KI-02's mitigation covers a slow mirror, not one that cannot be resolved, so the retry failed the same way.
- **Cause:** not proven. The runner's resolver (or the mirror names upstream) was unreachable for about 15 minutes. Nothing in the repository touches that step's inputs.
- **Mitigation (`scripts/ci-apt-network.sh`, called by the `Resilient apt settings` step and again before the retry in all four jobs):** keeps the KI-02 apt timeouts, checks that the three mirror names resolve, prints the resolver state if not, tries public resolvers through `resolvectl` and then `resolv.conf`, and prints how many names resolve before and after. It never fails the step and emits a warning if the names still do not resolve. Whether the fallback helps is not yet shown: if the next outage prints "not resolving" after both fallbacks, the upstream names are down and one re-run of the failed jobs is the answer (KI-39). Do not change tests for it.

### KI-52 A native dialog closes on Escape before React's `onClose` runs, so a state-driven reopen can be swallowed (staff command palette, 12 November 2026, fixed in the palette Phase 1 PR)

- **Seen:** pressing Ctrl K straight after Escape sometimes did not reopen the palette. Reproduced by the verifier, the design audit and the refute reviewer. The browser closes the `<dialog>` itself on Escape; React's `onClose` (which resets the state) runs after that, so a Ctrl K that arrives in between sees stale state and the later reset closes the dialog it just opened.
- **Do:** open through one function that checks `element.open` (not React state) before calling `showModal()`, and guard `onClose` and the reset so they only act when the element is really closed. Any component that mixes a native `<dialog>` with state-driven open needs the same guard. The spec test is R3 in `docs/revamp/specs/navigation-v1/command-palette-search.md`.

### KI-53 The browser's `dialog:modal` max-width overrides a plain `width: calc(...)` (phone width of the palette, 12 November 2026, fixed in the palette Phase 1 PR)

- **Seen:** the phone panel was narrower than its `calc()` width and the footer role line was clipped, because the browser's default style for a modal dialog sets its own `max-width`, which wins over a `width` that is wider than it.
- **Do:** set `max-width: none` (or the width you want) on the dialog when you set its width. Check the measured box, not the CSS you wrote, at the narrowest phone widths.

### KI-54 An `em` media query reads the browser's default font size, so root-font-size emulation cannot test it (12 November 2026, handled in the palette Phase 1 tests)

- **Seen:** the wide Search field starts at `64em` so that a person with a large default font gets the old layout. Setting the root font size in the page does not move a media query in `em`, which reads the browser's own default font size, so such a test passes without testing anything.
- **Do:** test it in a Chromium profile whose preferences set `default_font_size` (the 200% check used 32; `team-palette-layout.spec.ts` writes that profile and also relaunches with scrollbars shown, since Playwright hides them by default; the profile preference is honoured only by the full Chromium build, `channel: 'chromium'`, and ignored by `chromium_headless_shell`, which the runner uses by default, so a 32 px test run there silently stays at 16 px), and assert `matchMedia('(min-width:64em)')` as well as the layout. The 200% overflow of the team header at 1024 and 1100 px with the rail expanded is a separate, pre-existing issue on main and is not covered by this entry.

### KI-55 A timing assertion on a pure function depends on the machine (12 November 2026, handled in the palette Phase 1 tests)

- **Seen:** a wall-clock limit on a pure ranking function passes on a fast machine and fails on a loaded runner, and says nothing about the code.
- **Do:** assert on a deterministic bound instead (for the palette rank module, the 256-character field cap, which `palette-rank.test.ts` pins), and measure real latency on a seeded database before any speed claim. No palette latency is claimed (M3 in the spec).

### KI-56 Stripping every `\p{M}` mark destroys Indic words (12 November 2026, fixed in the palette Phase 1 PR)

- **Seen:** the first ranking draft removed all combining marks to ignore accents. Bengali and Devanagari vowel signs are marks, so different words became the same string and ranked and highlighted as exact matches, and a highlight could split a consonant from its vowel sign.
- **Do:** strip only the Latin combining block (U+0300 to U+036F) and keep other marks in the tokeniser; when marking a span, move its end over the marks that follow, so a letter is never marked apart from its vowel sign. Arabic and Hebrew marks are now kept too, so variant spellings of those scripts match less often than before; that recall loss is recorded in the spec. Update (S67): the optional Arabic marks (U+064B to U+065F, U+0670, tatweel U+0640), the Hebrew points and cantillation, and a few one-letter spellings (alef forms, Persian yeh and kaf, Hebrew final letters) are now folded in `palette-rank.ts`, so those names match with or without them again; Indic marks are still kept. Tests: the S67 block in `palette-rank.test.ts`.

### KI-57 `programme-words-erasure` failed under a shuffled order (12 November 2026, fixed in the flaky-test PR)

- **Seen:** `vitest --sequence.shuffle` on main failed 3 or 4 of 11 tests in `tests/integration/programme-words-erasure.test.ts` (reproduced with seeds 1 to 3 before the fix). The tests in "words are removed under an erasure request" shared one `bobRequest`, expected bob's words to still be present, read the global record count as 0 and reused carol and erin that other tests had already erased. The guard test took `LIMIT 1` of any erasure request that an earlier test had filed.
- **Fix:** the shared setup now creates only the organiser, the programme and four bystanders that no test erases (carol wait-listed, dana joined, erin unanswered, zed joined by code). Each test that erases words admits, applies and files the request for its own person, and counts are scoped to its own request or invitation label. No assertion was removed or loosened.
- **Avoid:** a test that changes shared rows owns the people it changes. Assertions about "other people keep their words" use bystanders that nothing erases. Check a new integration file with `--sequence.shuffle` and two or three seeds.

### KI-58 `v3-payment-declaration-ui.spec.ts` read the page before the mocked API had answered (12 November 2026, fixed in the flaky-test PR)

- **Seen:** failed once in CI shard `operator (5)` and passed on re-run, twice on 12 November.
- **Cause, shown by a 150 ms delay on the mocked API (old spec: 2 of 12 failed, fixed spec: 12 of 12 passed; the CI failure itself was not traced to a test name):** (1) the partial acknowledgement test called `innerText()` on the fixture straight after `goto`, but the list is rendered after the GET answers, so the text could be empty; (2) the acknowledge test checked the `__decided` counter as soon as the notice showed, but the component sets the notice, then reloads the list, and only then calls `onDecided`. Two "shows nothing" tests asserted an empty fixture before the read had finished, so they could pass without testing the 503 or empty answer.
- **Fix:** wait for the text first; poll the counter with `expect.poll`; wait for the read response and check its status before asserting emptiness. No timeout was added or raised.
- **Avoid:** after `goto` on a fixture that loads data, wait for something the data renders before reading text. A state set before an awaited call and a callback after it are different moments: poll the callback. Assert emptiness only after the response that could have filled it.

### KI-59 `removed-member-performance` p95 of 296 ms against 250 ms (12 November 2026, measurement made robust, limits unchanged)

- **Seen:** `customer.private_requests` p95 296 ms at line 216 after a 24 minute CI suite. The test took 30 samples after one warm-up, so its p95 was the second slowest call.
- **Evidence it is noise, not a regression from real-use 0016 to 0018:** on the same database shape (4,000 listed and 2,000 hidden requests) 600 calls through the customer session gave p50 5 to 9 ms and p95 11 to 20 ms per round of 100; the function call alone gave p95 6 to 11 ms, worst 14 ms. That is 12 times or more under the limit, and the plan assertions in the same file (no sequential scan of membership tables, member set computed once) pass. A 296 ms p95 needs at least two calls near 300 ms, which matches a machine stall (checkpoint or autovacuum after the bulk load, a busy shared runner), not a change to the function. The stall itself was not observed; this is inferred.
- **Fix:** five warm-up calls and 100 samples (the p95 is then the sixth slowest, which a short stall cannot reach, while a function that is really slower stays slow on every call). The 250 ms and the ratio limits are unchanged and the call path is the same customer session as before.
- **Avoid:** a p95 over 30 samples is two samples. Do not raise a limit for one red run: measure the distribution first, and if the p50 has moved, treat it as a regression.

### KI-60 Two accepted limits of the staff sidebar fix: the collapsed Admin click closes an open group, and old WebKit gets a low-contrast scrollbar thumb under Stronger Colours (12 November 2026, open, accepted)

- **Seen:** (1) in the collapsed rail, clicking Admin while its group is already open widens the rail and closes the group. This is existing behaviour of `left-nav.tsx` (`onClickCapture`), left as it was by the sidebar fix PR. (2) Under Stronger Colours the nav scrollbar thumb uses a modern scrollbar colour property; engines without it (Safari older than 18.2) fall back to a lower-contrast thumb. The thumb is guarded by the `comfort.css` test, and the scrollbar only appears when Admin is open below about 713 px of viewport height.
- **Do:** neither blocks the sidebar. If either is raised again, change (1) in `left-nav.tsx` with a test that opens the group, collapses the rail and clicks Admin; for (2) check Safari 18.2 or newer before adding a WebKit-only fallback. The staff sidebar fit spec does not cover either.

### KI-61 `customer-programme-terms.test.ts:1885` can fail when a random id contains "999" (12 November 2026, fixed by PR 470, not caused by customer search)

- **Seen:** in `browser` of CI run 43211420239 (head ed4b77f, PR 451), "a participant sees only their own due, recorded and outstanding per currency, net of reversals" failed at line 1885: `expect(shown).not.toMatch(/999|margin|expense|obligation|corridra/i)`. The received JSON held `"programmeId":"18309995-5738-4779-aa29-047f7d647356"`, which contains `999`. The test serialises the whole status answer, so any random UUID or timestamp that holds three nines in a row fails it. The test file was last changed by PR 429; the same job passed on other heads, and main's CI was green on 363e6dcb, 4d8c915c and fdf6a954.
- **Likely cause (read from the log, not reproduced):** the `999` in the regex is the organiser expense amount the test files a few lines earlier, and it is meant to catch that amount; the generated ids and the timestamp in the same JSON are not excluded. By counting hex digits the chance per run is about 1 to 2 percent (two UUIDs of about 32 hex digits each), which fits a rare red.
- **Do:** a re-run passes. When the test is next touched, match the amount in a form ids cannot contain (the field value or `"999"` as a whole JSON number or string) or remove `programmeId`, `registrationId` and `expiresAt` before the scan. Do not widen the regex. The scribe may not edit tests, so this is recorded, not fixed.
- **Fixed by PR 470:** the test now removes `programmeId`, `registrationId` and `expiresAt` before the scan; the regex is unchanged, so the organiser amount and the words are still caught. Proven both ways: a forced id holding 999 failed the old line and passes the new one, and a leaked `999` value still fails the new one.

### KI-62 Two PRs with disjoint files turned main red on a shared page-length budget (12 November 2026, fixed by PR 467)

- **Seen:** main went red at 966d8af9 (the PR 463 merge, about 21:48Z 12 Nov): `home-concept-g.spec.ts:31`, phone, Selling 4.276 > 4.25 screens. Neither PR failed alone.
- **Cause:** a semantic collision. PR 459 (home) and PR 463 (footer Option B phone view) changed different files, but both add to the height of the same phone page, whose length the spec bounds. 463 was merged at head 0c27c63b, which did not contain the already-merged 459, so its green CI never ran the combined page. A gap in the merge process, not in either PR.
- **Fix:** PR 467 (Lane 10 hotfix) merged as 8c2665d4; merges were halted until it landed.
- **Avoid:** the merge rule adopted after this incident: a PR merges only if its exact head contains the current main and CI on that exact head is green. If main moves, merge main into the branch and wait for green again. Never loosen the budget to make the pair pass. This extends the "Working beside another session" lesson above: disjoint files do not mean independent pages.

### KI-42 The single `browser` job outgrew its 45-minute limit (17 November 2026)

- **Seen:** `browser` took 44m38s on PR 534 (run 44009256962) and was cancelled at 45 minutes on PR 537 (run 44011895652, job 133800846539), which failed `validate`. The job ran `pnpm test:integration`, the production build and every `tests/browser` spec one after another.
- **Cause:** serial work that had grown, not a hang. Raising the limit would only have postponed it.
- **Fixed:** `ci.yml` now has an `integration` job in three shards (database, scanner, `pnpm test:integration --shard=N/3`; no build or browser) and `browser` as three shards (`pnpm test:e2e --shard=N/3`, as `ux` does), each with its own build and browser runtime. Every test runs exactly once. `validate` requires `integration` and all `browser` shards to be `success` (`skipped` only when the change is documentation only). Failure evidence is uploaded per shard as `browser-failure-evidence-N`. The first run showed the integration suite alone exceeding 30 minutes (browser shards took 2.7 to 5.5), so `integration` is three shards too (`vitest run --shard=N/3`).
- **Also fixed:** `scripts/preflight.mjs` ignored changed-file names of four characters or fewer, so changing `road.tsx` never selected `tests/operator/ux-view-as-samples.spec.ts`. Short names now match as whole words (`tests/preflight-selector.test.mjs`).

### KI-63 `pnpm audit` fails on picomatch ReDoS GHSA-fc5q-39xc-vjpf and no fix is published (17 November 2026, narrow exception)

- **Seen:** the required `checks` job step `pnpm audit --prod --audit-level high` failed on main 2ae78afd. The advisory is high severity, affects picomatch <=4.0.7 and is patched in >=4.0.8. The registry latest is 4.0.7, so no upgrade or override can fix it yet. A moderate minimatch advisory (GHSA-g3hv-75wg-m249) is below the gate and untouched.
- **Decision:** owner, first hand, 17 November 2026: "Narrow exception (Recommended)". `pnpm-workspace.yaml` has `auditConfig.ignoreGhsas` with that one id. The audit level is unchanged.
- **Exposure:** no `apps/` or `packages/` source or manifest uses picomatch, micromatch or minimatch directly. picomatch 4.0.7 is a transitive dependency of build and test tooling (vite, tinyglobby, fdir, workflow builders), which matches file globs chosen by the repo, not user input. No untrusted input reaches it at runtime.
- **Removal:** when picomatch 4.0.8 or later is published, run `pnpm update picomatch --recursive` (or add an override), confirm the lockfile has no picomatch 4.x below 4.0.8, delete `auditConfig` from `pnpm-workspace.yaml`, delete this entry, and run `pnpm audit --prod --audit-level high`. `tests/audit-exception.test.mjs` fails once the lockfile is patched, and after 2026-12-31 regardless.

### KI-64 `integration (2)` checkout stalled until the 30-minute timeout (18 November 2026, runner, passed on rerun)

- **Seen:** main push CI run 44186733354 on 014b294, attempt 1: the `integration (2)` job stalled at checkout for 24 minutes and hit the 30-minute job timeout. No test ran in that shard.
- **Action taken:** one rerun of the failed jobs passed. Same class as KI-02 (hosted runner infrastructure, not the application or the tests). No workflow change was made.
- **Avoid:** rerun only the failed jobs once and read the log; if a stall repeats, record the run id here before changing a timeout.

### KI-65 A word on a fading control fails axe color-contrast, and two operator specs are order-flaky (18 November 2026)

- **Seen:** after PR 569 gave the floating Help its word (UI/UX.v4 principle 5), axe `color-contrast` failed on `<button class="dock-button dock-help">` whenever the scan ran while the dock was fading in or out after a scroll (foreground blended to #afb5be or #dfe2e7 over white, ratio 1.2 to 1.97). It failed in `layout-budget-pages.spec.ts` (/trade-missions, /enter-market, desktop), `layout-budget-public.spec.ts`, `ux06-presentation.spec.ts` and, in the operator suite, `workspace.spec.ts` "route-aware machinery requirements and evidence-aware supplier comparison", which then left state that made `y-ux05-governance.spec.ts` and `zzz-v3-founder.spec.ts` fail later in the same monolithic run. An icon alone never exposed it because axe has no text to measure.
- **Cause (proven):** the dock faded (`opacity` 160 ms) and axe read the word mid-fade. Making the hidden state `visibility: hidden` fixed only the fade-out; the fade-in was still caught (reproduced by W1-C on clean main 8a5f8a4).
- **Fix:** no fade at all. `.corner-dock` has no transition, so it appears and goes at once; hidden is `visibility: hidden` (it returns when scrolling stops, so Tab still finds it). Proof: full local operator run on a fresh database with the fix, exit 0, 2039 passed; the same run without it failed `workspace.spec.ts:1755`, `y-ux05-governance` and `zzz-v3-founder`.
- **Order-flaky record:** `y-ux05-governance.spec.ts` and `zzz-v3-founder.spec.ts` also depend on the operator and workspace state earlier specs leave (the workspace picker showed the viewer workspace first). Run results: W1-A local full run on the old dock, both failed (twice); W1-C's second full run, both passed; W1-A local full run with the fix, both passed. Treat a red pair as a signal to read the first failure earlier in the same run before touching them.
- **Order-flaky pair, cause and fix (24 November 2026, commit 272ef789, tests only, no assertion changed):** a full local operator run failed both with no earlier failure to inherit from: `y-ux05-governance.spec.ts` timed out on the "Global operations" link and `zzz-v3-founder.spec.ts` found no membership with the operator role. Cause, in two parts. (1) The workspace list (`app.my_tenants()` while real use is off) has no `ORDER BY`, so which workspace the page opens on varies from run to run. (2) The governance spec chose its workspace in the picker straight after sign-in, and a choice made before the page's script takes the picker over is lost: reproduced with slowed scripts, the picker showed the seeded workspace right after the choice and was back on the viewer workspace 12 seconds later. When the viewer workspace came first, the spec stayed on it. The founder spec failed only because it used the operator workspace the governance spec makes later in its body. Fix: the governance spec opens its two workspaces by address and then asserts the picker value; the founder spec calls `tests/operator/ordinary-operator-scope.ts`, which makes an operator workspace when none exists. Proof: `workspace.spec.ts`, the governance spec and the founder spec in order, 13 passed; `workspace.spec.ts` and the founder spec without the governance spec, 11 passed. Neither can run alone: both need the authenticator that `workspace.spec.ts` enrols in a database the suite recreates at every start. The full-order proof is CI. Open product follow-up: the unordered list and the lost early choice are real behaviour of the picker.
- **A tab that changes colour (24 November 2026, commit d23ad05b):** the same kind of failure without opacity. `.guide-tabs a` eased `background` and `color` for 160 ms on every state change, so the customer tab that became current showed white words on a half-faded fill, and axe read 4.13 to 1 (`ux-move.spec.ts`, 320 px). Only pointing at a tab eases its colours now; the current tab changes at once. `ux-move.spec.ts` holds it with a test that flips `aria-current` and counts running transitions.
- **Avoid:** any control that shows words must not fade or animate its opacity into view, and a control must not ease its text and fill colours into a selected state; give it no opacity transition, or hide it with `visibility` and show it at once. Run `--project=w390` or `w768` of the verification suite only together with `w1280` (the narrower projects rely on state `w1280` writes), as `pnpm test:verification` does.

### KI-66 The done tick assertion in `ux-room.spec.ts` could fail on timing (fixed 24 November 2026)

- **Seen:** CI run 45421173905, job `operator (4)`, `tests/operator/ux-room.spec.ts`, test "the done ticks are whole once the draw animation has finished, at 320, 768 and 1440": `expect(tick.offset).toBe(0)` received 14.9496. The width of that failure was not recorded. An earlier report on 24 November 2026 named `tests/ux-room.spec.ts:2643`, a path that does not exist; it is the same assertion.
- **Cause:** at each width the test resized the window and then waited until no animation from `document.getAnimations()` was `running`. That wait could pass before the resized layout had started the tick's CSS draw animation, so the read of `stroke-dashoffset` landed in the middle of the draw.
- **Fix (test only, assertion unchanged):** after the resize the test lets two animation frames pass, so the resized layout starts the animation, then waits for `finished` on every animation of the done tick paths only (`[data-shape="done"] .corridra-icon path`). No fixed sleep and no range; the offset is still expected to be exactly 0. The tick animation itself is unchanged.
- **Proof:** that one test with `--repeat-each 30` on the fixed spec: 30 of 30 passed (local container, 24 November 2026). No failing baseline was reproduced locally before the change, so this is the result after the fix, not a before and after rate.
- **If it recurs:** record the run id, the job, the width and the received offset here and reopen this entry before touching the test. Never loosen the assertion to a range or add a fixed sleep to make it pass.

### KI-67 A random id could fail the "no rate in the event" check in `customer-invoicing-real-issuer.test.ts` (fixed 24 November 2026)

- **Seen:** reported by the Guardian from PR 641, job `integration (1)`, on 24 November 2026; the run id was not recorded here. `tests/integration/customer-invoicing-real-issuer.test.ts`, test of the owner save that writes the tax rate: `expect(JSON.stringify(event)).not.toMatch(/900|700/)` failed.
- **Cause:** the event payload holds `initiator_id`, a random UUID. The check searched the whole serialised payload, so an id that happened to contain `900` or `700` failed it. The payload carries no rate; the product was right.
- **Fix (test only, intent unchanged):** `initiator_id` is taken out and asserted to be the owner's id, the remaining keys are asserted to be exactly `changedFields`, `initiator_kind`, `madeupFieldsLeft`, `synthetic` and `version`, and the search for `900` or `700` runs on those. `initiator_id` is the only id in the payload (`packages/db/customer-invoicing-real-migrations/0003_owner_issuer_details.sql` and `0004_issuer_tax_rate.sql`).
- **Proof:** the file passes 22 of 22 locally after the change. The failure depends on a random value and was not reproduced locally before the change.
- **If it recurs:** a new field with a random value was added to the payload; the exact key list fails first and names it.

### KI-68 `home-v43.spec.ts:734` saw one extra link after the dialog closed (26 November 2026, passed on rerun; resolved by PR 684 on 27 November 2026, test only)

- **Seen:** PR 665 head 7fb497c1, CI run 45807410068, job `ux (2)`, `tests/ux/home-v43.spec.ts:734`, test "Review Request opens the preview with the exact request link, Escape returns focus, closed it adds no link", failing at line 768: after the dialog closed, one extra `/plan?job=buyers&companyCountry=BD&marketCode=EU&note=...` link was in the recorded list.
- **Why a flake is suspected:** PR 665 touched no UI; main's `ux (2)` passed; one re-run of the failed job passed. The cause was not reproduced or confirmed. The likely reading, not proved, is that the test read the link list before the closed dialog had finished clearing.
- **If it recurs:** treat it as a real V43 defect, not a flake. Record the run id and job here, reopen this entry, and inspect the dialog close path before touching the test. Do not add a fixed sleep or loosen the assertion.
- **Resolved (27 November 2026):** PR 684, squash-merged as 205e1752 (head 23aca521); production deploy dpl_4VVadBXbVg7xBGnhZc4oJv68bF7B READY. Root cause: the platform `<dialog>` closes and returns focus at once, but the `close` event that unmounts the preview contents runs on a later task, so the test could read the link list while the preview link was still mounted. Fix (test only, intent unchanged): `tests/ux/home-v43.spec.ts` now waits with `toHaveCount(before.length)` on `main a[href^="/plan"]` before the exact compare. No fixed sleep; the exact compare stays.

### KI-69 Two flakes on PR 675, a rate window roll-over and an empty string in the home hash test (26 November 2026, both passed on one re-run; (b) resolved by PR 684 on 27 November 2026)

- **Seen:** PR 675, CI run 45862938526, attempt 1. Both passed on one re-run. Neither is KI-68 (`home-v43.spec.ts:734`).
  - (a) `tests/integration/customer-decision-card-route.test.ts`, the limiter test "sixty exact retries", counted 62. Reading: the rate window rolled over while the test was running, so the count was not the exact sixty.
  - (b) `tests/ux/home-v43-server.spec.ts:325`, "a link with a hash opens what hides it before it takes focus", received an empty string.
- **Why flakes are suspected:** PR 675 changed neither file nor the decision card route or the home page. The causes were not reproduced or confirmed. Reading (a) is likely, not proved; reading (b) is not known.
- **If it recurs:** for (a), record the run id and look at the limiter window start before touching the test; do not loosen the count. For (b), treat it as a real defect in the hash link path, not a flake, and do not add a fixed sleep.
- **(b) resolved (27 November 2026), a real defect:** PR 684, squash-merged as 205e1752 (head 23aca521); production deploy dpl_4VVadBXbVg7xBGnhZc4oJv68bF7B READY. Root cause: `apps/web/components/home-v43-anchors.ts` dispatched `openRoute` outside a React event, so React committed the route block on a later task and the hash target lookup found nothing. Fix: the dispatch is wrapped in `flushSync`. The builder measured 8 failures in 40 runs before and 100 passes in 100 runs after. (a) stays open as written above.

### KI-70 `del-s3-people-board.spec.ts:933` found the expired-view message twice (27 November 2026, passed on one re-run, cause not established)

- **Seen:** PR 677 CI run 45934273732, attempt 1, job `ux (2)`, `tests/ux/del-s3-people-board.spec.ts:933`, test "an application can still be answered once the private participant view has expired", at 1440 px. Strict mode violation: the text "This private view expired. Reload to check access again." resolved to 2 elements. It passed on one re-run.
- **Why it is not explained:** PR 677 changed no people-board, delegations or participant file. It is not KI-68 (`home-v43.spec.ts:734`) and not KI-69. The cause was not reproduced or confirmed.
- **If it recurs:** treat the duplicate message element as a real defect in the participant client. Record the run id and job here and reopen this entry. Do not add a fixed sleep or loosen the locator.

### KI-71 Width fixtures load every site stylesheet, so a stylesheet-dependency bug passes CI (8 December 2026, open, process blind spot)

- **Seen:** the six-segment stage line stacked in one column on the Organising list in production after PR 753. Its `display: grid` rule lived only in the request stage bar stylesheet, which the list page does not import. CI passed because the width fixtures load every site stylesheet.
- **Why it is not caught:** a rule that a route depends on but does not import is present in the fixture, so the fixture cannot show the gap.
- **If it recurs or when adding a shared visual part:** render the route with only the stylesheets it imports (an isolated stylesheet render) and check the layout there; do not rely on the all-stylesheets width fixtures. Fixed for the stage line in PR 754.

### KI-72 `ux-gate` axe target-size on `/access/link` (14 December 2026, open, fails on clean origin/main)

- **Seen:** the ux-gate axe check on `/access/link` received 2 target-size violations, expected 0. It also fails on clean origin/main 7a32afc4, so it is not caused by the operator account redesign branch.
- **If it recurs:** fix the two small targets on that page; do not loosen the axe rule.

### KI-73 `team-palette-layout.spec` line 178 finds a 32px root at 1280, 800 and 390 (14 December 2026, open, fails on clean origin/main)

- **Seen:** `team-palette-layout` line 178 failed three times, at widths 1280, 800 and 390, on a 32px root. Verified on clean origin/main 7a32afc4; it is the only operator-full failure on branch head 385696a1.
- **If it recurs:** inspect the root size the test reads before changing the assertion.
