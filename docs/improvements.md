# Improvements

## Phase 1 backlog (known, deferred)

### Quit-handle and scam post filtering
jobsregion.com carries close-filtered or fake commission postings inside the remote-job category. A lightweight blocklist pass on company + title text before the detail fetch would save fetch cost. Deferred until Phase 1 is live and the real mix is visible; do not guess at patterns without samples.

### Update-on-change for positions
Phase 1 appends once per position and never re-checks a processed post (mirrors how the Scholarship Tracker added update-on-change in its own Phase 2, not Phase 1). If a role's deadline moves or a position closes, the row goes stale. A later spec can re-read `Processed Posts.last_checked` and re-parse posts past a threshold, updating `deadline`/`status` only, in the exact-URL layer rather than through a fresh append.

### Apply-link confidence tuning
The tenant check uses a 5-plus-char token overlap between the ATS tenant slug and the alnum-only company name. If live data shows false `needs_review` on legitimate first-party career pages, widen the host table in the parse Code node (it carries a version comment for exactly this) rather than weakening the title match.

### Reminders and deadline alerting
No reminder pass exists yet. A small scheduled read of `Positions.deadline` with an email at fixed lead times (e.g. 14/7/1 days) is the natural next build once deadlines prove reliable, and it should reuse the same Lagos date math as the parse node.

### CV / cover-letter drafting
Per-position drafting from `templates/` and `personalDetails/` is a Phase 2+ item, gated on the draft-and-approve trust model in `AGENTS.md`. Nothing in Phase 1 writes documents.
