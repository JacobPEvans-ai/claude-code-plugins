---
name: finalize-pr
description: >-
  Automatically finalize pull requests for merge by resolving CodeQL violations,
  PR feedback, merge conflicts, and CI failures. Handles a single PR (current
  branch or number), all open PRs in the repo, or all open PRs across the org.
  Includes bot-authored PRs in all modes.
metadata:
  argument-hint: "[PR_NUMBER | all | org]"
---

# Finalize PR

Fully automates PR finalization: monitor, fix, prepare for merge. Assumes PR already exists.
Preserve draft and human holds. For manual review, use `/review-pr`.
For explicit prepare-only requests, perform read-only verification and report the
remaining merge steps without approving or merging.

## Goal and done-criteria

Done when, for every targeted PR (single, `all` in-repo, or `org`):

- Phase 3's live-API gate passes — re-run on every invocation.
- All PR feedback and code-scanning alerts introduced by this head are resolved.
- `/simplify` ran once after all other fixes (Step 2.3.5 — pre-push
  simplification is `/ship`'s job, not this skill's).
- Local linters and tests pass.
- The delegate regenerated metadata per Phase 4 (routing per core AGENTS.md).
- Include all bot PRs. Stay within the current repo's org.
- On Git Flow repos, add the mandatory post-merge `promote/<version>` → `main`
  promotion via `/promote-release` to the session checklist.

## Phase 1: PR Discovery and Targeting

Steps 1.1–1.4 run sequentially.

### 1.1 Parse Argument

- none → current branch's PR; `42` → PR #42 (single mode)
- `all` → every open PR in the current repo (repo-wide)
- `org` → every open PR across all repos in the current org (org-wide)

### 1.2 Discover PRs

Resolve the current branch's PR number for single/current-branch mode, then go to
Phase 1.5. For `all`/`org`, use the [batch fields and limits](references/batch-modes.md).

### 1.3 Tag Bot PRs

Tag PRs where `author.login` ends with `[bot]` for reporting. Process identically to human PRs.

### 1.4 Confirm Batch (Multi-PR Only)

Display the list and note the branch for restoration. If the tree is dirty, ask the user to commit or stash first.

## Phase 1.5: Build Context Brief (if not provided)

Invoked via `/ship`: the brief is already in session context — skip.
Standalone, build a lightweight brief from:

1. PR description: `gh pr view <PR_NUMBER> --json body --jq '.body'`
2. Commits since base: `BASE=$(gh pr view <PR_NUMBER> --json baseRefName --jq '.baseRefName') && git log --oneline origin/$BASE..HEAD`

Synthesize purpose, key changes, and intentional patterns into a 5-10 line
block; `/resolve-pr-threads` (2.2) weighs reviewer feedback against it.

## Phase 2: Resolution Loop (AUTOMATIC)

Start 2.1 and 2.2 concurrently. Never block on CI when other work is available.
Run 2.3 through 2.4 in order after 2.2. For `all`/`org`, run Phases 2–5
sequentially per PR, following the [checkout and `--repo` rules](references/batch-modes.md).

### 2.1 Start CI Monitoring (BACKGROUND)

Determine live ruleset adoption via the canonical
[PR pipeline](../gh-cli-patterns/references/pr-pipeline.md). Adopters run its
bounded background `gh pr checks --required --watch` without custom polling.
Its result is bound to the captured head and invalidated after every push.
Non-adopters keep background `gh pr checks --watch` and existing readiness
without the new gate/classification. Proceed to 2.2 immediately.

### 2.2 Parallel Fixes

Run simultaneously; parallelize independent fixes that touch different files
via Task agents; dispatch via `/agentops:orchestrate`.

