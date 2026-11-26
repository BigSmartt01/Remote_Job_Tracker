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
