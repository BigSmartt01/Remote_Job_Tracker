# AGENTS.md — Remote Job Tracker

Canonical rules for this repo. Read this first, always, before anything else (including claude.md).

## What this project is

An n8n automation that scrapes remote-only job listings (never hybrid or physical), scores them against Ayodele's actual skill set, drafts a CV and cover letter per application, and submits per the trust model below. Part of the broader "opportunity intelligence ecosystem" alongside the Scholarship Tracker project.

## Infrastructure

Single self-hosted n8n instance on a Contabo VPS, reachable from any machine. **This git repo is the source of truth.** The workflow has one live ID on that instance; never hardcode it anywhere in this repo. Workflow name: "Remote Job Tracker".

This replaces the old two-instance (homePC/workPC) convention: there is no second instance to sync to, no cross-machine re-import dance, and no matching-credential-names requirement. The Scholarship Tracker's multi-machine rules do not carry over to this project.

### Accessing the workflow (single instance)

At the start of any session: resolve the workflow by name on the Contabo instance (try the n8n MCP tool named `n8n`, fall back to `n8n-contabo`; one or the other is present per machine), compare live against `workflows/Remote Job Tracker.json`, re-import if they differ, then re-apply any node groups documented in `docs/node_groups.md` (create that file once the first node groups exist; confirmed empirically on the Scholarship Tracker that node groups do not survive a re-import). At the end of a session, if anything changed on the live canvas directly rather than through a repo file edit, export it back into the repo file before ending. Do not re-import `workflows/Remote Job Tracker.json` over a live workflow the repo file does not match until the current phase spec says the export is the source of truth.

## CLI agents

Whichever CLI agent is in session, Grok CLI, Codex CLI, or Gemini CLI, reads this file as the canonical source. If you're Gemini CLI, your `GEMINI.md` should just point back here rather than duplicating anything, same idea for any other agent's own pointer file. Don't let instructions drift into three separate copies.

## Roles

**Claude**: architect only. Designs the workflow, writes specs under `docs/`, records decisions in `claude.md`. Never writes n8n workflow JSON or node code directly. Exception: Claude executes every Google Sheet/Drive write directly (Settings tab, columns, new tabs, template docs), since the CLI's Drive access is read-only link sharing, intentional, for cost and safety reasons. Claude does this immediately when something needs changing, doesn't ask first unless it's genuinely ambiguous or risky.

**CLI agent (implementer)**: builds exactly what the current spec scopes, executes every change live, waits for the run to finish before calling anything done, reports back in `claude.md`.

`claude.md` is append-only across the whole project history. Read the tail of it for the most recent state before assuming anything.

## The autonomy / trust model

Everything scrapes, scores, and drafts automatically. **Submission stays draft-and-approve by default for every application, for every ATS vendor, until Ayodele explicitly says otherwise.** This mirrors the trust-graduation design already agreed for the Scholarship Tracker's Phase 5: each action type (here, "submit via Ashby," "submit via Greenhouse," etc.) earns autonomy independently, only after a run of consecutive clean approvals, and a single edit or rejection drops it back to draft-and-approve. A periodic spot-check keeps surfacing even after graduation. Ayodele is the only one who moves that line.

## Fit filters (what to score toward, what to drop outright)

Pursue: AI data/model evaluation and RLHF-style gig work (Mindrift and similar), QA/test engineering (hardware or firmware), technical support for hardware/IoT/electronics products, technical documentation and writing, technical operations/coordination roles especially in energy or climate tech, bounded remote contract engineering work.

Drop outright: deep sales or business development, deep marketing/growth, deep specialist software engineering requiring a stack Ayodele doesn't already have (years of Go, deep K8s/cloud infra ownership, etc.).

Everything else gets judged per JD, not pre-filtered.

## Source quirks (jobsregion.com)

- Category page pagination is plain `/page/N/` HTTP (verified live 2026-11-21), not a JS "Load more". AJAX is fallback-only.
- One post can list many distinct positions (seen: up to 10 in a single post). Scrape per-position, not per-post.
- Apply links point to the actual employer's ATS (Ashby, Greenhouse, Oracle Cloud HCM, etc. seen so far), never to jobsregion.com itself.
- Apply-link-to-position pairing is not always trustworthy: a mismatched apply link (wrong company entirely) was found live on the site. Match by title text near the link; flag low-confidence matches for manual review rather than guessing.
- "Remote" doesn't always mean open to Nigeria: some roles carry real timezone/residency restrictions (e.g. "EMEA timezones required"). Record eligibility text, don't auto-exclude on it, a timezone restriction that includes Africa still qualifies.

## Storage

Google Sheet "Remote Job Tracker" (tabs: Positions, Processed Posts, Settings), Drive folder `Remote Job Tracker/` with `personalDetails/` (certifications, transcript, degree), `templates/` (master CV, resume, cover letter templates, and `pastFormats/` with prior drafts kept for reference).

## Standing preferences (carried over from account-level memory)

No long dashes or em dashes, no AI-obvious phrasing, anywhere, including in generated CVs and cover letters. snake_case for file/folder/variable names. CV stays comprehensive and multi-page; resume stays strictly one page. Reference "Espressif MCU" generally in bios/resumes rather than naming a specific chip. Make the best call on routine design and implementation decisions without stopping to ask; flag only genuine values tradeoffs (irreversible actions, privacy, cost vs completeness). Once a phase is confirmed working live, generate build-in-public content for Ayodele to post himself (TikTok/X), keeping anything Vectar/ecoWise-related generic with no naming.

## Files in this repo, rough order of relevance

- `AGENTS.md`: this file, read first, always
- `claude.md`: full session history and decision log, append-only, read the tail
- `docs/phase1_scraper_spec.md`: the current build
- `docs/node_groups.md`: create once node groups exist
- `docs/improvements.md`: running backlog, create when the first deferred item shows up
- `docs/changelog.md`: what actually changed and when
