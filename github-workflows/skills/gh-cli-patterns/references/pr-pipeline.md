# PR pipeline

Canonical step for `/ship`, `/finalize-pr`, and `/merge-pr`. Use native `gh`
and the existing repository gate; do not add a polling script or a second gate.
Read this reference before waiting, approving, or merging. Text-only plans and
explicit prepare-only requests never authorize a write.

## Determine adoption from live rules

Read the PR's live base branch and its effective rules with
`gh api --paginate repos/<OWNER>/<REPO>/rules/branches/<BASE>`. Inspect the
complete required-status-check rules and their expected App sources, including
inherited rulesets. This pipeline's gate identity, verdict, and classification
requirements apply **only** when those live rules require the exact context
`gate / AI Merge Gate`. A workflow file, label, PR body, optional check, or
missing attestation does not establish adoption. If the rules cannot be read
completely, report adoption unknown and stop; do not guess from absent checks.

If the context is not required, return to the caller's existing readiness gate
and current organization flow unchanged: `/ship` and `/finalize-pr` prepare
and report readiness, the existing organization workflow owns auto-merge, and
`/merge-pr` performs its requested merge after existing readiness checks. Do
not require classification or gate-identity approval, synthesize an attestation,
or arm auto-merge from these skills on that path. The sections below apply to
adopting repositories only. Re-evaluate adoption if the head, base, or rules
change; a configured required gate with a missing attestation fails closed.

## Wait for required checks

Capture the live head and base with `gh pr view <PR_NUMBER> --repo <OWNER>/<REPO>
--json headRefOid,baseRefName,state,isDraft,labels`. Preserve draft and explicit
human holds; never mark ready merely to advance this pipeline.

Run in the harness's background execution facility with a 15-minute deadline:

```bash
gh pr checks <PR_NUMBER> --repo <OWNER>/<REPO> --required --watch --fail-fast --interval 30
```

The harness must cancel the watcher at the deadline; a yielding tool timeout
alone is not a deadline. If it cannot enforce one, use installed GNU `timeout
15m` around the same command. If neither is available, report the wait blocked.
Continue independent work while it waits. Resume on native completion; never
implement a shell sleep loop or repeated model-driven status polling. Timeout,
API error, missing contexts, or pending checks are not success. After a push,
discard the old watcher result and bind a fresh wait to the new head.

## Re-read and classify

After the wait, re-read the live head, base branch rules, required checks,
complete [review threads](review-threads.md), feedback ledger, and merge state
using the [canonical queries](../SKILL.md). Separately require a successful
[`cscount`](../SKILL.md#canonical-code-scanning-alert-count) of `0` new alerts
for this head against its base. Missing current analysis or an unreadable
count blocks. Inspect per-check results with:

```bash
gh pr checks <PR_NUMBER> --repo <OWNER>/<REPO> --required --json name,state,bucket,link
gh pr checks <PR_NUMBER> --repo <OWNER>/<REPO> --json name,state,bucket,link
```

Compare required contexts against all reported names; an empty required list is
not proof that no checks are required. Confirm that from live branch rules,
including required workflows. Every required check must satisfy those rules.
A cancelled advisory check is not red CI and does not call for a rerun. Required
cancelled checks block; actual failures and unknown requirements still block.
An aggregate rollup or `UNSTABLE` caused solely by a cancelled advisory may be
accepted only after this per-check comparison proves every other gate passes.

Require success on `gate / AI Merge Gate` (caller job `gate`) and the exact-head
commit status `merge-gate/classification`, published by the configured gate
identity with `state=success` and description exactly `class=TRIVIAL`,
`class=STANDARD`, or `class=RISKY`. Read all pages of
`gh api --paginate repos/<OWNER>/<REPO>/commits/<HEAD_SHA>/statuses`; select the
latest classification status and verify its creator against the configured
gate identity. Verify the check run's App identity against the live ruleset's
expected source as well. Require the independent review's head and provenance.
TRIVIAL and STANDARD permit auto-merge only when all other gates pass; RISKY
requires the independent manual review path. Risky paths cannot be downgraded
by a classification that contradicts repository policy. This attestation is
the Track A gate interface; until that producer exists, fail closed and report
`gate classification unavailable` rather than synthesizing a status.
Do not infer class from a green check, a label alone, or a builder's report.
Missing/stale verdicts, unknown classes, risky paths requiring further review,
unresolved threads, and draft/human holds stop approval and merge. A changed
head invalidates the verdict, approval, and all previous readiness evidence.

## Approve and merge

Only the configured gate identity approves after the independent exact-head
review passes; the builder never approves its own work. Use the existing gate
entry point. If direct API approval is that entry point, bind it to the reviewed
SHA with `gh api repos/<OWNER>/<REPO>/pulls/<PR_NUMBER>/reviews --method POST
-f event=APPROVE -f commit_id=<HEAD_SHA>` under the gate identity. Missing gate
access is a blocker, never a reason to switch to a personal or builder identity.
Re-read the head, base, verdict/class, required checks, new alert count,
threads, and holds after approval and immediately before merge. A changed
head or base invalidates the count. Only `REVIEW_REQUIRED` solely awaiting
this gate approval may be discharged by it; changes requested still block.

For a class permitting auto-merge, arm only after that full gate passes:

```bash
gh pr merge <PR_NUMBER> --repo <OWNER>/<REPO> --auto --match-head-commit <HEAD_SHA> --squash
```

Resolve the allowed method using `/merge-pr` first. The example uses squash;
use `--merge` for a promotion into `main` on a Git Flow repository. Preserve
`/promote-release` semantics. Never use `--admin` or bypass a merge queue.

Public-sandbox output always takes the manual owning-agent path: independent
`agy` review and a leak scan must both pass for the exact head, then the owning
agent merges with `--match-head-commit <HEAD_SHA>` and the resolved method,
without `--auto`. A risky/manual class also stays on its required review path.

Read the repository's live `allow_auto_merge` setting with
`gh api repos/<OWNER>/<REPO> --jq '.allow_auto_merge'` before choosing the action.
When it is explicitly `false`, after the same full gate passes use the native
direct merge with the resolved method, for example:

```bash
gh pr merge <PR_NUMBER> --repo <OWNER>/<REPO> --match-head-commit <HEAD_SHA> --squash
```

Use `--merge` for a Git Flow promotion. Preserve all manual-path and owning-agent
restrictions. This is not a retry after a permission refusal or failed gate;
unknown settings block the choice, and `--admin` is never allowed.

Only if the native path is unavailable for a documented policy reason, discover the existing
`merge.sh` through repository instructions or `command -v merge.sh`, inspect
its documented interface, and use it only if it enforces the same exact-head
gate and trusted classification attestation, identity, and manual-path
restrictions. Do not invent a path,
create a fallback, or use it after a refused permission or failed gate. Report
fallback unavailable if discovery or any of those guarantees fail. Correct
advisory-cancellation handling alone does not establish fallback eligibility;
all gate constraints must be verified before use.

Read back PR state and head after the action. Report `merged`, `auto-merge
armed`, `manual review required`, or the precise blocker. An armed PR is not
merged; branch/worktree cleanup and release promotion wait for confirmed merge.
