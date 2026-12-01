# AGENTS.md: Remote Job Tracker

Canonical rules for this repo. Read this first, always, before anything else (including claude.md).

## What this project is

An n8n automation that scrapes remote-only job listings (never hybrid or physical), scores them against Ayodele's actual skill set, drafts a CV and cover letter per application, and submits per the trust model below. Part of the broader "opportunity intelligence ecosystem" alongside the Scholarship Tracker project.

## Infrastructure

Single self-hosted n8n instance on a Contabo VPS, reachable from any machine, plus a self-hosted Crawl4AI service on the same host (`http://crawl4ai:11235/crawl`, credential name `Crawl4AI Local`). **This git repo is the source of truth.** The workflow has one live ID on that instance; never hardcode it anywhere in this repo. Workflow name: "Remote Job Tracker".

This replaces the old two-instance (homePC/workPC) convention: there is no second instance to sync to, no cross-machine re-import dance, and no matching-credential-names requirement. The Scholarship Tracker's multi-machine rules do not carry over to this project.

### Accessing the workflow (single instance)

At the start of any session: resolve the workflow by name on the Contabo instance (try the n8n MCP tool named `n8n`, fall back to `n8n-contabo`; one or the other is present per machine), compare live against `workflows/Remote Job Tracker.json`, re-import if they differ, then re-apply any node groups documented in `docs/node_groups.md` (confirmed empirically on the Scholarship Tracker that node groups do not survive a re-import). At the end of a session, if anything changed on the live canvas directly rather than through a repo file edit, export it back into the repo file before ending. Do not re-import `workflows/Remote Job Tracker.json` over a live workflow the repo file does not match until the current phase spec says the export is the source of truth.

Current node groups on the live workflow (re-apply after any re-import):

- **Config read**: Read Settings, Read Processed Posts, Read Config
- **Positions write**: Position Rows Only, Append Positions
- **Run stats**: Aggregate Stats, Update Settings, Log Complete
- **Fit scoring**: Fit Gate, Fit Enabled?, Read Unscored, Fit Batch, Has Batch?, Score Loop, Score Position, Validate Fit, Pace Fit, Fit Rows, Write Fit Back, Fit Stats, Update Fit Stats, Log Fit
- **Drafting**: Read Pursue Positions, Draft Queue, Draft Loop, Draft Prompt, Draft Documents, Parse Draft, Create App Folder, Create CV Doc, Write CV Text, Create Cover Letter Doc, Write Cover Letter Text, Record Application, Mark Position Drafted, Draft Stats, Update Draft Settings, Notify Gate, Notify Draft Ready
- **Approval and expiry**: Read Approved, Approval Gate, Approval Loop, Move App Folder, Rename CV, Rename Cover Letter, Mark Approved Row, Read Expiring, Expiry Gate, Mark Expired
- **Reminders and replies**: Read Reminder Candidates, Reminder Gate, Reminder Loop, Build Reminder, Send Gmail Reminder, Mark Reminded, Check Inbox Replies, Match Replies, Record Reply Full, Mark Replied, Reply CRM Handoff, Reply WhatsApp Alert
- **Outreach**: Read Outreach Candidates, Read Outreach Positions, Outreach Gate, Outreach Loop, Build Outreach Prompt, Draft Outreach Email, Parse Outreach Email, Record Outreach, Mark Outreach Drafted, Read Outreach Approved, Send Gate, Send Loop, Send First Touch, Mark Outreach Sent, Read Due Followups, Followup Gate, Followup Loop, Send Followup, Mark Followup

## CLI agents

Whichever CLI agent is in session, Grok CLI, Codex CLI, or Gemini CLI, reads this file as the canonical source. If you're Gemini CLI, your `GEMINI.md` should just point back here rather than duplicating anything, same idea for any other agent's own pointer file. Don't let instructions drift into three separate copies.

## Roles

**Claude**: architect only. Designs the workflow, writes specs under `docs/`, records decisions in `claude.md`. Never writes n8n workflow JSON or node code directly. Exception: Claude executes every Google Sheet/Drive write directly (Settings tab, columns, new tabs, template docs), since the CLI's Drive access is read-only link sharing, intentional, for cost and safety reasons. Claude does this immediately when something needs changing, doesn't ask first unless it's genuinely ambiguous or risky.

**CLI agent (implementer)**: builds exactly what the current spec scopes, executes every change live, waits for the run to finish before calling anything done, reports back in `claude.md`.

`claude.md` is append-only across the whole project history. Read the tail of it for the most recent state before assuming anything.

## Feature tagging (new standing practice, applies to every project going forward, not just this one)

Once a feature is implemented **and confirmed working against a live test run**, not just built:

