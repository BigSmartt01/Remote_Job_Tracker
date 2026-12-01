# docs/node_groups.md

## Canvas groups for Remote Job Tracker

Node groups do not survive a workflow re-import (confirmed empirically on the Scholarship Tracker, 2026-11-19). Re-apply the groups below after every re-import using the n8n MCP `update_workflow` tool with a single `setNodeGroups` operation. `setNodeGroups` replaces the entire group set in one call, it is not additive. Always pass all groups together in one call, never one at a time.

Current groups on the live workflow (verified 2026-12-01, 94 nodes, 8 groups):

- **Config read**: Read Settings, Read Processed Posts, Read Config. Reads Settings keys and already processed post URLs, then builds the page list.
- **Positions write**: Position Rows Only, Append Positions. Appends one Positions row per parsed position.
- **Run stats**: Aggregate Stats, Update Settings, Log Complete. Computes run counts and status, writes Settings, logs a one line summary.
- **Fit scoring**: Fit Gate, Fit Enabled?, Read Unscored, Fit Batch, Has Batch?, Score Loop, Score Position, Validate Fit, Pace Fit, Fit Rows, Write Fit Back, Fit Stats, Update Fit Stats, Log Fit. Scores new positions with the model and writes fit verdicts back.
- **Drafting**: Read Pursue Positions, Draft Queue, Draft Loop, Draft Prompt, Draft Documents, Parse Draft, Create App Folder, Create CV Doc, Write CV Text, Create Cover Letter Doc, Write Cover Letter Text, Record Application, Mark Position Drafted, Draft Stats, Update Draft Settings, Notify Gate, Notify Draft Ready. Drafts a CV and cover letter per pursue position, files them in Drive, and queues them in the Applications tab.
- **Approval and expiry**: Read Approved, Approval Gate, Approval Loop, Move App Folder, Rename CV, Rename Cover Letter, Mark Approved Row, Read Expiring, Expiry Gate, Mark Expired. Moves approved folders to 02_Approved and sweeps past deadline rows to expired.
- **Reminders and replies**: Read Reminder Candidates, Reminder Gate, Reminder Loop, Build Reminder, Send Gmail Reminder, Mark Reminded, Check Inbox Replies, Match Replies, Record Reply Full, Mark Replied, Reply CRM Handoff, Reply WhatsApp Alert. Sends deadline reminders, then scans the inbox for replies, marks them replied, and stages the CRM and WhatsApp handoff stubs.
- **Outreach**: Read Outreach Candidates, Read Outreach Positions, Outreach Gate, Outreach Loop, Build Outreach Prompt, Draft Outreach Email, Parse Outreach Email, Record Outreach, Mark Outreach Drafted, Read Outreach Approved, Send Gate, Send Loop, Send First Touch, Mark Outreach Sent, Read Due Followups, Followup Gate, Followup Loop, Send Followup, Mark Followup. Drafts first touch emails, sends when enabled, and runs the follow-up cadence.

Constraint reminder (from the Scholarship Tracker): each group must be a strict single-entry, single-exit chain. This graph has a real loop (discovery pagination and the fetch loop), so broader "whole phase" groupings will be rejected by n8n. Check the actual connections before proposing a grouping.
