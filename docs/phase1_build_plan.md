# Phase 1 build plan — Remote Job Tracker scraper

Architect spec for the CLI implementer. Builds exactly what `phase1_scraper_spec.md` scopes, nothing more. Read that spec first, then build in the order below. Do not mark anything done until a live run finishes clean.

## 0. Recon verdict (verified live 2026-11-21, do not re-discover)

- The site runs tagDiv Newspaper 12.7.5, not Elementor. Category loop is block `tdi_98` with a `td_ajax_load_more` anchor (`id="next-page-tdi_98"`, `data-td_block_id="tdi_98"`).
- Plain `?page`-style pagination WORKS: `https://www.jobsregion.com/category/job/remote-job/page/N/` returns distinct posts for N = 1..10. Page 10 holds 1 post, page 11 returns 404. So page 10 is the current backlog ceiling.
- Primary discovery method: simple HTTP GET over `/page/1` .. `/page/10` (first run), `/page/1` .. `/page/2` (daily). No AJAX reverse engineering needed, no headless browser needed.
- AJAX fallback (only if `/page/N/` ever breaks): POST to `https://www.jobsregion.com/wp-admin/admin-ajax.php?td_theme_name=Newspaper&v=12.7.5` with the `tdi_98` block atts scraped fresh from the category HTML plus the page nonce (`tdBlockNonce`, rotates, re-scrape every run). Document in `docs/node_groups.md` if you touch it.
- RSS alternative: `https://www.jobsregion.com/category/job/remote-job/feed/` lists recent posts with titles. Keep as emergency discovery source only.
- Post URL slugs come in singular and plural: `/remote-job-at-<company>/` and `/remote-jobs-at-<company>/`. Also nonstandard titles exist (`Remote Virtual Assistant at ...`, `... Graduate Leadership Programme (Remote)`). Company comes from the h1 only, cross-checked against the ATS tenant slug where a confident link exists; never from intro paragraphs (stale paste from another post observed live in a How to Apply intro).
- Live sample (RevenueCat post): 10 `Specifications` blocks, 11 `APPLY HERE` buttons. Buttons can outnumber clean headings, so title matching must be fuzzy with a `needs_review` escape hatch, never blind.

## 1. Pre-build setup (architect does Sheet writes; implementer does the rest)

- Sheet `Remote Job Tracker` exists with tabs Positions, Processed Posts, Settings. If columns do not yet match section 5 below, set them before the first run (freeze header row, all cells plain text).
- Settings rows to seed now: `source_url` = category URL, `workflow_name` = `Remote Job Tracker`, `trigger_schedule` = `0 6 * * *`, `timezone` = `Africa/Lagos`, `max_pages_first_run` = `10`, `max_pages_daily_run` = `2`, `pagination_method` = `page-N-http`, `last_run_status` = `never_run`. Per spec Trigger authority, daily 06:00 WAT Africa/Lagos is set as the reasonable default; Ayodele can change it later.
- In n8n: resolve workflow by name `Remote Job Tracker`, compare live canvas against `workflows/Remote Job Tracker.json`, re-import if they differ, then re-apply node groups per `docs/node_groups.md` (create that file the moment the first node group exists; groups do not survive re-import).

## 2. Discovery (cheap, idempotent)

