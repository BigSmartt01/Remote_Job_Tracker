# Changelog

## 2026-11-25 - Repo structure mirrored from scholarship-tracker

- Created the missing folders and files to match `scholarship-tracker/`: `.claude/` (planner/coder/tester/reviewer agent contracts adapted to this project's constraints, the `/ship` command, `settings.json`), `.pipeline/` (spec, changes, test-results, review working files, all marked "no phase open"), `workflows/`, `scripts/`, `README.md`, `prompt.txt`, `grok.md`, `.gitignore`, and `docs/changelog.md`, `docs/improvements.md`, `docs/roadmap.md`, `docs/node_groups.md` (stub).
- Kept existing content: `AGENTS.md`, `claude.md`, `docs/phase1_scraper_spec.md`.
- No workflow, sheet, or spec changes in this pass. Phase 1 is still specced and unbuilt.

## 2026-11-26 - Phase 1 built and live, discovery blocked by origin CDN

- Built the Phase 1 workflow "Remote Job Tracker" from `docs/phase1_build_plan.md` and saved it to `workflows/remote_job_tracker.sdk.ts` (source) and `workflows/Remote Job Tracker.json` (export of the live graph, 19 nodes). No workflow ID is stored in any repo file.
- Added two pacing Wait nodes (`Pace Listing`, `Pace Posts`, 3s each) and a `Position Rows Only` filter between `Parse Positions` and `Append Positions`, which is why the graph is 19 nodes and not the plan's 16.
- Confirmed the read side works live: Settings and Processed Posts read, discovery loop with `/page/N/` pagination, exact-host link filters, stop conditions, Settings writeback, and an honest `last_run_status=failed` when discovery fails.
- Blocked on discovery. Every listing GET from the Contabo host returns 502 from the site CDN (`x-sg-cdn: 1`, `x-proxy-cache: MISS`), including a cache-busted homepage in a diagnostic run. Seven live runs, zero posts fetched, zero Positions rows, zero Processed Posts rows. Workflow changes cannot fix this.
- Verified the parse code offline against a saved RevenueCat post and found two defects, logged in `claude.md` with proposed fixes and left unfixed pending architect sign-off: ATS tenant extraction assumes the tenant is the hostname first label so path-based vendors like Ashby always mismatch, and the position-heading test is too loose so body subheads become bogus rows.
- Changed the User-Agent literal to `Chrome/131.0.0.0 Safari/537.36` and added an explicit `Accept` header on both HTTP nodes. Neither was the cause of the 502s.
- Fixed a `Log Complete` date formatting bug where a Luxon format string swallowed the zone name and produced garbled timestamps.
- Sheet untouched: headers and columns unchanged, no schema edits. One stray row in Processed Posts has `post_url` as its literal value and should be cleaned by the architect.
- The project folder is not a git repository, so nothing was committed or pushed.
