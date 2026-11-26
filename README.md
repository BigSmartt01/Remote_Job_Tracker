# Remote Job Tracker Automation

An n8n workflow that collects remote-only job opportunities from JobsRegion (jobsregion.com), appends one structured row per open position to a Google Sheet, and (in later phases) drafts a CV and cover letter per application. Submission stays draft-and-approve by default for every ATS vendor until Ayodele explicitly graduates a vendor after a clean approval streak. Daily trigger: 06:00 WAT Africa/Lagos (`0 6 * * *`).

## What it does (Phase 1, specced)

1. `Daily 06:00` starts a run. Settings are read first; the first run (empty Processed Posts or `backlog_complete` not true) scans up to 10 listing pages, later runs scan 2 pages.
2. Discovery is plain HTTP GET over `/category/job/remote-job/page/N/` (tagDiv Newspaper 12.7.5). No AJAX or headless browser needed. Stop only on 404 or zero post links.
3. Post URLs are deduped against the `Processed Posts` tab before any detail fetch. Empty list is valid and still runs stats.
4. Each new post page is parsed per position (one post can list 10 positions). Apply links are matched to positions by normalized title text with a tenant/utm host check; low-confidence matches stay blank with `needs_review`, never guessed.
5. One row per position is appended to the `Positions` tab with a stable hash id, `status` `new`, and an `ats_vendor` derived from the apply-link host. The post URL is then recorded in `Processed Posts`, and run stats land in `Settings`.

## Requirements

- An n8n instance with the Cron, HTTP Request, HTML, Code, and Google Sheets nodes.
- A Google Sheets OAuth credential for the Positions / Processed Posts / Settings tabs.
- The "Remote Job Tracker" Google Sheet with the three tabs configured per the schema in `docs/phase1_scraper_spec.md` and `claude.md`.

Workflow exports contain credential references, not credential secrets. Re-select or map the credentials in your n8n instance after import.

## Project files

- `workflows/Remote Job Tracker.json` - workflow export. Do not re-import it over live until a spec says the export is the source of truth. Refresh it from live after any canvas edit.
- `scripts/` - shared parse/snapshot helper scripts (Phase 1 ships the first ones).
- `docs/phase1_scraper_spec.md` - the Phase 1 spec (durable record).
- `docs/changelog.md` - dated record of workflow and documentation changes.
- `docs/improvements.md` - backlog and deferred ideas.
- `docs/roadmap.md` - phases after Phase 1 (fit scoring, drafting, trust graduation, dashboard).
- `docs/node_groups.md` - node group membership (create once the first group exists).
- `AGENTS.md` - project conventions, hard constraints, and the Claude / CLI implementer role split.
- `claude.md` - architect mailbox. Claude writes decisions here.
- `grok.md` - implementer mailbox. Grok writes status here.
- `.claude/` - agent contracts and the `/ship` command.
- `.pipeline/` - working handoff for the current phase. Empty until a spec is accepted.
- `prompt.txt` - standing inbox for pasted node JSON and test notes.

## Troubleshooting

- **Discovery blocked:** Check that the n8n host can reach jobsregion.com and that `/page/N/` still returns distinct posts. A persistent 403 sets `last_run_status=failed` with note `blocked_discovery`.
- **No rows appear:** Check the execution view for the fetch/parse branches. A zero fetch list skips to stats with zeros by design.
- **Apply link blank:** That is the confidence gate working. Check `notes` for the reason (title mismatch, foreign utm, no button found).
- **Sheet rejects a row:** Check the Positions header row against the schema in the build plan and that `status` stays inside the dropdown.