1. Cron node: daily 06:00, timezone Africa/Lagos.
2. Read Settings: pull `source_url`, page caps, `http_timeout_s` (default 30), `max_retries` (default 3). Parse `max_pages_*` with `parseInt(value,10)`, defaults 10/2, fail the run if NaN. No hardcoded URL or tuning constants downstream. URL construction: `base=source_url.replace(/\/+$/,''); url = N===1 ? base+'/' : base+'/page/'+N+'/'`.
3. Decide depth: first run if Processed Posts is empty OR Settings `backlog_complete` != `true`; cap 10 pages. Otherwise cap 2 pages. Set `backlog_complete=true` only after a clean 10-page run that reaches a stop condition.
4. Loop N = 1..cap, GET the page URL, 2.5 s Wait AFTER each GET except the last, one at a time. Category-page GETs retry twice (15 s, 60 s backoff) on 429/5xx; persistent 403 aborts the run with `last_run_status=failed` and note `blocked_discovery`. Stop early on HTTP 404 or zero post links only. Do NOT stop early on all-processed pages: order shifts can hide new posts below already-processed ones.
5. Extract post links: within the loop block, take `h3.entry-title a[href]` anchors, resolve each with `new URL(href, base)`, keep hostname exactly `www.jobsregion.com`, drop any pathname starting with `/category/`, `/tag/`, `/author/`, `/page/`, `/feed/`, `/wp-`, plus xmlrpc. This catches nonstandard slugs without requiring `remote-job` in the path. Normalize (trim, lowercase host only, strip fragment, strip trailing slash, keep query), dedupe within the run.
6. Read Processed Posts `post_url` column into a normalized set BEFORE discovery (node order in section 7 reflects this). Paginate the read until an empty page; if the read fails before any write, abort with `last_run_status=failed`. Drop hits. What remains is the fetch list. Empty list is valid: skip fetch/parse/append, still run stats and Settings update with zeros.

## 3. Fetch (polite, isolated failures)

- One post at a time (batch size 1), 2 to 3 s Wait between posts, UA `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36`, timeout from Settings (default 30 s), follow up to 5 redirects. A final URL off jobsregion.com or resolving to `/` means a deleted post: treat as `skipped_gone`, mark processed with `position_count` 0 and `parse_notes` `post redirected off-post`.
- Retry per Settings `max_retries` with backoff (~5 s, ~15 s, ~60 s) on 429, 5xx, timeout, DNS only. 404 and repeated 403/410: `skipped_gone`, mark processed with 0 positions, no retry. After retries a still-failing post is NOT added to Processed Posts (it retries tomorrow, quarantined after 3 consecutive failed runs: mark processed with `position_count` 0 and `parse_notes` `quarantined_after_3_failures:<last_error>`) and increments `posts_failed`. One bad post never kills the run.

## 4. Parse (per position, confidence first)

Iterate h3s in DOM order; for each, slice siblings until the next h3 and apply the position-h3 test on the slice: it starts a position only if the slice contains a specs `ul.wp-block-list`, a Description-ish h4, or an APPLY button. This keeps nested sub-headings (`In the first month, you'll:`, `The role entails`) inside their parent position instead of spawning ghosts. Explicitly exclude `How to Apply` (`/^\s*how to apply\b/i` on trimmed text with colon stripped first, carries `id="Method-of-application"`) and `Deadline` (`/^\s*deadline\b/i`, matches h3 OR h4) headings; deadline may be an h4 under How to Apply. TOC ground truth: `div.ez-toc-container-direction a.ez-toc-link` (verify selector live, record actual in `claude.md`) joined to headings via `data-href`; if TOC is absent, fall back to h3 document order. Never reconstruct anchors. Strip before parsing: `div[id^="jobsr-"]`, `ins.adsbygoogle`, `div.wp-block-spacer`, iframes, the TOC div. Prepend all `p` siblings before the first qualifying h3 to position 1 `job_description` (a post's first paragraph may already be position 1's description; no post-level intro exists). Specs ul discriminator: the first `ul.wp-block-list` after the h3 that contains an `li` matching `/^(eligibility|category|location|type|job type)\s*:/i`; else specs is null, which is valid, not an error. Zero-position posts are still marked processed with `position_count` 0, `needs_review_count` 0, `parse_notes` `zero_positions: no qualifying h3 segments`, so they never re-parse.

Per position, extract:

