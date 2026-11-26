# Phase 1 — Scraper spec

## Goal

Populate the "Positions" tab of the "Remote Job Tracker" Google Sheet with one row per open position scraped from jobsregion.com's remote-job category, run on a daily schedule, without duplicate rows across runs.

## Source

https://www.jobsregion.com/category/job/remote-job/

## Trigger

Daily, n8n Cron node. Time: 06:00 WAT Africa/Lagos (`0 6 * * *`), recorded in the Settings tab; Ayodele can change it later.

## Step 1 — Discover post URLs, with pagination

The category page lists posts. Pagination was verified live 2026-11-21: the site runs tagDiv Newspaper 12.7.5 (loop block `tdi_98`), and plain HTTP GET over `/category/job/remote-job/page/N/` returns distinct posts for N = 1..10 (page 10 holds 1 post, page 11 is 404). So the primary method is plain HTTP pagination, no JS rendering needed. AJAX fallback (only if `/page/N/` ever breaks): POST to `/wp-admin/admin-ajax.php` with the `tdi_98` block atts scraped fresh plus the rotating page nonce. Headless browser only as a last resort.

Pull post URLs going back far enough to cover a reasonable backlog on first run (suggest: as many "Load more" clicks as the site allows, or a sane cap like 10 pages, whichever is less). On subsequent daily runs only the first page or two needs checking, since new posts appear at the top.

## Step 2 — Dedupe against Processed Posts tab

Before fetching a post's detail page, check it against the `Processed Posts` tab (`post_url` column). Skip posts already there. This keeps the daily run cheap: only new posts get fully parsed. (Re-checking existing posts for position changes is a later phase, not Phase 1, mirrors how the Scholarship Tracker added update-on-change in its own Phase 2, not Phase 1.)

## Step 3 — Parse each new post's detail page

Each post page can contain one or many positions. For each position found on the page, extract:

- `company`: from the post title pattern ("Remote Job at <Company> – N Positions", singular/plural/nonstandard variants). No intro-paragraph fallback: verified 2026-11-21 that no post-level intro paragraph exists and a How to Apply intro contained stale text from another post. If nothing parses, leave blank with a `needs_review` reason rather than guessing.
- `position_title`: from each `###`-level heading inside the content (these also appear in the page's own table of contents)
- `job_description`: the position's "Description" section text
- `requirements`: the position's "Qualifications and Requirements" section text
- `remote_status`: read from the "Specifications" block under each position (look for Full Time/Remote tags) and cross-check against the description text for any mention of hybrid, onsite, or in-office, don't trust the category alone
- `eligibility_notes`: capture anything about country/timezone/residency restriction verbatim (e.g. "Required residency within EMEA time zones"); don't auto-exclude on this, just record it
- `category`: from the Specifications block's Category tag
- `deadline`: from the "Deadline: ..." line near the bottom of the post; often "Not Specified"
- `apply_link`: from the "How to Apply" section's "APPLY HERE: <position title>" links. Match each link to its position by title text. If no confident match exists (title text doesn't line up, or a link's destination company doesn't match the post's company), leave `apply_link` blank and set `apply_link_confidence` to "needs_review" rather than guessing. This matters: a mismatched apply link (pointing to a totally unrelated company) was found live on the site during spec research.
- `ats_vendor`: derive from the apply link's domain (e.g. `jobs.ashbyhq.com` -> "Ashby")

## Step 4 — Write to the Sheet

Append one row per position to the `Positions` tab with columns: `id, date_scraped, source_post_url, company, position_title, remote_status, eligibility_notes, category, deadline, job_description, requirements, apply_link, ats_vendor, apply_link_confidence, status, notes`. Generate `id` as a stable hash of `source_post_url + position_title` so re-runs don't collide. Set `status` to `"new"` for every freshly added row.

Then append the post's URL to `Processed Posts` with `date_first_scraped`, `position_count` (number of positions found on it), and `last_checked`.

## Step 5 — Update Settings

After each run, update the Settings tab's `last_run`, `last_run_status`, `new_positions_last_run`, and `posts_flagged_for_review_last_run` fields.

## Out of scope for Phase 1

Fit scoring, CV/cover letter generation, submission of any kind, update-on-change for previously-processed posts. These are later phases.

## When this is implemented

Report back in `claude.md`: which pagination approach worked, how many positions came through on first run, how many got flagged `needs_review` for apply-link mismatches, and anything about the site's structure that surprised you.
