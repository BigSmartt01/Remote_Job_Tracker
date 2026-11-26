# roadmap.md

## Remote Job Tracker: where this goes after Phase 1

Phase 1 (`docs/phase1_scraper_spec.md`) is the scraper + sheet foundation. Everything below assumes that is live and confirmed. None of this is scoped in build-ready detail yet, on purpose. Each phase gets its own spec when its turn comes.

## Phase 2: fit scoring

Score every scraped position against Ayodele's actual skill set once, at scrape time, from the full job description: AI data/model evaluation and RLHF gig work, QA/test engineering, technical support for hardware/IoT/electronics, technical documentation, technical operations in energy/climate tech. Drop outright: deep sales, deep marketing, deep specialist SWE on a stack Ayodele doesn't have. Store the score and the reasoning on the Positions row rather than filtering silently, so the judgment stays auditable. This is the "engineering-adaptable" positioning: low-new-tool-learning-curve roles first.

## Phase 3: draft-and-approve application material

Auto-draft a tailored CV and cover letter per application from `templates/` (including the Mindrift-targeted EE precedent and the ChipMango QA precedent in `pastFormats/`) plus the position's `job_description` and `requirements`. Queued for approval, never auto-submitted, per the standing rule that anything leaving the system stays human-gated. Base title: "Embedded Systems & IoT Engineer" (the actual Vectar Energy title), tweaked per application.

## Phase 4: trust graduation per ATS vendor

The standing long-term goal: submission stays draft-and-approve by default for every ATS vendor (Ashby, Greenhouse, Lever, Workday, Oracle HCM, and the rest), and each vendor earns autonomy independently. A run of consecutive clean approvals graduates that vendor to auto-submit; a single edit or rejection drops it back to draft-and-approve. A periodic spot-check still surfaces even after graduation. Ayodele is the only one who moves that line. This mirrors the Scholarship Tracker's Phase 5 trust design and is the first genuinely autonomous act in this system.

## Phase 5: companion dashboard

A thin view layer over the Positions tab (published artifact or lightweight hosted page reading the Sheet): sortable by fit score and deadline, `needs_review` queue for low-confidence apply links, trust-level readout per ATS vendor once Phase 4 exists. The Sheet stays the source of truth; this is a view, not a second copy.

## Phase 6: multi-source expansion

Once Phase 1 proves the pattern (category pagination, per-position parse, confidence-gated apply link, dedupe tab) on jobsregion.com, adding a second source becomes a template exercise. Candidate sources to evaluate later: whatever Ayodele has seen listed elsewhere, not yet identified.

## Explicitly not planned

Fully autonomous, unreviewed submission across all vendors stays out of scope indefinitely. Draft-and-approve is the default forever unless a vendor graduates under Phase 4's rules, and even then the spot-check keeps surfacing. A bad automated submission that misrepresents Ayodele to an employer is largely irreversible, and the cost of one errors outweighs the convenience. The draft-and-approve default itself also still needs explicit re-confirmation from Ayodele for this project (flagged in `claude.md`, proceeding on this basis until told otherwise).
