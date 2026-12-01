# Stage 5: review gate and first-touch dispatch

Built 2026-12-01. Live in workflow `Remote Job Tracker`, group "Outreach".

## What it does

For every approved application, the workflow writes a short first-touch email to the hiring team, grounded in the actual posting text and the candidate profile. The email lands in the `Outreach` tab as `pending`. Nothing is sent until the row is set to `approved` and sending is switched on in Settings.

Then, once sending is on, approved rows go out, get a follow-up date, and follow-ups fire on that cadence until the reply flag is set or the stage cap is reached.

## Chains

Drafting: `Read Outreach Candidates` (approved Applications) then `Read Outreach Positions` (posting text) then `Outreach Gate` then `Outreach Loop` then `Build Outreach Prompt` then `Draft Outreach Email` then `Parse Outreach Email` then `Record Outreach` then `Mark Outreach Drafted`.

Dispatch: `Read Outreach Approved` then `Send Gate` then `Send Loop` then `Send First Touch` then `Mark Outreach Sent`.

Follow-up: `Read Due Followups` then `Followup Gate` then `Followup Loop` then `Send Followup` then `Mark Followup`.

## Two gates

`outreach_enabled` controls drafting. `outreach_send_enabled` controls sending and is seeded as `FALSE`. Nothing leaves the account until that cell reads `TRUE`. That is deliberate: an outbound send is the one action here that cannot be undone.

A row also has to be `approval_status = approved` and carry a contact email. Rows without one are skipped rather than guessed at.

## Contact discovery

The workflow has no address book. `Parse Outreach Email` scans the posting text and requirements for an email address. If it finds one, `contact_source` reads `posting_text`. If not, `contact_email` stays blank, `contact_source` reads `missing`, and `Send Gate` refuses the row. You fill the address in yourself when the posting gives a name or a pattern you trust.

Guessing `careers@company.com` is not done anywhere in this chain. A wrong address is a wasted send and a bad first impression.

## Email rules

Under 150 words. Names the exact role and company in the first line. One concrete proof point from the profile that maps to a stated need. One clear question about the process. Signed with name, phone and email. British spelling, no em dashes, no exclamation marks, and the same banned word list as the CV drafting. No invented facts, metrics, tools or contact names. No `Dear Hiring Manager` placeholder: if there is no name, the email opens with a plain line.

Subject under nine words, output as JSON alongside the body.

## Follow-up cadence

`outreach_followup_days` (default 4) sets the gap between touches. `outreach_max_followups` (default 2) caps the sequence, so the default run is first touch, plus four days, plus eight days, then stop. Each follow-up is short, references the original role, and closes with the same signature. The subject is `Re: <original subject>`.

`followup_stage` and `followup_due` on the row are what stop the daily cron from double sending: a follow-up only fires when `followup_due` is today or earlier and the stage is under the cap.

## Sheet contract

`Outreach` tab, 19 columns: `outreach_id, date_created, application_id, position_id, company, position_title, contact_name, contact_email, contact_source, subject, body, approval_status, approved_at, sent_at, send_status, followup_stage, followup_due, reply_status, last_updated`

`Applications.outreach_status`: blank until an email is drafted, then `drafted`.

Settings keys: `outreach_enabled`, `outreach_model`, `outreach_max_per_run`, `outreach_send_enabled`, `outreach_sender_email`, `outreach_followup_days`, `outreach_max_followups`, `outreach_last_run`, `outreach_drafted_last_run`, `outreach_sent_last_run`

## Not built yet

- Reply detection. `reply_status` exists and the follow-up gate already respects it, but nothing populates it. The next increment is a Gmail search per sent address, then setting `reply_status = replied` and stopping the cadence.
- CRM and WhatsApp handoff on reply. Both need credentials that do not exist on this instance yet: a Twenty CRM API key and a WhatsApp Cloud API sender. Once they exist, the reply branch writes a CRM record and sends one WhatsApp alert.
- Threading. Follow-ups go out as new messages with a `Re:` subject rather than true replies in the original thread. Gmail threading usually groups them anyway, but an explicit `threadId` would be cleaner.

## Deliberate trade

Drafting hangs off the approval chain, which runs after `Log Complete`. A run that dies before that point skips outreach drafting for the day. Anchoring earlier would break the single exit rule of the Config read node group.