- `company`: post h1 pattern `/Remote\s+Jobs?\s+at\s+(.+?)(?:\s*[–—-]\s*.*|\s+\d+\s*Positions?.*)?$/i`, capture group 1, trim, e.g. `Remote Virtual Assistant at ...` falls out of this pattern without a count and still parses. Cross-check against the ATS tenant slug on confident links. No intro-paragraph fallback: no post-level intro paragraph exists and a How to Apply intro was observed containing stale text from another post. If nothing parses, leave blank with `needs_review` confidence (see required-field rule in section 5). Phase 1 captures ALL positions regardless of fit; no fit filtering.
- `position_title`: heading text verbatim casing, strip trailing colon.
- Sections: `Specifications` ul gives `remote_status` (Full Time/Remote tags), `eligibility_notes` (the `Eligibility:` li verbatim, blank if absent), `category` (the `Category:` li tag text), salary goes to `notes` only. Section headings are matched on stems, never exact strings: description stems cover `description|job purpose|key responsibilities`; qualifications stems cover `qualif|require|ideal|nice to have|prefer|about you|what you'll own|what you will do|what success looks like`; offer/benefit stems ending the qualifications block cover `offer|benefit|compensation|perks|working at|you'll gain`. Negative rule: an `li` starting with `/^(required|minimum|education|qualification)/i` always goes to requirements, never eligibility. Skip `Job Alerts:` li items everywhere (WhatsApp group link). Some posts have no specs block at all; then specs fields are null (see section 5 for how each field records this), not an error. Some specs uls have no guarding h4; anchor on the discriminator rule above.
- `remote_status` enum: `remote | hybrid | onsite | unclear`, default `unclear` (unclear kept when specs are absent AND no downgrade sentence matches). Downgrade only when a sentence matches `/(work|role|position|job).{0,40}(hybrid|on-site|onsite|in-office|in office|return to office)/i` or the reverse order; `hybrid` near `product|cloud|deployment|go-to-market` never downgrades. Record the triggering sentence in `notes` on any downgrade. Cross-check covers both description and requirements text.
- `deadline`: the `Deadline:` line. Parse attempts in order: `Date.parse`, explicit `31st December 2025`, `Dec 31, 2025`, `DD/MM/YYYY`, `MM/DD/YYYY` (Lagos disambiguation: DD-first when ambiguous); success stores ISO `YYYY-MM-DD`, failure stores literal `Not Specified`. A past date is kept and `deadline_passed` is appended to `notes`.
- `apply_link`: from `div.wp-block-button > a.wp-block-button__link[href^="http"]` buttons whose text starts with `APPLY HERE` (excludes TOC `#` and `#bottom-of-page` jump links). Shared normalization on both sides: entity-decode, strip leading `APPLY HERE\s*:?\s*` (button side only), strip trailing colon, Unicode NFKC, lowercase, remove `[^\p{L}\p{N}\s]`, collapse whitespace. `high` confidence requires ALL of: normalized title match, 1:1 title-to-URL mapping (duplicate URLs across two titles fail both), tenant check (ordered host table lives in the parse Code node with a version comment, v1 listed under `ats_vendor`: `tenant = applyHostname.split('.')[0]` fails unless tenant and alnum-only company share a 5-plus-char token or one contains the other; form hosts `docs.google.com, forms.gle, forms.office.com, typeform.com, jotform.com, airtable.com` skip the tenant check but still need the title match), host on the table, and clean utm (`utm_source` absent or in `{jobsregion, jobs-region, <company-alnum>}`, else fail with reason `foreign_utm`). Anything else: blank link, `needs_review`, reason in `notes`. Orphan buttons (no matching section) are counted only, in Processed Posts `parse_notes` as `orphan_buttons:N titles=[...]`; never create position rows. Dangling positions (no button) get blank link, `needs_review`, reason `no APPLY HERE button found`. This rule exists because a live post once pointed an APPLY HERE button at an unrelated company's Oracle HCM listing.
- `ats_vendor` ordered host mapping: `jobs.ashbyhq.com` to ashby, `job-boards.greenhouse.io` / `boards.greenhouse.io` / `*.greenhouse.io` to greenhouse, `jobs.lever.co` to lever, `*.myworkdayjobs.com` to workday, `*.oraclecloud.com` to oracle-hcm, `*.taleo.net` to taleo, `*.icims.com` to icims, `*.workable.com` to workable, `*.smartrecruiters.com` to smartrecruiters, `*.bamboohr.com` to bamboohr, first-party `canonical.com/careers` to first-party, form hosts above to other, anything else to other. Blank link stores empty string, never a literal.

