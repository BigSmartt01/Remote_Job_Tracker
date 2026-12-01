# Phase 3: drafting and approval queue

Built 2026-12-01. Live in workflow `Remote Job Tracker`.

## What it does

Every run, after the fit tail finishes, the drafting tail takes positions already scored `pursue` that have no `draft_status` yet. For each one it asks the model for a tailored CV and cover letter, files both as Google Docs inside a per-application Drive folder, records a row in the `Applications` tab, and marks the position drafted. Approval stays manual: nothing is sent anywhere until a row in `Applications` reads `approved`.

The drafting run is capped by `draft_max_per_run` so a backlog never produces forty CVs in one night.

## Drive layout

```
Remote Job Tracker/
├── personalDetails/                 existing, identity documents and certificates
├── templates/
│   └── pastFormats/                 existing, prior CVs and cover letters
└── applications/                    created 2026-12-01
    ├── 00_Logs/
    ├── 01_Drafted/                  drafts waiting on approval
    ├── 02_Approved/                 approved, ready to send
    └── 03_Submitted/                sent, kept for reference
```

The two pre-existing folders keep their names because the Drive MCP cannot rename a folder. New material follows the numbered scheme from the governance skill.

Per application folder: `YYYY-MM-DD_company_slug_role_slug`

Per document title: `YYYY-MM-DD_RJT_company_slug_role_slug_CV_v1` and `YYYY-MM-DD_RJT_company_slug_role_slug_CoverLetter_v1`

Underscores only, no spaces, date first, `_v1` for the first revision, `_r2` onward for formal revisions of an approved document.

## Sheet contract

### Applications tab, new

`application_id, date_drafted, position_id, company, position_title, ats_vendor, apply_link, fit_score, draft_model, drive_folder_id, drive_folder_url, cv_doc_id, cv_doc_url, cover_letter_doc_id, cover_letter_doc_url, approval_status, approved_at, approval_notes, submission_status, submitted_at, last_updated`

`approval_status` values: `pending`, `approved`, `rejected`, `needs_edit`.
`submission_status` values: `not_ready`, `ready_to_submit`, `submitted`, `blocked`.
The workflow writes `pending` and `not_ready`. Ayodele owns the other transitions.

### Positions tab, new columns

- `draft_status`: blank until drafted, then `drafted`
- `application_id`: joins back to the Applications row

### Settings tab, new keys

`draft_enabled`, `draft_model`, `draft_max_per_run`, `draft_scored_last_run`, `draft_created_last_run`, `draft_failed_last_run`, `drive_root_folder_id`, `applications_folder_id`, `drafted_folder_id`, `approved_folder_id`, `submitted_folder_id`, `telegram_chat_id`, `draft_last_run`, `candidate_profile`

`candidate_profile` holds the master profile as plain text. It is the only permitted source of facts for a draft. Editing it changes every future draft, so treat it as the single source of truth for who Ayodele is on paper.

## Nodes, group "Drafting"

`Read Pursue Positions` reads Positions filtered to `fit_category = pursue`. `Draft Queue` reads Settings, drops anything already drafted, applies the cap, and builds the file and folder names plus the date. It also resets the per-run counters in workflow static data.

`Draft Loop` walks one application at a time. `Draft Prompt` builds the system and user messages. `Draft Documents` calls the Anthropic node with `draft_model`. `Parse Draft` pulls the JSON out of the reply, tolerating a bare object, a fenced block, or prose around it, and counts successes and failures.

`Create App Folder` makes the per-application folder under `01_Drafted`. `Create CV Doc` and `Create Cover Letter Doc` create the Google Docs, `Write CV Text` and `Write Cover Letter Text` insert the body. `Record Application` appends the Applications row. `Mark Position Drafted` sets `draft_status` and `application_id` on the Positions row.

`Draft Stats` writes the four run counters, and `Notify Gate` plus `Notify Draft Ready` send one Telegram message per run when `telegram_chat_id` is set and at least one draft landed. With `telegram_chat_id` blank the gate returns nothing and Telegram is skipped silently.

## Drafting rules enforced in the prompt

British spelling, no em dashes or en dashes, no exclamation marks, a banned word list taken from the governance skill, and an instruction to never invent employers, dates, degrees, certifications, tools or numbers. Anything the posting asks for that is absent from the profile gets answered with the closest true transferable strength, never a claim. The CV is allowed two to three pages of plain text. The cover letter stays under 300 words with no address block and no date line.

Output is strict JSON with `cv_text` and `cover_letter_text`.

## Known limits

- Docs are created as native Google Docs with plain text inserted. Heading styles, bold and bullet formatting are not applied yet. A later pass can set those through the Docs API.
- One model call per application, capped at 6000 output tokens. A very long CV can truncate. If that shows up, raise `maxTokens` on `Draft Documents`.
- `draft_model` defaults to `claude-sonnet-5-5`. If the instance rejects that model id, set `draft_model` to `claude-haiku-4-5` in Settings, which is proven on this instance.
- Approval is sheet driven. No Telegram buttons, no webhook. Ayodele edits `approval_status` and a later phase picks approved rows up.
