---
description: Run the four-agent pipeline for one phase.
argument-hint: <phase goal, e.g. one-trigger scholarship merge>
---

# /ship $ARGUMENTS

One phase, four stages, in order. Confirm each handoff file exists before starting the next stage. Stop at any failure and surface it.

Planner, tester, and reviewer run as Claude. Coder runs as Grok. Grok assumes the planner role only when Claude is not available, or when Ayodele says so. The mailbox files (`claude.md` / `grok.md`) carry the handoff across tools, and `.pipeline/` files carry the content. The runner pauses where another tool must act and resumes when its handoff lands.

## Inbox: `prompt.txt`

- `prompt.txt` is the standing inbox. Ayodele pastes n8n node JSON and test notes there instead of typing long chat messages. Agents read it rather than asking for retypes.
- Stage 1 reads it for new requests. Stage 3 reads it for run actuals. After recording actuals into `.pipeline/test-results.md`, leave the raw content in place and note the recorded date in the history section.

## Stage 1: Plan

- Read `AGENTS.md`, `grok.md`, `claude.md`, and the current phase docs.
- Write the durable spec to `docs/phase*.md` and reply in `claude.md`.
- Copy the working spec to `.pipeline/spec.md` only after Ayodele accepts the draft.
- Gate: `.pipeline/spec.md` exists with no blocking OPEN QUESTION before the coder starts.

## Stage 2: Code (Grok)

- Point the coder at `.pipeline/spec.md` plus `claude.md`.
- Pause. Resume when the coder has executed the live workflow, `claude.md` has the result, and `.pipeline/changes.md` exists.
- Gate: changes describe only spec-authorized work.

## Stage 3: Test

- Follow `.claude/agents/tester.md`. Execute the live workflow. Wait for the run to finish. Record execution ids and node evidence in `.pipeline/test-results.md`.
- If an app check is needed and MCP cannot see that app, ask Ayodele and wait. Do not skip the execute.
- Gate: `.pipeline/test-results.md` ends in TESTS PASS. On TESTS FAIL, stop and send the failure back to Stage 2.

## Stage 4: Review

- Follow `.claude/agents/reviewer.md` (read-only). Write `.pipeline/review.md` with the one-line verdict.
- SHIP: Grok appends the verdict to `claude.md`, commits all changes, and pushes. NEEDS WORK: name fixes and rerun from the named stage. BLOCK: name the unresolved question.

## Between phases

Clear the four `.pipeline/` working files so the next run never reads stale handoffs. The durable record stays in `docs/` and `docs/changelog.md`.
