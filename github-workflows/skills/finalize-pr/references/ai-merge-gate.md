# AI Merge Gate adoption — Phase 3.1 and Phase 4 detail

Reference detail for `finalize-pr`. Read this when the repository's live base
rules require the exact context `gate / AI Merge Gate`, or when the request is
explicitly prepare-only. Adoption comes only from authoritative live rules
(see the canonical PR pipeline reference); a workflow file, label, PR body, or
optional check does not establish it. If the rules cannot be read completely,
report adoption unknown and stop — do not guess from absent checks.

## Non-adopting repositories (default flow)

Retain the existing readiness and organization flow: `/finalize-pr` prepares
and reports readiness, the existing organization workflow owns auto-merge.
No classification, no gate-identity approval, no attestation requirement, and
no arming of auto-merge from this skill. Proceed from Phase 4 to Phase 5.

## Adopting repositories — Phase 3.1 conditional approval

If the only remaining blocker is the gate identity's required approval:

1. Execute only the approval portion of the canonical PR pipeline.
2. That approval requires the passing independent exact-head verdict and
   class, and it cannot discharge changes requested, another reviewer's
   requirement, or CI — only a `REVIEW_REQUIRED` decision solely awaiting
   this gate approval may be discharged by it.
3. Re-read the full Phase 3.1 gate afterwards.

## Adopting repositories — Phase 4 pipeline execution

Re-read adoption and execute the pipeline with every gate input re-read live:

- Only the gate identity approves — never a personal or builder identity;
  the builder never approves its own work.
- Arm auto-merge only for an allowed exact-head class and verdict, after the
  full gate passes.
- Manual classes and public-sandbox output retain their independent review path.
- A changed head invalidates the verdict, the approval, and all prior
  readiness evidence.

## Watch binding and bounded waits

The native required-check watch result is bound to the captured head and
invalidated after every push: discard the old result and bind a fresh wait to
the new head. A watch timeout, API error, missing context, or pending check is
not success.

## Prepare-only requests

Text-only plans and explicit prepare-only requests never authorize a write:
perform read-only verification and report the remaining merge steps without
approving or merging.
