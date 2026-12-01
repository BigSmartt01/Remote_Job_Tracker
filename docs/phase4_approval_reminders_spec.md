# Phase 4: approval, expiry, and deadline reminders

Built 2026-12-01. Live in workflow `Remote Job Tracker`, group "Approval and reminders".

## Approval tail

Runs off the end of the Phase 1 chain, so it executes on every clean run whether or not anything new was scraped.

Reads `Applications` where `approval_status = approved`. For each row whose `submission_status` is not already `ready_to_submit`:

1. Moves the application folder from `applications/01_Drafted` to `applications/02_Approved`.
2. Renames the CV and cover letter documents to the recruiter format.
3. Sets `submission_status = ready_to_submit`, stamps `approved_at` and `last_updated`.

### Recruiter file naming

`<NameSlug>_<JobTitle>CV` and `<NameSlug>_<JobTitle>CoverLetter`, where `NameSlug` comes from Settings `candidate_name_slug` and `JobTitle` is the position title in PascalCase with punctuation stripped. Example: `SmartAyomideAyodele_ManualQAEngineerCV`.

When the file leaves Drive as a PDF or DOCX the platform adds the extension, so the submitted file reads `SmartAyomideAyodele_ManualQAEngineerCV.pdf`. Google Docs export keeps formatting, so PDF conversion is a right click in Drive or Docs and does not need a node.

## Expiry sweep

Reads scored positions, parses `deadline`, and flips anything past due to `status = expired`, appending `| expired YYYY-MM-DD` to `notes`. Expired rows stop being drafted and stop generating reminders. Rows with no deadline or an unparseable deadline are left alone rather than guessed at.

## Deadline reminders

Reads scored positions and computes days left from `deadline`.

`reminder_intervals_days` in Settings (default `14,7,3,1`) sets the stages. For a given days-left value the stage is the smallest interval that is still at or above it, so 10 days out fires the 14 day stage, 5 days out fires 7, 2 days out fires 3, and the last day fires 1. A position gets at most one email per stage because `reminder_stage` is written back to the Positions row and a send is skipped when the stored stage is already at or past the current one.

High value flag: `fit_score >= reminder_high_value_score` (default 85), or the title, company or category contains a niche term (qa, test, quality, rlhf, ai data, annotation, evaluator, evaluation, technical support, documentation, operations, energy, climate, firmware, embedded, iot). High value reminders are prefixed `Urgent:` in the subject.

### Email template

```
Hi Ayodele,

<Company> is advertising <Title>. The deadline is <YYYY-MM-DD>, <N> days out.

Fit score: <score> (high value for your niche)
Draft: <draft status>
Apply: <apply link, or a note that the link needs a manual check>

Sheet: <spreadsheet link>

Reminders go out at 14, 7, 3, 1 days before a deadline.
```

Sent from the Gmail account to `reminder_recipient`. Plain text, no HTML, no attribution footer.

## Settings keys

`candidate_name_slug`, `reminder_enabled`, `reminder_intervals_days`, `reminder_high_value_score`, `reminder_recipient`, `reminder_last_run`, `reminder_sent_last_run`

`reminder_enabled` set to anything other than `TRUE` stops the reminder mail but leaves expiry running.

## Positions columns

- `reminder_stage`: last stage emailed, blank when nothing has been sent

## Known limits

- The sweep chain hangs off `Log Complete`, which sits at the end of the Phase 1 chain. If discovery throws hard before that node, approval, expiry and reminders are skipped for that run. Moving the anchor earlier breaks the single exit rule of the Config read node group, so this is a deliberate trade: the groups stay valid and the sweep runs on clean runs.
- Approving a row does not send anything to the employer. It only prepares the bundle. Submission stays manual, per the trust model in `AGENTS.md`.
- Only positions with `status = scored` are swept for expiry and reminders. Drafted rows are already in the application queue and are tracked there instead.