- **CodeQL**: run [`cscount`](../gh-cli-patterns/SKILL.md#canonical-code-scanning-alert-count)
  for the current PR head against its base. If analysis is pending, recheck
  after CI. For new alerts, use the `/resolve-codeql` repair steps with only
  those alert numbers and validate locally. Never dismiss or fix base alerts.
- **Review feedback**: invoke `/resolve-pr-threads` — it exits cleanly when no
  unaddressed feedback items exist; see the
  [PR feedback ledger](../gh-cli-patterns/references/pr-feedback-ledger.md).
  Afterwards validate locally.
- **Merge state and conflicts**: if `mergeStateStatus` is `BEHIND`, follow the
  [Git Town rule](https://github.com/jpe-ai-agents/ai-llm-prompts/blob/v1/auto-ai-agent/instructions/agentsmd/rules/on-demand/git-flow.md)
  to sync the PR branch before continuing; for a `promote/<version>` → `main`
  promotion PR use `/promote-release`. Git conflicts (`mergeable`): sync the
  same way, resolve locally, report any that remain, and validate. Full
  readiness: Phase 3.

### 2.3 CI Failure Fixes

Check 2.1's results. On failure, fetch failed run logs, fix locally, validate,
commit, push, and restart the background watch. Loop back to 2.2 for new issues.

### 2.3.5 Final Simplification

After all 2.2 and 2.3 fixes, run `/simplify` once on all cumulative changes.
If it changes anything, validate locally, commit, and push before 2.4.

### 2.4 Health Check

Verify final PR state, mergeability, and check status. If fixes introduced new
issues, loop back to 2.2.

## Phase 3: Pre-Handoff Verification

> **Every invocation:** Re-fetch live PR state from Phase 1 and re-run every
> query below now. Never rely on earlier verification or subagent reports.

### 3.1 PR State Gate (GraphQL — re-run now)

Run the [canonical PR-readiness gate](../gh-cli-patterns/SKILL.md#canonical-pr-readiness-gate).
Replace `<OWNER>`, `<REPO>`, and `<PR_NUMBER>` per that skill's convention.
`MERGEABLE` means conflict-free only. Require all values below.
Repair actionable failures in Phase 2. Retain draft/human holds and report
missing authority or required gate attestations without looping.

If live rules require `gate / AI Merge Gate` and only the gate identity's
required approval is missing, run just the pipeline's [approval step](references/ai-merge-gate.md),
then re-read this full gate. Approval requires the passing independent exact-head
verdict and class. It cannot discharge changes requested, another reviewer's requirement, or CI.

| Field | Required | Abort message |
|-------|---------|---------------|
| `state` | `OPEN` | "PR is not open" |
| `mergeable` | `MERGEABLE` | "PR has git conflicts — rebase/merge in Phase 2" |
| `mergeStateStatus` | `CLEAN` or `HAS_HOOKS`, or canonical cancelled-advisory exception | "PR merge state is `{value}` — update a `BEHIND` branch in Phase 2; repair other blockers" |
| `isDraft` | `false` | "PR is a draft — mark ready for review first" |
| `reviewDecision` | `APPROVED` or `null` | "Review decision is `{value}` — changes requested or required" |
| Required check conclusions | All satisfy live branch rules | "Required CI is not passing — repair in Phase 2" |
| PR feedback ledger | Zero unaddressed feedback items | "Unaddressed PR feedback — run `/resolve-pr-threads`" |
| Required status-check contexts | Every required context was reported in `statusCheckRollup.contexts` | "required check never reported: `<context>` — see [github-actions-silent-failures](../github-actions-silent-failures/SKILL.md)" |
| All `reviewThreads.isResolved` | `true` | "Unresolved threads — run `/resolve-pr-threads`" |
| `reviewThreads.pageInfo.hasNextPage` | `false` | "More than 100 threads — paginate manually and re-verify" |

### 3.2 CodeQL Gate (REST — separate from CI, re-run now)

`statusCheckRollup` does NOT include CodeQL alert state. Re-run 2.2's count
for the exact head and base from 3.1. Require success and `0` new alerts.
Return to Phase 2 for new alerts. Missing current analysis or an unreadable
count blocks handoff. Keep every required CodeQL check.

### 3.3 Code and Local Validation

✅ `/simplify` ran at 2.3.5 on all changes; ✅ local linters passed in
Phase 2. **Only if all three gates (3.1–3.3) pass**: proceed to Phase 4.

## Phase 4: Update PR Metadata

Delegate [metadata updates](references/phase-4-metadata.md) per core AGENTS.md
to keep the diff out of main context. Regenerate the title (conventional commit
format, <70 chars) and description (Summary/Changes/Test Plan sections).
Link related issues/PRs (`Closes #X` or `Related: #X`) and carry forward any
existing Zammad reference verbatim. Apply both together via the /gh-cli-patterns
heredoc pattern.

Re-read live ruleset adoption after metadata changes. Non-adopters proceed to
Phase 5 without classification, gate-identity approval, or arming auto-merge.
Adopters execute the canonical PR pipeline from 2.1 with all gate inputs read
live. Only the gate identity approves. Auto-merge requires an allowed exact-head
class and verdict. Manual classes and public-sandbox output retain their
independent review path. Then proceed to Phase 5.

## Phase 5: Record Result

**Single/current-branch mode**: emit the /gh-cli-patterns **Canonical PR
Status Summary** (title `PR Status`).

**Multi-PR mode**: record ready/blocked with reasons for blockers. Restore
the branch and continue even if blocked. Defer the ready report to Phase 6.

## Stop Condition

Loop back to Phase 2 while any repairable check fails. Draft/manual holds,
missing authority, an attestation required by an adopted gate, or a bounded
watch timeout return a precise blocked result. Never call an armed auto-merge
merged without readback.

## Phase 6: Aggregate Report (Multi-PR Only)

Emit the /gh-cli-patterns **Canonical PR Status Summary** titled
`Finalization Summary` using the [batch report format](references/batch-modes.md#phase-6-aggregate-report).

## Related Skills

- merge-pr (github-workflows) — merge after finalize-pr reports ready
- rebase-pr (github-workflows) — alternative merge strategy after finalize-pr reports ready
- resolve-pr-threads (invoked internally), pr-standards, gh-cli-patterns (github-workflows)
- code-quality-standards (code-standards)
- For branch creation and PR-branch sync, follow the Git Town rule linked in 2.2.