## 5. Sheet schemas (exact)

All tabs have row 1 as header, plain text, exact spelling, order matters. Implementer never edits schema; if headers mismatch, fail the run before any write and log the mismatch in `claude.md`.

Positions (16 columns):
`id, date_scraped, source_post_url, company, position_title, remote_status, eligibility_notes, category, deadline, job_description, requirements, apply_link, ats_vendor, apply_link_confidence, status, notes`

Processed Posts (7 columns):
`post_url, post_title, date_first_scraped, last_checked, position_count, needs_review_count, parse_notes`

Settings (3 columns, 22 keys as seeded):
`key, value, description` with keys: `source_url, workflow_name, trigger_schedule, timezone, max_pages_first_run, max_pages_daily_run, pagination_method, http_timeout_s, max_retries, user_agent, n8n_version, backlog_complete, last_run, last_run_status, new_positions_last_run, new_posts_last_run, posts_failed_last_run, duplicates_skipped_last_run, posts_flagged_for_review_last_run, discovery_stop_reason, total_positions_all_time, total_posts_processed`

Rules:
- `id` = `sha256(norm_url + '|' + norm_title)` first 16 hex chars, where `norm_url` is the normalized post URL (trim, lowercase host only, strip fragment + trailing slash, keep query) and `norm_title` is the shared normalization applied to the position title. Duplicate titles within one post: append ` #N` (N = 2, 3, ...) to the title used for the hash and to `position_title` display.
- `status` is `new` for every Phase 1 row. `apply_link_confidence` is `high` or `needs_review`.
- `company` or `apply_link` blank is allowed only when `apply_link_confidence` is `needs_review` (post-condition check in the parse node).
- `remote_status` is never blank: absent specs yields `unclear`.
- `ats_vendor` on blank link is empty string.
- `notes` join order: downgrade sentence, salary, `deadline_passed`, apply-link failure reason. Truncate at 45k chars total per row.
- `post_title` comes from the post h1 (same source as `company`); `position_count` = rows created for that post; `needs_review_count` = rows for that post with `needs_review`.
- Settings `last_run` format: Lagos wall time `YYYY-MM-DD HH:mm:ss Africa/Lagos`. `last_run_status` truth table: `success` = run completed with at least one post parsed and no discovery block; `partial` = some posts failed/quarantined but run completed; `failed` = discovery blocked, header mismatch, or zero positions parsed from a non-empty fetch list.

## 6. Settings update

After every run (including empty-list runs), update via the Settings tab: `last_run`, `last_run_status`, `new_positions_last_run`, `new_posts_last_run`, `posts_failed_last_run`, `duplicates_skipped_last_run`, `posts_flagged_for_review_last_run`, `discovery_stop_reason`, `total_positions_all_time` and `total_posts_processed` (running totals, read-then-add, never reset), and `backlog_complete` (only set `true` on a clean first-run per section 2).

## 7. Node topology (16 nodes, in order)

