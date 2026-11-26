# Pipeline changes

## Phase 1 - Remote Job Tracker scraper (2026-11-26)

Result: built and deployed live, discovery blocked at the source. Not signed off.

### What changed

- Created the live n8n workflow "Remote Job Tracker" (19 nodes) in the personal project, built from `docs/phase1_build_plan.md` section 7 and `docs/phase1_scraper_spec.md`.
- Pipeline: `Daily 06:00` (Schedule Trigger) -> `Read Settings` -> `Read Processed Posts` -> `Read Config` -> `Discovery Loop` -> `Fetch Listing Page N` (HTTP, `/category/job/remote-job/page/{N}/`) -> `Extract Post Links` -> `Pace Listing` (Wait 3s) -> back to loop while new links exist and page <= max_pages -> `Filter New Posts` -> `Fetch Loop` -> `Fetch Post Detail` (HTTP, retry 5 x 5000ms) -> `Parse Positions` -> `Position Rows Only` (filter) -> `Append Positions` -> `Pace Posts` (Wait 3s) -> back to loop -> `Append Processed Post` -> `Aggregate Stats` -> `Update Settings` -> `Log Complete`.
- Deviations from the 16-node plan: added `Pace Listing` and `Pace Posts` (politeness pacing, 3s) and `Position Rows Only` (drops needs_review/blank-link rows before append). Graph is 19 nodes because of these three.
- No submission node, no fit scoring, no sub-header rows, no Telegram or mail nodes. Phase 1 constraints hold.

### Files touched

- `workflows/remote_job_tracker.sdk.ts` - n8n SDK source of truth, validates clean via `validate_workflow`.
- `workflows/Remote Job Tracker.json` - export of the live graph, importable shape (no workflow ID, no instance URLs).
- `docs/changelog.md` - one new dated entry.
- `grok.md` - status block.
- `claude.md` - full evidence and handoff entry.

No workflow ID, sheet credentials, or account email is written to any repo file.

### Config values and where they live

- Sheet id `15bmYotUfHP8L6trzJA_l3k8C4EJuQL_zCcMfWkpih6U`, tabs `Positions` (gid 0), `Processed Posts` (gid 550882526), `Settings` (gid 1007895706). Hardcoded in the Google Sheets nodes and the Sheets reads inside `Parse Positions`/`Aggregate Stats` code.
- `settings` values are read from the sheet, not hardcoded: `max_pages`, `request_delay_ms`, `discovery_stop_reason`, `backlog_complete`, `last_run_status`, `last_run`.
- Google Sheets credential: instance credential named "Google Sheets account", pre-existing, assigned to all 5 sheets nodes.
- HTTP User-Agent `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36` plus `Accept: text/html,application/xhtml+xml`. Lives in both HTTP nodes.

### Live verification

- Executions 8 and 15 both reached the end of the graph. Execution 15 data shows `last_run_status=failed`, `discovery_stop_reason="listing_error page 1 status 502"`, `new_positions_last_run=0`, and `total_positions_all_time=0`. Settings writeback is proven, the scraping is not.

### Failures reversed

- A `Log Complete` timestamp came out garbled because the Luxon format string swallowed the zone; reverted to ISO with an explicit `Africa/Lagos` zone.

### Assumptions

- 502 from the CDN is an environment/egress problem, not a UA or header problem. Evidence: cache-busted homepage in a throwaway diagnostic workflow returned 502 while the same requests return 200 intermittently from the local machine.
- `settings` tab row order is stable enough that a key/value read works; it did in both live runs.

### Open items for the architect

1. Parse fix A: ATS tenant should come from the path segment after the host for path-based vendors (Ashby, Lever, Greenhouse hosted). Current code uses the hostname first label, which blanks every Ashby row as `tenant_mismatch`.
2. Parse fix B: the position-heading test accepts body subheads, producing bogus rows. The plan names an `specs-ul` discriminator that is not implemented.
3. One stray `Processed Posts` row with the literal value `post_url` in column A should be deleted.

### What Ayodele must do next

1. Confirm the Settings tab write landed from execution 15.
2. Unblock source access: wait out the CDN block, ask the host, or supply a proxy or egress the site accepts. The workflow needs no code change to fetch once it answers 200.
3. Rule on the two parse fixes, or say go ahead and I apply both and rerun.
4. Nothing to re-import yet: the live graph and the JSON export are identical. After any fix, re-import from `workflows/Remote Job Tracker.json`.
