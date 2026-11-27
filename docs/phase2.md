# docs/phase2.md — Phase 2 fit scoring (verified live)

## What it does

Each run ends with a fit scoring pass over the `Positions` tab. Rows with
`status=new` get one model call (claude-haiku-4-5), then `fit_score`
(0-100), `fit_category` (pursue/review/drop) and a one sentence reason are
written back to the same row, and `status` moves to `scored`. Nothing is
filtered silently: rows the model cannot score land in `review` with a
`parse_failed` note.

Judged against: Embedded Systems and IoT engineer at an energy company,
B.Eng Biomedical Engineering, PCB design, Python, fast tool pickup with AI
help. Pursue: AI data and model evaluation and RLHF gig work, QA and test
engineering, hardware and IoT support, technical documentation, technical
operations in energy and climate tech, bounded remote contract engineering.
Drop outright: deep sales, deep business development, deep marketing and
growth, deep specialist software engineering needing years in a stack he
does not have (deep Go, deep K8s and cloud infra ownership).

Live workflow: `Remote Job Tracker` on Contabo (`47ea3OCpKhAQF2V7`),
inactive, 33 nodes, timezone `Africa/Lagos`. The fit tail is 14 nodes:
`Fit Gate`, `Fit Enabled?`, `Read Unscored`, `Fit Batch`, `Has Batch?`,
`Score Loop`, `Score Position`, `Validate Fit`, `Pace Fit`, `Fit Rows`,
`Write Fit Back`, `Fit Stats`, `Update Fit Stats`, `Log Fit`.

## Node graph (verified in execution 18)

`Log Complete -> Fit Gate -> Fit Enabled?`
- true -> `Read Unscored -> Fit Batch -> Has Batch?`
- false -> `Fit Stats` (stats still written, no scoring)

`Has Batch?`
- true -> `Score Loop` (batchSize 1) -> `Score Position -> Validate Fit ->
  Pace Fit (3s)` back to `Score Loop`
- false -> `Fit Stats` (empty or blocked input still updates stats)

`Score Loop` done -> `Fit Rows` (collects validated rows from run statics)
-> `Write Fit Back` (Sheet update matching on `id`: `fit_score`,
`fit_category`, `status=scored`, notes appended with `fit: <cat> <score> -
<reason>`) -> `Fit Stats` (emits 4 `fit_*` rows) -> `Update Fit Stats`
(Settings update) -> `Log Fit` (one line summary).

Two flags matter. `Read Unscored` has `alwaysOutputData: true` so the empty
case still flows into `Fit Batch` and refreshes stats instead of stalling
the tail. `Update Fit Stats` has no `executeOnce`, so all four counters are
written. An earlier revision had `executeOnce: true` there, which wrote
only `fit_scored_last_run` and left the other three stale.

## Settings keys

Read: `fit_enabled` (must be `TRUE`, else the tail is skipped and stats
record the block), `fit_model` (currently `claude-haiku-4-5`),
`fit_max_per_run` (25). Written each run: `fit_scored_last_run`,
`fit_pursue_last_run`, `fit_review_last_run`, `fit_drop_last_run`.

## Band rules and hard drops

Score 0-39 drop, 40-69 review, 70-100 pursue. The band is recomputed from
the score when the model returns a category outside the three allowed
values. Hard drop (category forced to drop no matter the score): primary
function is deep sales or deep marketing; explicit hybrid, onsite, or
in-office requirement confirmed in body text; commission-only or
pay-to-apply marker. Remote with EMEA-inclusive wording is viable, never a
hard drop.

Failure behavior: missing settings or `fit_enabled` not true returns
`fit_blocked` and the run skips scoring without touching rows. Unparseable
model output goes to `review` with a `parse_failed` note and counts in
`fit_review_last_run`. Only ids present in the batch map are accepted, so
the model cannot invent or drop rows silently. `Validate Fit` reads the
Anthropic `content` block shape (`[{thinking}, {text}]`) by extracting the
text part before parsing.

## Live test evidence

Five golden rows in `Positions` (`gold-qa-manual`, `gold-rlhf`,
`gold-sales`, `gold-onsite`, `gold-go`), all reset to `status=new` with
empty fit columns, then manual run execution 18. Result `success`.

Sheet after run, `Positions!O2:R6`:
- gold-qa-manual: scored, `fit: pursue 88 - Matches QA, hardware testing,
  and clear reporting strengths with remote eligibility.`, 88, pursue
- gold-rlhf: scored, `fit: pursue 94 - Directly matches AI model evaluation
  interests and English skills with EMEA remote eligibility.`, 94, pursue
- gold-sales: scored, `fit: drop 5 - Primary function is deep enterprise
  sales with a quota.`, 5, drop
- gold-onsite: scored, `fit: drop 20 - Explicit on-site office requirement
  makes it ineligible despite hardware support fit.`, 20, drop
- gold-go: scored, `fit: drop 10 - Requires deep Go and Kubernetes ownership
  he does not have.`, 10, drop

`Settings!A28:B31`: 5, 2, 0, 3. Split: scored 5, pursue 2, review 0,
drop 3. `Log Fit` read `enabled=true scored=5 pursue=2 review=0 drop=3
blocked=none`.

Golden rows are consumed by a run (status moves to scored), so re-running
needs the rows reset to `status=new` with empty `fit_score` first. An empty
run scores nothing and still refreshes the four `fit_*` counters to zero.

## Repo files

- `workflows/Remote Job Tracker.json`: live export, 33 nodes, includes
  both fixes above (`Read Unscored` alwaysOutputData, `Update Fit Stats`
  without executeOnce).
- `workflows/remote_job_tracker.sdk.ts`: source, fit tail consts
  (`fitGateCode`, `fitBatchCode`, `validateFitCode`, `fitStatsCode`,
  `fitRowsCode`) match the live code; `Score Position` uses
  `JSON.stringify($json.batch)`, maxTokens 2000, full profile system
  prompt with id echo requirement.

## Known limitation

Phase 1 discovery still fails from the Contabo IP: every listing GET returns
HTTP 502 (`discovery_stop_reason` = `listing_error page 1 status 502`,
`last_run_status=failed`). No real scraped rows feed the tail yet, so
scoring is proven on golden rows only. The scrape section and the fit
section are independent: the 502 fails the scrape stats but the fit tail
still runs on whatever `status=new` rows exist. When discovery works again
(or rows are seeded another way), the same tail scores them.

Model note: the spec suggested trying a free tier Gemini model first, but no
Gemini credential exists on the instance, so scoring runs on
`claude-haiku-4-5`. Its judgment on the five golden rows matched the
expected split exactly, including both hard drops and the deep Go drop.