1. `Daily 06:00` - scheduleTrigger v1.2, cron `0 6 * * *`, timezone `Africa/Lagos`. Manual-run name for testing: trigger manually in n8n and record execution id.
2. `Read Settings` - googleSheets v4.7 read, tab Settings.
3. `Read Processed Posts` - googleSheets v4.7 read, tab `Processed Posts`, before discovery, `alwaysOutputData` so empty sheet still propagates; fail the run before any write if unreadable.
4. `Read Config` - code v2 `runOnceForAllItems`: parse Settings, compute `isFirstRun` (Processed Posts empty OR `backlog_complete` != `true`), `maxPages` 10/2, build page URL list, build normalized `existingUrls` set from `post_url`.
5. `Discovery Loop` - splitInBatches v3, batchSize 1, over page URLs.
6. `Fetch Listing Page N` - httpRequest v4.5 GET, exact UA literal, timeout from Settings, `responseFormat: text`, `neverError: true`, maxRedirects 5, retry per section 3.
7. `Extract Post Links` - code v2: selector + normalize + dedupe per section 2.5; emits zero items on 404/zero links to stop the loop (stop condition), otherwise emits the page's new post URLs.
8. `Filter New Posts` - code v2: drop URLs in `existingUrls`; `duplicates_skipped` counts the drops.
9. `Fetch Loop` - splitInBatches v3, batchSize 1, over new post URLs.
10. `Fetch Post Detail` - httpRequest v4.5 GET per post URL, same UA/timeout/redirects/retry rules; partial failure must not kill the run (continue with error captured).
11. `Parse Positions` - code v2 `runOnceForAllItems`: full parse per section 4, emits one item per position plus one processed-post record.
12. `Append Positions` - googleSheets v4.7 append, tab Positions, 16 columns, `status=new`.
13. `Append Processed Post` - googleSheets v4.7 append, tab `Processed Posts`, 7 columns.
14. `Aggregate Stats` - code v2 `runOnceForAllItems`, `alwaysOutputData`: counts from this run, `last_run` Lagos wall time, `last_run_status` truth table, running totals.
15. `Update Settings` - googleSheets v4.7 update, tab Settings, `executeOnce` so it runs once regardless of item count, matching on `key`.
16. `Log Complete` - code v2: emits a one-line run summary (rows appended, posts processed, needs_review count, stop reason) for the execution log.

Empty-list path: if zero new posts, nodes 5-13 no-op and 14-16 still run with zeros (never skip Settings update). No `alwaysOutputData` on fetch nodes except where explicitly noted; downstream write nodes must not run on empty input.

## 8. Acceptance checklist (tester verifies each line)

- [ ] First run scans 10 pages to a 404/zero-links stop; `backlog_complete=true` set only on that clean completion. Daily-style run scans 2 pages.
- [ ] Sheet headers match section 5 exactly, or the run fails before any write.
- [ ] Re-run appends zero duplicate `id`s; already-processed `post_url`s are skipped before fetch.
- [ ] A multi-position post yields one Positions row per position; orphan buttons produce no rows (counted in `parse_notes` only).
- [ ] No submit/apply node, no score field, no category-based dropping; every Phase 1 row has `status=new`.
- [ ] `remote_status` is never blank on any row; absent Specifications yields `unclear`.
- [ ] No row has a jobsregion.com `apply_link` host. Low-confidence or foreign-tenant links yield blank `apply_link` + `needs_review` + reason in `notes`. Blank `ats_vendor` is empty string.
- [ ] Settings updated with Lagos-wall-time `last_run`, truth-table `last_run_status`, all counts, `discovery_stop_reason`, running totals.
- [ ] HTTP 404 stops discovery; 5xx/network retried per table; quarantine after 3 consecutive failures; redirects capped at 5.
- [ ] Report back in `claude.md`: pagination approach that worked, positions on first run, `needs_review` count, and any structural surprises.

## Open questions (non-blocking unless noted)

- Fuzzy title-match threshold beyond normalized exact match: implementer proposes, architect approves; until then normalized-exact only.
- AJAX/headless fallback trigger condition if `/page/N/` ever breaks (not in Phase 1 scope; record only).
- `n8n_version` Settings value: written by workflow each run from the instance version; seed blank.