1. Commit the exported workflow JSON and any changed spec/doc files with a message in the form `feat(remote-job-tracker): <short feature name>`.
2. Create an annotated git tag on that commit: `remote-job-tracker-phase<N>-<slug>` (e.g. `remote-job-tracker-phase1-scraper`).
3. Push the commit and the tag.
4. Add a matching tag to the live n8n workflow itself (the workflow's own `tags` field) using the same slug, so the git history and the live workflow can be cross-referenced without opening either one first.
5. Note the tag name in the `claude.md` entry for that session.

Don't tag a feature that's built but untested, tag it once a real run against live data has gone cleanly. If a tagged feature is later found broken, fix it and tag the fix separately rather than moving the old tag.

## The autonomy / trust model

Everything scrapes, scores, and drafts automatically. **Submission stays draft-and-approve by default for every application, for every ATS vendor, until Ayodele explicitly says otherwise.** This mirrors the trust-graduation design already agreed for the Scholarship Tracker's Phase 5: each action type (here, "submit via Ashby," "submit via Greenhouse," etc.) earns autonomy independently, only after a run of consecutive clean approvals, and a single edit or rejection drops it back to draft-and-approve. A periodic spot-check keeps surfacing even after graduation. Ayodele is the only one who moves that line.

## Fit filters (what to score toward, what to drop outright)

Pursue: AI data/model evaluation and RLHF-style gig work (Mindrift and similar), QA/test engineering (hardware or firmware), technical support for hardware/IoT/electronics products, technical documentation and writing, technical operations/coordination roles especially in energy or climate tech, bounded remote contract engineering work.

Drop outright: deep sales or business development, deep marketing/growth, deep specialist software engineering requiring a stack Ayodele doesn't already have (years of Go, deep K8s/cloud infra ownership, etc.).

Everything else gets judged per JD, not pre-filtered.

## Source quirks (jobsregion.com)

- Plain `/page/N/` HTML returns 502 from the Contabo IP on most requests. Discovery now runs on the WordPress REST API at `/wp-json/wp/v2/posts?categories=347&per_page=N&_fields=id,date,link,title,content`, with the category id resolved once and stored in Settings as `wp_category_id`. Never hardcode the id in repo files.
- Crawl4AI does the rendering for both listing pages and post detail, wired through the `Crawl4AI Local` credential. The old HTML fetch chain is kept only as a fallback.
- One post can list many distinct positions (seen: up to 10 in a single post). Scrape per-position, not per-post.
- Apply links point to the actual employer's ATS. The parser fingerprints Ashby, Greenhouse, Lever, Workday, Oracle Cloud HCM, Taleo, iCIMS, Workable, SmartRecruiters and BambooHR by domain, plus first-party career pages and generic form hosts (Google Forms, Typeform, JotForm, Airtable).
- Apply-link-to-position pairing is not always trustworthy: the parser checks title-to-button matching, tenant-name-to-company matching and UTM parameters, and flags `apply_link_confidence = needs_review` rather than guessing when any of those don't line up.
- "Remote" doesn't always mean open to Nigeria: some roles carry real timezone/residency restrictions. The parser records `eligibility_notes` verbatim and separately tries to catch hybrid/onsite language hidden in the body text, without auto-excluding on a timezone restriction alone.

## Storage

Google Sheet "Remote Job Tracker" with tabs `Positions`, `Processed Posts`, `Settings`, `Applications`.

Drive folder `Remote Job Tracker/`:

```
personalDetails/            identity documents and certificates
templates/pastFormats/      prior CVs and cover letters
applications/
  00_Logs/
  01_Drafted/               drafts waiting on approval
  02_Approved/              approved, ready to send
  03_Submitted/             sent, kept for reference
```

Application folders are `YYYY-MM-DD_company_slug_role_slug`. Documents are `YYYY-MM-DD_RJT_company_slug_role_slug_CV_v1` and `..._CoverLetter_v1`, with `_r2` onward for formal revisions. Underscores only, no spaces.

The two pre-existing folders keep their old names because the Drive MCP cannot rename a folder. Everything new follows the numbered scheme.

## Standing preferences (carried over from account-level memory)

No long dashes or em dashes, no AI-obvious phrasing, anywhere, including in generated CVs and cover letters. snake_case for file/folder/variable names. CV stays comprehensive and multi-page; resume stays strictly one page. Reference "Espressif MCU" generally in bios/resumes rather than naming a specific chip. Make the best call on routine design and implementation decisions without stopping to ask; flag only genuine values tradeoffs (irreversible actions, privacy, cost vs completeness). Once a phase is confirmed working live, generate build-in-public content for Ayodele to post himself (TikTok/X), keeping anything Vectar/ecoWise-related generic with no naming.

## Files in this repo, rough order of relevance

- `AGENTS.md`: this file, read first, always
- `claude.md`: full session history and decision log, append-only, read the tail
- `docs/phase1_scraper_spec.md`: Phase 1 discovery and parsing
- `docs/phase2_fit_scoring_spec.md`: Phase 2 fit scoring
- `docs/phase3_drafting_approval_spec.md`: Phase 3 drafting and the approval queue
- `docs/node_groups.md`: canvas groups, keep in sync with the list above
- `docs/improvements.md`: running backlog
- `docs/changelog.md`: what actually changed and when
