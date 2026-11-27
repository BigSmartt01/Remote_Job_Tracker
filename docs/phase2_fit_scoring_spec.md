# Phase 2 — Fit scoring build spec (verified live, execution 18)

## Goal

For every row in the `Positions` tab with `status = "new"`, fill in `fit_score` (0-100) and `fit_category` (`pursue`, `review`, or `drop`), so Ayodele can sort by it instead of reading every row. Verified live 2026-11-27: manual run scored 5 golden rows, split pursue 2 / review 0 / drop 3, all four `fit_*` Settings counters written.

## Why this isn't a keyword filter

"Deep sales" or "deep marketing" aren't single keywords, and "engineering-adaptable" is a judgment call about how much new, unfamiliar tooling a role would actually require. A rules-only filter will misfire constantly. One model call per batch instead of regex matching.

## Profile summary embedded in the scoring prompt

- Embedded Systems and IoT Engineer at an energy company, background in electrical/embedded systems and PCB design, B.Eng. Biomedical Engineering
- Comfortable with Python, general technical/engineering reasoning, picking up new tools quickly with AI assistance, not interested in mastering a deep unfamiliar stack from scratch
- Certifications: IoT (Cisco), English proficiency and soft-skills/communication certs, Anthropic AI Fluency and Agent Skills certs
- Wants: AI data/model evaluation and RLHF-style gig work, QA/test engineering, technical support, technical documentation, technical operations in energy/climate tech, bounded remote contract engineering
- Explicitly does not want: deep sales/business development, deep marketing/growth, deep specialist software engineering roles requiring years in a stack he doesn't have (deep Go, deep K8s/cloud infra ownership)

## Node design (as built, 14 nodes)

1. **Fit Gate** (code): reads Settings `fit_enabled`, `fit_model`, `fit_max_per_run`. Fail-closed: anything missing or not `TRUE` sets `fit_blocked` and the run skips scoring without touching rows.
2. **Fit Enabled?** (if): true goes to `Read Unscored`, false goes to `Fit Stats` so stats still refresh.
3. **Read Unscored** (Sheets read, filter `status=new`, `alwaysOutputData: true`): the flag matters, without it an empty result stalls the tail and stats go stale.
4. **Fit Batch** (code): drops already-scored and override rows, caps to `fit_max_per_run`, emits exactly one item with boolean `has_batch` plus the clipped batch array.
5. **Has Batch?** (if, boolean equals true): true goes to `Score Loop`, false goes to `Fit Stats`.
6. **Score Loop** (splitInBatches, batchSize 1) -> **Score Position** -> **Validate Fit** -> **Pace Fit** (3s wait) -> back to `Score Loop`.
7. **Score Position** (Anthropic text message, `claude-haiku-4-5`, temp 0, maxTokens 2000): user content is `=Score these positions, JSON array only: {{ JSON.stringify($json.batch) }}`. The `JSON.stringify` matters: bare `{{ $json.batch }}` stringifies to `[object Object]` and the model scores nothing. System prompt is the profile summary plus band rules plus hard drops plus a requirement to echo the same `id` per item.
8. **Validate Fit** (code): extracts the text part from the Anthropic `content` block shape (`[{thinking}, {text}]`), strips fences, `JSON.parse`, joins back to the batch map by `id` only (model cannot invent or drop rows), clamps score 0-100, recomputes the band when the category is invalid. Rows that fail to parse are marked `review` with a `parse_failed` note, never silently dropped, never mistaken for a real drop.
9. **Fit Rows** (code): collects validated rows from run statics, emits them as items (or one `_noop` item when empty).
10. **Write Fit Back** (Sheets update, matching on `id`): writes `fit_score`, `fit_category`, sets `status=scored`, appends `fit: <cat> <score> - <reason>` to `notes`.
11. **Fit Stats** (code) -> **Update Fit Stats** (Sheets update, no `executeOnce`) -> **Log Fit** (one line summary). `Update Fit Stats` must not use `executeOnce`: with it, only `fit_scored_last_run` was written and the other three counters stayed stale (found live, fixed, verified in execution 18).

Expected model output shape per item: `{"id": "<same id>", "fit_score": <0-100 integer>, "fit_category": "pursue" | "review" | "drop", "reasoning": "<one short sentence>"}`.

## Band rules and hard drops

Score 0-39 drop, 40-69 review, 70-100 pursue. Hard drop (category forced to drop no matter the score): primary function is deep sales or deep marketing; explicit hybrid, onsite, or in-office requirement confirmed in body text; commission-only or pay-to-apply marker. Remote with EMEA-inclusive wording is viable, never a hard drop.

## Settings keys

Read: `fit_enabled`, `fit_model`, `fit_max_per_run`. Written each run: `fit_scored_last_run`, `fit_pursue_last_run`, `fit_review_last_run`, `fit_drop_last_run`.

## Rate limiting

Pace calls the same way the scraper paces post fetches (3s wait per loop turn), both to respect the API rate limits and to keep cost predictable.

## Golden test rows

Five rows in `Positions` (`gold-qa-manual`, `gold-rlhf`, `gold-sales`, `gold-onsite`, `gold-go`). Reset them to `status=new` with empty `fit_score` before a test run; a run consumes them (status moves to scored). Expected verdicts: QA manual and RLHF annotator pursue (88, 94), sales, onsite, and Go/K8s drop (5, 20, 10).

## Out of scope for Phase 2

CV/cover letter drafting, submission of any kind. Those are Phase 3 and Phase 4.

## Known limitation

Phase 1 discovery still fails from the Contabo IP (HTTP 502 on every listing GET), so no real scraped rows feed the tail yet; scoring is proven on golden rows only. The scrape and fit sections are independent: the 502 fails the scrape stats but the fit tail still runs on whatever `status=new` rows exist. Model note: no Gemini credential exists on the instance, so scoring runs on `claude-haiku-4-5`; its judgment on the five golden rows matched the expected split exactly.
