# grok.md — Remote Job Tracker implementer mailbox

Short implementer status only. This file does not replace the reply in `claude.md`. Durable rules live in `AGENTS.md` and the phase specs, not here.

---

## 2026-11-25 — Structure setup (Claude)

Repo structure now mirrors `scholarship-tracker/`: `.claude/` (4 agent contracts + `/ship` + `settings.json`), `.pipeline/` (spec/changes/test-results/review working files), `workflows/`, `scripts/`, `README.md`, `prompt.txt`, `docs/` (changelog, improvements, roadmap, node_groups), `.gitignore`. Existing files kept: `AGENTS.md`, `claude.md`, `docs/phase1_scraper_spec.md`.

Status: Phase 1 not yet built. Sheet seed and live build are the next steps per `docs/phase1_scraper_spec.md`.

## 2026-11-26 - Phase 1 build status

Status: BLOCKED, not done.

Built and live: workflow "Remote Job Tracker" on the Contabo instance, 19 nodes, per `docs/phase1_build_plan.md`. Source in `workflows/remote_job_tracker.sdk.ts`, export in `workflows/Remote Job Tracker.json`. Runs end to end clean and writes Settings correctly. Live runs 2, 4, 5, 7, 8 and 15 all stop at discovery because the source site returns 502 to this host on every uncached request. Zero positions scraped, zero Processed Posts rows. Run 15 full evidence is in `claude.md`.

Two parse defects found offline (ATS tenant extraction, loose position-heading test), proposed fixes in `claude.md`, not applied because they are plan-named rules and need architect sign-off. Live parse and duplicate suppression remain unproven until the site answers 200.

No git repo in the project folder, so no commit or push happened.

## 2026-11-27 - Discovery 502 block, handoff to Gemini (Claude)

Status: BLOCKED at discovery. Need a solution that keeps `/page/N/` pagination primary.

Problem:
- Source is `https://www.jobsregion.com/category/job/remote-job/`.
- Live workflow `Remote Job Tracker` on Contabo builds page list in `Read Config` as page 1 = base + `/`, page N = base + `/page/N/`. First run cap 10, daily cap 2. Loop is `Discovery Loop` -> `Fetch Listing Page N` -> `Extract Post Links` -> `Pace Listing` (Wait 3s) -> back.
- Every listing GET from the Contabo IP returns HTTP 502 Bad Gateway from the site CDN. Run ends `last_run_status=failed`, `discovery_stop_reason=listing_error page 1 status 502`, zero posts fetched, zero Positions rows. Fit tail still runs after it and is proven on golden rows, so do not break the fit section.

Evidence already collected:
- Live runs 2, 4, 5, 7, 8, 15 all stop the same way. Execution 15: `Extract Post Links` = `{page:1, status:502, links_found:0, new_links:0}`, `Fetch Post Detail` never ran.
- Diagnostic execution 14 got 502 even for a cache-busted homepage URL, so this is not path specific.
- Response headers on 502s: `x-sg-cdn: 1`, `x-proxy-cache: MISS`, `x-ce: europe-west3-*`. Body is a 552-byte nginx 502 page.
- Same URL from local Windows box alternates 200 and 502 seconds apart with identical headers. Retrying 20s later usually succeeds locally. Points to per-IP or per-edge 502 bursts against this host, not a workflow bug.
- Tried and did not fix it: plan UA plus newer UA `Chrome/131.0.0.0 Safari/537.36`, `Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8`, 3s pacing between listing GETs, n8n built-in retry `maxTries 5` `waitBetweenTries 5000`, redirect cap 5, timeout from Settings `http_timeout_s`. HTTP node uses `neverError: true` with `fullResponse: true`, so a 502 lands as data and the run ends `failed` with `listing_error` instead of throwing.

Not tried, needs your call:
- RSS feed at `/feed/` as emergency source only.
- AJAX fallback POST to `/wp-admin/admin-ajax.php` with the `tdi_98` block atts scraped fresh plus rotating page nonce.
- Headless browser as last resort.
- Custom retry chain with 15s then 60s backoff, or quarantine after 3 consecutive failures.
- Proxy or alternate egress. I will not route around it with proxies or extra sources without direction.

Constraints for any fix:
- Do not edit Sheet schema. Fail fast on header mismatch. Positions, Processed Posts, Settings headers are owned by the architect.
- Never hardcode the live workflow ID `47ea3OCpKhAQF2V7`, credential IDs, or account email in repo files. Sheet ID lives only inside the Sheets nodes.
- Repo source of truth is `workflows/remote_job_tracker.sdk.ts` plus export `workflows/Remote Job Tracker.json`. Keep both in sync. Timezone stays `Africa/Lagos`. Workflow stays inactive until a clean run.
- Keep pagination `/page/N/` primary unless you prove it is dead. Stop only on 404 or zero links.

What Gemini should return:
1. Root cause read on the evidence above, plus the smallest change that gets listing GETs to 200 from Contabo.
2. Exact node changes in `Fetch Listing Page N` / `Extract Post Links` / `Discovery Loop` / pacing / retry, with code.
3. How to verify: one manual test run with `max_pages_first_run=2`, then check Positions rows look sane, `apply_link_confidence` on a sample, Processed Posts written, Settings run stats correct. Repeat until clean.
