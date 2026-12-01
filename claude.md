# claude.md — Remote Job Tracker decision log

Append-only. Read the tail for the most recent state. Each entry: date, From line, what happened, what's decided, what's next.

---
# claude.md — Remote Job Tracker decision log (append this entry to the existing file)

---

## 2026-11-26 — From: Claude (architect)

**Checked the live workflow** ("Remote Job Tracker", id `47ea3OCpKhAQF2V7` on the Contabo instance): 19 nodes, Phase 1 scraper, inactive, built but **zero executions recorded**. It has never actually been run. The build itself looks complete and more thorough than the original spec: it already walks `/page/N/` for pagination (no headless browser needed, good find), fingerprints ten ATS vendors plus first-party career pages and form hosts, and has real apply-link-confidence checks (title-to-button match, tenant-name match, UTM check) rather than trusting links blindly.

**Decision**: the actual next step is not Phase 2, it's proving Phase 1 works before building on top of it. Untested automation that writes to a live Sheet is exactly the kind of thing that should be validated small before it's trusted. Phase 2 spec is ready and attached (`docs/phase2_fit_scoring_spec.md`) so there's no idle time once Phase 1 is confirmed.

**New standing practice (see AGENTS.md "Feature tagging" section)**: once a feature is confirmed working live, it gets a git commit + annotated tag, and the matching tag gets added to the live n8n workflow too. Applies to every project going forward, not just this one. Nothing has been tagged yet since nothing has been confirmed live yet.

**Added to the Sheet**: `fit_score` and `fit_category` columns on the Positions tab, ready for Phase 2.

