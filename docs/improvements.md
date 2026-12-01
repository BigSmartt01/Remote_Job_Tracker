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

### Draft formatting in Google Docs
Phase 3 inserts plain text into a native Doc, so headings, bold and bullets are lost. A later pass can run Docs API batchUpdate over the created document to apply heading styles, bold the name and section titles, and convert hyphen bullets to real list items. Same node, more actions.

### Approval to folder movement
`approval_status` is written by hand in the Applications tab and nothing reacts to it yet. The next tail reads approved rows, moves the application folder from `01_Drafted` to `02_Approved`, flips `submission_status` to `ready_to_submit`, and does the same for rejected rows into an archive folder.

### Processed Posts deduplication
`Append Processed Post` runs once per parsed position rather than once per post, so Processed Posts carries duplicate post_url rows (EthicPath three times, Puffy five times at last check). Fix is a single post-level branch after the post is parsed.

### Settings last_run_status mismatch
`Update Settings` writes `last_run_status=failed` even on runs that finish cleanly, which makes the settings tab lie about the last execution. Compare the written value against the execution result and fix the source of truth in `Aggregate Stats`.

### Sheets read quota pressure
The workflow now performs around fourteen sheet reads per run and several Gmail reads, on a 60 reads per minute quota. Retries with 20s waits are on every read node. If 429s persist, the real fix is collapsing the repeated Positions reads into one read passed through the graph, plus a dedicated sending inbox on its own quota.

### Reply detection limits
Match Replies pairs an inbox address against Outreach contact_email. A reply that comes from a different address in the same company, or a thread where the contact forwards internally, will not match. The follow-up cadence keeps running on those rows until the mismatch is handled by hand.

### CRM and WhatsApp handoffs are stubs
Reply CRM Handoff and Reply WhatsApp Alert emit a pending payload only. They need a Twenty API key plus base URL and a WhatsApp Cloud API sender before they do anything real.
