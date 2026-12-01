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

## 2026-11-30 - Crawl4AI discovery plus WP REST API, Phase 2 proven live

- Discovery moved to the WordPress REST API (`/wp-json/wp/v2/posts?categories=<wp_category_id>`), with Crawl4AI (`http://crawl4ai:11235/crawl`, credential `Crawl4AI Local`) rendering listing pages and post detail. The old HTML fetch chain stays as a documented fallback.
- Category id resolved once and stored as Settings `wp_category_id` (347) with `wp_category_slug` (remote-job). Never hardcoded in repo files.
- Execution 218 finished clean: 28 Positions rows, 22 posts through discovery, fit tail scored 13 with 3 pursue, 2 review, 8 drop.
- Repo export synced to the live graph (36 nodes, 33 connections) and committed as `413a7e4`, tag `remote-job-tracker-phase3-crawl4ai-discovery`. Live workflow tag left alone.
- Pipeline scaffolding removed: `.pipeline/`, `.claude/agents/`, `.claude/commands/ship.md` deleted.
- Known open issues: Processed Posts writes one row per position rather than per post, so duplicate URLs accumulate; Settings `last_run_status` reads failed while the run itself succeeded; apply link extraction still mostly lands on `needs_review`.

## 2026-12-01 - Phase 3 drafting and approval queue

- Added the Drafting tail to the live workflow: pursue positions with no `draft_status` get a tailored CV and cover letter drafted by the model, filed as Google Docs in a per-application Drive folder, and queued in a new `Applications` tab with `approval_status = pending`.
- Drive: created `applications/` with `00_Logs`, `01_Drafted`, `02_Approved`, `03_Submitted`. `personalDetails/` and `templates/` keep their names because the Drive MCP cannot rename folders.
- Sheet: new `Applications` tab (21 columns), `draft_status` and `application_id` columns on Positions, 14 new Settings keys including `candidate_profile` and `telegram_chat_id`.
- Telegram notify is wired but gated on `telegram_chat_id`. With it blank the gate returns nothing and Telegram is skipped.
- Spec in `docs/phase3_drafting_approval_spec.md`.

## 2026-12-01 - Phase 4 approval, expiry and reminders

- Approval tail: reads Applications where approval_status is approved, moves the folder from 01_Drafted to 02_Approved, renames both documents to the recruiter format (SmartAyomideAyodele_JobTitleCV and ...CoverLetter), and flips submission_status to ready_to_submit.
- Expiry sweep: scored positions whose deadline has passed are set to status expired with a dated note.
- Gmail reminders: stages at 14, 7, 3 and 1 days before a deadline, one email per stage, tracked per row in Positions.reminder_stage. High value rows (fit_score at or above the threshold, or a niche keyword in the title, company or category) get an Urgent prefix. Template lives in Build Reminder.
- New Settings keys: candidate_name_slug, reminder_enabled, reminder_intervals_days, reminder_high_value_score, reminder_recipient, reminder_last_run, reminder_sent_last_run.
- New Positions column: reminder_stage.
- Added the sixth canvas group, Approval and reminders, anchored off Log Complete.
- Spec in docs/phase4_approval_reminders_spec.md.

## 2026-12-01 - Stage 5 outreach plus reply detection (live, unverified)

- Outreach chain: approved Applications rows get a posting grounded first touch email drafted by the model, stored in a new Outreach tab (19 columns). Sending is gated on approval_status = approved, a contact email, and outreach_send_enabled = TRUE (seeded FALSE, nothing leaves until flipped).
- Contact discovery is posting text only: an email regex over the posting, else contact_source = missing and the send gate refuses the row. No guessed addresses anywhere.
- Dispatch plus follow-ups: Send Gate caps per run, Followup Gate fires on followup_due at outreach_followup_days intervals up to outreach_max_followups stages. Subjects are Re: originals, not true thread replies.
- Reply detection: Check Inbox Replies scans the last 7 days of mail, Match Replies pairs sender addresses against sent rows, Mark Replied flips reply_status to replied which stops the follow-up gate. Record Reply Full fetches the body for the handoff.
- CRM and WhatsApp handoffs exist as pending_credential stubs: they need a Twenty API key plus base URL and a WhatsApp Cloud API sender before they do anything real.
- Reliability: every sheet read retries with a 20s wait between tries after repeated 429 aborts. Root cause is quota pressure (around fourteen reads per run on a 60 per minute ceiling). Collapsing the repeated Positions reads is the real fix, logged in improvements.
- Verification status: NOT verified end to end. Runs keep dying on Sheets 429 before the outreach chain. Fixed along the way: Outreach Gate blank key bug, candidate dedupe, loop wiring, six canvas groups. The proof (an Outreach row) is still missing.
- Workflow is 94 nodes in 8 groups: Config read, Positions write, Run stats, Fit scoring, Drafting, Approval and expiry, Reminders and replies, Outreach.
- Spec in docs/stage5_outreach_spec.md. Node groups in docs/node_groups.md.