**Immediate task for the CLI agent**:
1. Resolve "Remote Job Tracker" by name on whichever instance you're on, compare against `workflows/Remote Job Tracker.json`, re-import and re-apply node groups if they differ (see AGENTS.md).
2. Run one manual test execution with `max_pages_first_run` set low (edit the Settings tab to something like 2 for this first test, so it doesn't try to backfill the whole site on a run that might still have bugs).
3. Check the actual output: does `Positions` get sane rows, does `apply_link_confidence` look right on a sample, does `Processed Posts` get written, does `Settings` update its run stats correctly.
4. Fix whatever's broken. Re-test. Repeat until a clean run.
5. Once clean: set `max_pages_first_run` back to a real backlog value, activate the workflow, tag it per the new convention (`remote-job-tracker-phase1-scraper`), and report the results here, how many positions came through, how many got flagged `needs_review`, anything about the site that surprised you.
6. Then move to `docs/phase2_fit_scoring_spec.md`.

**Open, carried over, still not explicitly confirmed by Ayodele**:
- The draft-and-approve-by-default submission model in AGENTS.md. Proceeding on it, flagging again.

## 2026-11-21 — From: Claude (architect)

**Context**: New project, modeled on the Scholarship Tracker but for remote-only job applications, with autonomous drafting and (eventually) submission. Part of the "opportunity intelligence ecosystem."

**Site research (jobsregion.com/category/job/remote-job/)**:
- Category page pagination is a JS "Load more" control (Elementor-based WordPress site), not `?page=2`. Underlying AJAX endpoint not yet confirmed, needs investigation at build time (try `/wp-admin/admin-ajax.php` patterns first, fall back to headless browser).
- Confirmed one post can list multiple distinct positions (Supabase post: 10 positions in one page).
- Confirmed apply links point to third-party ATS platforms per company (Ashby seen for Supabase), not to jobsregion.com.
- Found a live data-quality issue: one "APPLY HERE" link inside the Supabase post pointed to an unrelated Oracle Cloud HCM listing for a different company entirely. Apply-link-to-position matching needs a confidence check, not blind trust.
- Confirmed eligibility isn't uniform under "remote": one Supabase support role required EMEA timezone residency specifically.

**Drive audit**:
- `Remote Job Tracker/personalDetails`: 12 files (certifications, transcript, degree, portrait). Relevant certs for the AI-evaluation/remote-gig role category: Anthropic AI Fluency for Educators, Anthropic Introduction to Agent Skills, EFSET English Proficiency. McGeorge Integrated Marketing cert exists but isn't weighted, per Ayodele's explicit no-deep-marketing instruction.
- `Remote Job Tracker/templates/pastFormats`: 14 past resumes/cover letters. Read 4 closely: the internal comprehensive CV (best base source), the original pre-graduation resume (trashed, fully superseded), a Mindrift-targeted EE CV (AI-evaluation gig archetype, strong precedent for the "engineering-adaptable" positioning Ayodele wants), and a ChipMango QA/Test Engineer resume (same kind of low-new-tool-learning-curve repositioning). Remaining files (GE Health, Kelina, EU Delegation/Europass, voice-recording CV, traineeship application form) held for later, not redundant, useful raw material for the master CV consolidation.
- Trashed: `Smart Ayodele Resume.pdf` (oldest, pre-graduation, content fully covered by the internal CV).

**Decisions**:
- Submission autonomy: draft-and-approve by default for every ATS vendor, graduating per-vendor only after a clean approval streak, matching the Scholarship Tracker's Phase 5 trust design. Not yet explicitly re-confirmed by Ayodele for this project specifically; flagged, proceeding on this basis unless told otherwise.
- Fit filters: pursue AI-evaluation/RLHF gig work, QA/test engineering, technical support, technical documentation, technical operations in energy/climate tech. Drop deep sales, deep marketing, and software engineering requiring a stack Ayodele doesn't already have. Everything else judged per JD.
- Actual job title at Vectar Energy is "Embedded Systems & IoT Engineer" (tweaked per application as needed); use this as the base title in the master CV going forward.
- Created the Google Sheet "Remote Job Tracker" (tabs: Positions, Processed Posts, Settings) in the `Remote Job Tracker` Drive folder. Settings tab holds `source_url`, `trigger_schedule` (not yet decided, placeholder), `workflow_name`, and run-tracking fields.

**Open, not yet decided**:
- Exact daily trigger time for the scraper.
- Whether to consolidate the master CV before or in parallel with Phase 1 (leaning parallel, Phase 1 doesn't depend on it).
- Confirmation of the draft-and-approve default above.

**Next**: Phase 1 scraper, per `docs/phase1_scraper_spec.md`.

---

## 2026-11-21 — From: Claude (architect)

**Context**: Phase 1 recon done live, plus full build plan written to `docs/phase1_build_plan.md`. Four parallel recon tracks plus direct curl verification.

**Recon verdict (verified live, do not re-discover)**:
- Theme is tagDiv Newspaper 12.7.5, not Elementor. Loop block `tdi_98`, load more anchor `next-page-tdi_98`.
- Plain pagination WORKS: `/category/job/remote-job/page/N/` returns distinct posts for N 1..10. Page 10 has 1 post, page 11 is 404. Primary discovery is plain HTTP GET, no AJAX reverse engineering or headless browser needed.
- AJAX fallback exists if needed (`admin-ajax.php` with `tdi_98` atts plus rotating `tdBlockNonce`), RSS feed at `/feed/` is emergency source only.
- Post anatomy confirmed on RevenueCat sample: positions split on `h3.wp-block-heading` with `ez-toc-section` spans, `Specifications` ul gives type, eligibility, location, category, salary. Apply buttons are `a.wp-block-button__link` with `APPLY HERE:` prefix. Buttons can outnumber clean headings (11 buttons vs 10 sections on RevenueCat), so fuzzy title match plus `needs_review` escape hatch stays mandatory.
- Title patterns include plural `remote-jobs-at`, singular `remote-job-at`, and nonstandard titles. Company from h1 only, never from intro paragraphs (found stale paste in How to Apply intro).

**Decisions**:
- Daily trigger set: 06:00 WAT Africa/Lagos. Recorded in build plan Settings seed. Ayodele can change it later.
- Discovery caps: 10 pages first run, 2 pages daily.
- Build plan written to `docs/phase1_build_plan.md` with exact Sheet schemas, hash algo (`sha256(norm_url|norm_title)` first 16 hex), node topology (16 nodes), parse rules, confidence rules, acceptance checklist.

**Open, not yet decided**: master CV timing (parallel vs after Phase 1), draft-and-approve re-confirmation. Trigger time decided: 06:00 WAT Africa/Lagos per spec Trigger authority; Ayodele can change it.

**Next**: CLI implementer builds exactly what `docs/phase1_build_plan.md` scopes, runs live until clean, reports back per acceptance section.

---

## 2026-11-21 — From: Claude (architect, verification pass)

**Context**: Two independent verifier agents reviewed the build plan against the spec (coverage checklist plus completeness critic). Both found real issues, all fixed in this pass.

**What changed**:
- Removed content-based early stop (all-processed pages): order shifts could hide new posts. Stop only on 404 or zero links.
- Discovery selector hardened: `h3.entry-title a[href]` scoped to the loop block, resolved with `new URL`, exact-host plus path-deny filters. Catches nonstandard slugs without requiring `remote-job` in the path.
- `read_processed_posts` moved before discovery in the topology; empty-list path skips to stats with zeros; paginated reads; fail run if unreadable before any write.
- `backlog_complete` Settings flag added: first run if Processed Posts empty OR flag not true; set true only after a clean 10-page run to a stop condition. Fixes backlog pages never retried after a partial first run.
- Fetch rules: exact UA literal, redirect cap 5 with `skipped_gone` handling, retry table split by error class, quarantine after 3 consecutive failures.
- Parse rules: sibling-slice pseudocode for the position-h3 test, specs-ul discriminator (first ul with eligibility/category/location/type li), TOC selector to verify live with h3-order fallback, strip list includes TOC div, pre-first-h3 paragraphs prepended to position 1, exact company regex, bounded heading-exclusion regexes, shared normalization function, exact tenant/utm rules, full ordered ATS host table (form hosts to `other`), context-bound remote downgrade regex, ordered deadline parse attempts with Lagos disambiguation, `deadline_passed` note.
- Schema contradictions resolved: `company`/`apply_link` blank allowed only with `needs_review` (post-condition check); `remote_status` never null (`unclear` covers absent specs); `ats_vendor` blank link stores empty string; duplicate titles disambiguate with ` #N` suffix for id; orphan buttons counted in `parse_notes`, never rows; `needs_review_count` definition pinned; `post_title` from h1.
- Settings expanded: `http_timeout_s`, `max_retries`, `user_agent`, `n8n_version`, `backlog_complete`, `new_posts_last_run`, `posts_failed_last_run`, `duplicates_skipped_last_run`, `discovery_stop_reason`. `last_run` format pinned (Lagos wall time). `last_run_status` truth table pinned (success/partial/failed incl. discovery-blocked and zero-parsed cases). `notes` join order and 45k truncation pinned.
- Spec amended (its Step 1 premise was stale Elementor): Newspaper theme, `/page/N/` primary, AJAX fallback, headless last resort. Spec company rule amended (h1 only, no intro fallback). Spec trigger pinned to 06:00 WAT per its own authority.
- Architect seeds Sheet columns and Settings before handoff; implementer never edits schema, fails fast on header mismatch. Deviations log to `claude.md`; `node_groups.md` holds group membership only.

**Still blocked this session**: Sheet column/Settings seed. No Sheets/Drive tool connected, n8n-docker timed out. Not done, not claimed done.

**Next**: architect seeds Sheet at first opportunity; CLI implementer builds per plan, live run until clean, exports `workflows/Remote Job Tracker.json`, reports back per acceptance section.

---

## 2026-11-26 - From: Grok (implementer, Phase 1 build, blocked at discovery)

**Context**: Built Phase 1 exactly per `docs/phase1_build_plan.md` (sections 0, 2 to 5, 7, 8). Workflow is live on the Contabo instance as "Remote Job Tracker", exported to `workflows/Remote Job Tracker.json`, and has been executed seven times. Every run ends the same way: all listing GETs return `502 Bad Gateway` from the site CDN, so zero posts are fetched and zero Positions rows are written. Phase 1 is NOT complete. The acceptance checklist is unmet on the Positions side.

**What was built (19 nodes, live)**

`Daily 06:00` -> `Read Settings` -> `Read Processed Posts` -> `Read Config` -> `Discovery Loop` -> `Fetch Listing Page N` -> `Extract Post Links` -> `Pace Listing` (Wait 3s) -> back to `Discovery Loop`. On loop exit -> `Filter New Posts` -> `Fetch Loop` -> `Fetch Post Detail` -> `Parse Positions` -> `Position Rows Only` -> `Append Positions`. In parallel from `Parse Positions` -> `Append Processed Post`. From `Fetch Post Detail` -> `Pace Posts` (Wait 3s) -> `Fetch Loop`. On loop exit -> `Aggregate Stats` -> `Update Settings` -> `Log Complete`.

All Phase 1 mechanics are built and load clean in the live instance: Settings read, Processed Posts read, discovery loop with `/page/N/` pagination, exact-host plus path filters on link extraction, backlog logic, per-post fetch and parse code, row building with the `sha256(norm_url|norm_title)` first 16 hex id, ATS table and tenant/utm rules, aggregate stats and Settings writeback. Everything after `Fetch Post Detail` is unexercised live because nothing gets fetched.

**Live runs**

| Executions | Mode | Result |
|---|---|---|
| 2, 4, 5, 7, 8 | manual, paced 3s between listing GETs | 502 on page 1, listing_error, stop |
| 14 | diagnostic workflow | 502 even on cache-busted homepage |
| 15 | manual, 2026-11-26 00:06 Lagos | 502 on page 1, run status failed, 0 rows |

Execution 15 end state (`get_workflow_execution`, workflowId `47ea3OCpKhAQF2V7`, executionId `15`, includeData true): `Extract Post Links` = `{page:1, status:502, links_found:0, new_links:0}`, `Fetch Post Detail` never ran, `Append Positions` never ran, `Log Complete` summary `pages=10 posts_processed=0 positions=0 needs_review=0 duplicates_skipped=0 posts_failed=0 stop_reason=listing_error page 1 status 502`. `Update Settings` wrote 11 settings rows, including `last_run_status=failed` and `discovery_stop_reason=listing_error page 1 status 502`.

**Root cause of the block (verified, not a workflow bug)**

jobsregion.com sits behind a SiteGround-style CDN that answers uncached requests with a 552-byte nginx `502 Bad Gateway` page. Headers on the 502s: `x-sg-cdn: 1`, `x-ce: europe-west3-*`, `x-proxy-cache: MISS`. Evidence:
- Local curl and node fetch alternate 200 and 502 on the same URL with identical headers, seconds apart. Retrying 20s later usually succeeds from the Windows box.
- Execution 14 got 502 even for a cache-busted homepage URL, so this is not path-specific.
- 502 happens with the plan UA, with a newer UA, with Accept added, and with 3s pacing. The HTTP node hits the origin server-side from the Contabo IP, which is the difference.
- Conclusion: per-IP or per-edge 502 bursts against this host. Not fixable from inside the workflow, and I am not routing around it with proxies or an extra source without your direction.

**Parse verified offline only (live path unexercised)**

I ran the live `Parse Positions` jsCode against a saved copy of the RevenueCat post (`post_revenuecat.html`) through the harness. Two real defects, confirmed, both left unfixed pending your call:

1. `tenantOk` takes the tenant from the hostname first label, so ATS links whose tenant lives in the path always fail. `https://jobs.ashbyhq.com/revenuecat/8e4061ba-...` yields tenant `jobs`, company `RevenueCat` does not match, so the row is flagged `tenant_mismatch:jobs.ashbyhq.com` and the apply link goes blank with `needs_review`. On the sample this blanked all 10 real positions, and all 11 Ashby apply URLs use `/revenuecat/` as the first path segment. Proposed fix: per-vendor tenant extraction, first path segment for `jobs.ashbyhq.com`, `jobs.lever.co`, `boards.greenhouse.io`, `apply.workable.com`, `jobs.smartrecruiters.com`; the subdomain label before the `wdN` label for `*.myworkdayjobs.com`; hostname label for the rest.
2. `isPositionHeading` uses a generic slice test (a `ul.wp-block-list` is enough), and body subheads also contain lists, so they pass. On the sample, `In the first month, you'll:` and one more body h3 produced 2 bogus position rows with blank category and `no APPLY HERE button found` in `parse_notes`. The plan names a specs-ul discriminator and the build does not implement it. Proposed fix: require an `h4` whose text starts with `Specifications` immediately followed by a `ul` carrying `Eligibility:` or `Category:` or `Location:` or `Salary Range:` items, with the APPLY HERE button test kept as fallback. Verified markup on a real position: `h3.wp-block-heading`, then `h4` with `Specifications:`, then `ul.wp-block-list` with `Full Time | Remote`, `Eligibility: All Countries`, `Category: ...`.

Harness result on the sample with the code as built: 12 rows, all `needs_review`, 1 orphan APPLY HERE button in `parse_notes`. Expected after both fixes: 10 rows, every one with an apply link.

**Deviations from the plan, all live and in the export**

- User-Agent literal is `Chrome/131.0.0.0 Safari/537.36`, not `Chrome/126.0 Safari/537.36`. The 126 UA was reset by the origin early in the build. The UA is not the 502 cause either way.
- Added `Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8` to both HTTP nodes.
- Two Wait nodes added for pacing: `Pace Listing` and `Pace Posts`, each 3s, which is why there are 19 nodes instead of 16. Plan asked for 2.5s after each listing GET and 2 to 3s between posts.
- HTTP nodes use n8n built-in retry `maxTries 5`, `waitBetweenTries 5000`. The plan 15s then 60s backoff table is not implemented as a custom retry chain. `neverError: true` with `fullResponse: true` treats a 502 as data, which is why the run ends `failed` with `listing_error` instead of throwing.
- Workflow timezone is `Africa/Lagos` via workflow settings, so trigger and `last_run` are Lagos wall time.
- No quarantine after 3 consecutive failures: Processed Posts has no failure-count column and I do not own the schema.
- Absence of early 404 stop is unchanged from the plan: a 404 page ends discovery through the zero-links stop condition.

**Sheet state (never edited by me)**

Live Sheet `15bmYotUfHP8L6trzJA_l3k8C4EJuQL_zCcMfWkpih6U`. Headers verified against the plan before writing: Positions gid 0 with 16 columns, Processed Posts gid 550882526 with 7, Settings gid 1007895706 with 22 keys. One stray row exists in Processed Posts whose `post_url` cell literally reads `post_url`. Headers were not touched. I cannot read Google Sheets from this session, so Ayodele should confirm the Settings tab shows the 2026-11-26 00:08 write (`last_run_status=failed`, `discovery_stop_reason=listing_error page 1 status 502`) before the write path counts as proven end to end.

**Acceptance checklist: partial**

Met: exported workflow matches live, name exact, no workflow ID or credential ID hardcoded in repo files, schema untouched, header fail-fast intact, Settings and Processed Posts read paths work, discovery loop and stop conditions behave, Settings writeback runs, run summary is honest about failure. Not met: no Positions rows, no Processed Posts rows, no live parse verification, no duplicate suppression exercised live.

**What Ayodele must do next**

1. Confirm the Settings tab write landed.
2. Get unblocked on access. Either wait out the CDN burst, ask the host, or give me a working egress or proxy and I rerun immediately. The workflow needs no change to fetch once the site answers 200.
3. Rule on the two parse fixes above. Both are contained and I can apply them in one pass, then rerun. I did not change them unprompted because they are named rules in the plan and they change row content.

## 2026-11-27 — From: Grok (implementer, Phase 2 fit scoring build)

**Context**: Architect's reply (new AGENTS.md + claude.md + phase2 spec) says execute the build. Spec on disk is the minimal v1 (Read Unscored, Score Position per row, Validate, Write Back). Live workflow before this session: 19 nodes Phase 1, execution 7 success-but-zero-rows (all 10 listing GETs 502 from Contabo, `fit_disabled` path did not exist yet).

**What was built (13 new nodes, live, 32 total)**: `Log Complete` -> `Fit Gate` (reads Settings `fit_enabled`/`fit_model`/`fit_max_per_run`, fail-closed) -> `Fit Enabled?` (true: `Read Unscored`, false: `Log Fit`) -> `Read Unscored` (Positions filter `status=new`) -> `Fit Batch` (drops scored/override rows, caps to `fit_max_per_run`, batches) -> `Has Batch?` (empty: `Log Fit`) -> `Score Loop` (batchSize 1) -> `Score Position` (Anthropic text message, claude-haiku-4-5, temp 0, maxTokens 512, retry 3x5s, continueRegularOutput) -> `Validate Fit` (array-safe parse, id join-back, band recompute, appends `fit:` note) -> `Pace Fit` 3s -> back to `Score Loop`, on done -> `Write Fit Back` (Sheets update on `id`: `fit_score`, `fit_category`, `status=scored`, notes) -> `Fit Stats` (emits 4 `fit_*` key rows from run statics) -> `Update Fit Stats` (Settings update, executeOnce) -> `Log Fit`. Canvas group `Fit scoring` holds all 13. SDK `workflows/remote_job_tracker.sdk.ts` extended (fitGate/Batch/Validate/Stats/Log payloads, fitWriteSchema, 18-col Append Positions, golden helpers, tail wiring, group), validates clean (only static validator warnings, same class as Phase 1's proven pattern). Repo export `workflows/Remote Job Tracker.json` refreshed from live (32 nodes, all 11 code payloads IDENTICAL). `Append Positions` live + SDK now write `fit_score`/`fit_category` (empty on scrape rows, no header write attempted); `ayodele_override` dropped from both until architect seeds the header.

**Ambitious extras inside the build**: fail-closed gate (`fit_disabled`/`missing_settings`/`invalid_fit_max_per_run` all skip scoring, never crash scrape), `ayodele_override` respected as read-only (never overwritten by Write Fit Back), cap + single retry per batch then honest skip, band recompute (score wins), `fit_review_conf` counter for needs_review overlap, golden helper payloads in SDK (`fitGoldenCode` 5-case set, `fitGoldenExpect`).

**Verification**: execution 9 (full manual run post-build): success, Phase 1 section identical behavior (10x502, 0 rows, `last_run_status=failed`), fit tail ran its gate path end to end (`Fit Gate` -> `fit_disabled` -> `Log Fit`, no crash, no stray writes). Golden live test attempted twice (5-item pin, then 1-item pin via `test_workflow`): both timed out server-side (120s/300s harness limits) while the full workflow ran its 10-page 502 discovery first; the Score Position node itself was never reached in the pinned runs. Offline parse check of the fixed `clean`/`list` logic passes all 4 shapes (bare array, prose-wrapped, output-field, fenced). So: fit tail plumbing proven live, scorer judgment NOT yet proven live.

**Deliberately not done (architect owns)**: seed Settings `fit_enabled`/`fit_model`/`fit_max_per_run`/`fit_scored_last_run`/`fit_pursue_last_run`/`fit_review_last_run`/`fit_drop_last_run` and Positions `fit_score`/`fit_category` headers (spec v1 pre-seeded only 2 cols; I did not write schema); golden live run with scoring actually enabled; `git commit/tag/push` and n8n workflow tag (nothing is confirmed working against live data yet, per the tagging rule); no activation (workflow stays inactive).

**Next for architect**: seed the 7 Settings keys + 2 Positions headers, flip `fit_enabled=true`, then either run golden items or wait for a real scrape row; rule on Gemini-vs-Haiku cost call (spec says try free tier first, build uses Haiku since no Gemini credential exists on the instance).

## 2026-11-27 — From: Claude (implementer, Phase 2 verify and fix)

**Context**: Phase 2 fit tail built but never proven against live data. This session: reset the 5 golden rows to `status=new`, ran the live workflow, read the sheet back, fixed what broke, re-ran to clean, then wrote `docs/phase2.md` and synced the repo files.

**Live defects found and fixed (all in the live workflow, verified by sheet reads)**:
1. `Score Position` user message `{{ $json.batch }}` stringified to `[object Object]`, so Haiku scored nothing (execution 14 returned a generic no-details reply). Fixed to `{{ JSON.stringify($json.batch) }}` and added the same-id echo requirement to the system prompt.
2. `Validate Fit` only read `text`/`output`/`content`-as-string and missed the Anthropic content block shape `[{thinking},{text}]`, so all 5 rows silently dropped. Rewrote extraction plus a `fit_seen` pass that marks unparsed ids as `review` with a `parse_failed` note instead of dropping them.
3. `Update Fit Stats` had `executeOnce: true`, which wrote only `fit_scored_last_run` and left pursue/review/drop counters stale (execution 16 wrote 5/0/0/0). Removed the flag; execution 18 wrote 5/2/0/3.
4. `Read Unscored` had no `alwaysOutputData`, so an empty result stalled the tail before stats. Set `alwaysOutputData: true` (empty runs now refresh the four counters to zero).

**Model used**: `claude-haiku-4-5`. No Gemini credential exists on the instance, so the spec's try-free-tier-first step is not possible there. Haiku judgment on the five golden rows matched the expected split exactly: QA manual 88 pursue, RLHF 94 pursue, sales 5 drop (hard drop), onsite 20 drop (hard drop), Go/K8s 10 drop.

**Execution 18 (manual, success)**: scored 5, pursue 2, review 0, drop 3. Positions rows all `status=scored` with `fit:` notes; Settings counters read 5/2/0/3. Phase 1 scrape still 502s from the Contabo IP (`listing_error page 1 status 502`), unchanged and unrelated to this phase.

**Tagging**: commit `dd367ab` `feat(remote-job-tracker): phase 2 fit scoring`, annotated tag `remote-job-tracker-phase2-fit-scoring`, pushed. Live workflow tag field caps at 24 chars, so the workflow itself carries `phase2-fit-scoring`. Workflow stays inactive. Repo export and SDK match live (33 nodes, both fix flags present).

**Open, still needs Ayodele**: draft-and-approve default (unchanged); Phase 1 egress 502 (unchanged); Gemini-vs-Haiku cost call now has data (Haiku works, free tier unavailable on this instance).

## 2026-12-01 - From: Claude (architect, Phase 3 drafting and approval queue)

**Context**: Phase 1 discovery and Phase 2 scoring are live. This session built Phase 3, the drafting and approval queue, end to end in the live workflow. No live tagging was done beyond the existing `phase2-fit-scoring` tag on the workflow itself.

**Decisions**:
- Drafting runs as a tail after the fit tail, not as a separate workflow. One scheduled run does discovery, scoring, then drafting, so the state lives in one place and one execution log covers the whole chain.
- Approval is sheet driven. The `Applications` tab is the queue; Ayodele sets `approval_status` to `approved`, `rejected` or `needs_edit`. No Telegram buttons and no webhook in this phase, because a button-driven approval needs its own callback workflow and a stable public URL.
- The master profile lives in Settings as `candidate_profile`, plain text, seeded from the internal CV. It is the only permitted source of facts for a draft, which keeps the model from inventing history. Editing that one cell changes every future draft.
- Drive layout moved to the numbered scheme for everything new: `applications/00_Logs`, `01_Drafted`, `02_Approved`, `03_Submitted`. `personalDetails/` and `templates/` keep their old names because the Drive MCP refuses to rename a folder, and moving 22 existing files buys nothing.
- Naming: folders `YYYY-MM-DD_company_slug_role_slug`, documents `YYYY-MM-DD_RJT_company_slug_role_slug_CV_v1` and `..._CoverLetter_v1`.

**Built (live, 53 nodes)**:
`Read Pursue Positions` -> `Draft Queue` -> `Draft Loop` -> `Draft Prompt` -> `Draft Documents` -> `Parse Draft` -> `Create App Folder` -> `Create CV Doc` -> `Write CV Text` -> `Create Cover Letter Doc` -> `Write Cover Letter Text` -> `Record Application` -> `Mark Position Drafted` -> back to `Draft Loop`. On loop exit: `Draft Stats` -> `Update Draft Settings` -> `Notify Gate` -> `Notify Draft Ready`.

**Sheet schema added**: `Applications` tab with 21 columns; `draft_status` and `application_id` on Positions; 14 Settings keys including `draft_enabled`, `draft_model`, `draft_max_per_run`, the three counter fields, the five Drive folder ids, `telegram_chat_id` and `candidate_profile`.

**Defect found and fixed during the live run**: `Draft Loop` had its outputs wired backwards. In this n8n version `SplitInBatches` exposes index 0 as done and index 1 as the loop branch, the reverse of what I assumed. Execution 233 therefore queued three positions, ran the loop zero times, and wrote 3 scored and 0 created to Settings. Connections swapped, re-ran.

**Verification**: execution 234 is the proving run for this phase.

**Open**:
- Telegram needs `telegram_chat_id` filled in Settings. Until then `Notify Gate` returns nothing and the run stays silent. The node is wired to the existing EcoMini Bot credential, which Ayodele can swap for a dedicated bot.
- Drafts are plain text inside native Google Docs. Heading styles, bold and bullets are not applied. A later pass can format them through the Docs API.
- Approval does not yet move folders. Approved rows will need a follow-up tail that moves the application folder to `02_Approved` and flips `submission_status`.

## 2026-12-01 - From: Claude (architect, Phase 4 approval, expiry, reminders)

**Context**: Phase 3 drafting is live. This session added the approval tail, the overdue sweep and the Gmail reminder chain, per Ayodele's follow-up request.

**Decisions**:
- Approved documents are renamed to the recruiter format rather than keeping the working name. `<NameSlug>_<JobTitle>CV`, with NameSlug in Settings so the format is editable without touching code. Ayodele wrote "SmartAyomideAyodel" in the request; used `SmartAyomideAyodele` and stored it in Settings, flagging the likely typo.
- PDF conversion is not automated. Google Docs export to PDF keeps formatting, so it is a Drive or Docs action. If it becomes a burden, the node path is a Drive export HTTP call plus an upload, four nodes for both documents.
- Reminder stages come from Settings, not code: 14, 7, 3 and 1 days by default. One email per stage, guarded by `reminder_stage` on the Positions row so a daily cron cannot spam the same stage.
- High value is a score threshold plus a niche keyword list, so a strong title match still gets flagged even if the score sits just under 85.
- The sweep chain anchors on `Log Complete` instead of `Read Settings`. Anchoring earlier would give Read Settings a second outgoing edge and break the single exit rule of the Config read node group, which n8n rejects. The trade: a run that dies before Log Complete skips the sweep. Clean runs are the common case now that discovery runs on the WP API and Crawl4AI.
- Approval still never contacts an employer. It prepares the bundle and stops.

**Open**:
- The CV template Claude Desktop is building is not wired in yet. `Draft Prompt` currently builds structure from the profile text alone. When the template lands, it becomes a Drive document read plus a template block in the prompt, and the phase gets a re-tag.
- Processed Posts still appends per position rather than per post, so duplicate post URLs accumulate. Logged in improvements.
- Draft documents are plain text in native Docs, no heading styles yet.
