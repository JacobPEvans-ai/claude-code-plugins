---
name: merge-pr
description: >-
  Merge a PR into its base branch. Defaults to a merge commit; pass --squash
  or -s to squash instead. Falls back to squash when the repo disallows merge
  commits. Single PR by number or current branch. Refuses to squash/rebase into
  main on a git-flow repo — use /promote-release there instead.
metadata:
  argument-hint: "[PR_NUMBER] [--squash|-s]"
---

# Merge PR

Validates readiness, invokes `/finalize-pr` for soft blocks, then merges; hard stops abort
immediately. Needs human action: closed/merged, draft, unresolvable conflicts,
unrecoverable CI, >100 review threads.

> **State warning**: branch, remote-tracking, and PR state change between
> invocations — re-run all git/gh commands from Step 1.

## Critical Rules

- Readiness gate and code-scanning count run on every invocation before merging (Step 1).
- Adoption comes only from live rules requiring `gate / AI Merge Gate` — canonical
  [PR pipeline](../gh-cli-patterns/references/pr-pipeline.md). Non-adopters keep existing
  readiness checks and the requested direct merge. Drafts, unresolved threads, and human
  holds cannot be bypassed.
- Invoke `/finalize-pr` for soft blocks; abort on hard stops with the reason. PR metadata updates are `/finalize-pr`'s responsibility.
- Squash or rebase into `main` on a git-flow repo: never (Step 0). A plain merge
  commit into `main` IS allowed — that is the `/promote-release` path.
- In a stack, merging lands every unmerged layer below it atomically and a partial
  merge auto-retargets the layers above — not orphans; see `/pr-stacks`.

## Step 0: Refuse Squash/Rebase Into Main On Git-Flow Repos

```bash
BASE_BRANCH=$(gh pr view <PR_NUMBER> --json baseRefName --jq '.baseRefName')
DEFAULT_BRANCH=$(gh repo view --json defaultBranchRef --jq '.defaultBranchRef.name')
```

If `BASE_BRANCH == main` AND `DEFAULT_BRANCH == develop` (git-flow — see
/gh-cli-patterns Canonical Default-Branch Detection):

- **`--squash`/`-s` passed → abort immediately, no finalize**: `main` accepts merge
  commits only, squash and rebase are banned by ruleset with no exceptions. Name
  `/promote-release` or a manual `gh pr merge --merge` as the way; exact message:
  [gate-checks](references/merge-gate-checks.md).

- **No `--squash` (default merge commit) → a legitimate promotion.** Continue to
  Step 1; note in the final report that `/promote-release` is the normal entry point,
  so this may be its manual equivalent.

Otherwise (trunk repo, or a git-flow feature PR into `develop`), continue to Step 1
with the requested (or default) merge method.

## Step 0.5: Resolve The Merge Method

```bash
gh repo view --json mergeCommitAllowed,squashMergeAllowed,rebaseMergeAllowed
```

Decide before attempting any merge — never retry after a failed `gh pr merge`:

1. `--squash`/`-s` passed → squash. If `squashMergeAllowed == false`, abort: "Repo does not allow squash merges."
2. Otherwise → merge commit. If `mergeCommitAllowed == false` and `squashMergeAllowed ==
   true`, fall back to squash and say so in the final report: "repo disallows merge
   commits — squashed instead".
3. Neither `mergeCommitAllowed` nor `squashMergeAllowed` (and no explicit `--squash`) → abort, reporting what the repo does allow.

Carry the resolved method (`merge` or `squash`) into Step 2 and Step 3.

## Step 1: Validate PR Ready

Run the [canonical PR-readiness gate](../gh-cli-patterns/SKILL.md#canonical-pr-readiness-gate)
and [`cscount`](../gh-cli-patterns/SKILL.md#canonical-code-scanning-alert-count)
for the reviewed head against its base. Required CodeQL checks and the new
alert count must both pass. See [gate checks](references/merge-gate-checks.md).

For an adopting repository only, if the gate identity's required approval is the
sole remaining blocker, execute only the approval portion of the canonical pipeline
after the exact-head verdict/class passes, then re-read the full readiness gate.
Do not loop finalization for that approval.

### 1.1 Hard stops

`state != OPEN`, `isDraft == true`, or more than 100 review
threads (`reviewThreads.pageInfo.hasNextPage == true`): abort immediately, no finalize.
Also stop on a failed or unreadable count, including `analysis not there yet`.

### 1.2 Soft blocks

If any requirement below fails, run Step 1.3.

| Check | Must be |
|-------|---------|
| `mergeable` | `MERGEABLE` |
| `mergeStateStatus` | `CLEAN` or `HAS_HOOKS`, or canonical cancelled-advisory exception |
| `reviewDecision` | `APPROVED` or `null` |
| Required check conclusions | All satisfy live branch rules |
| PR feedback ledger | Zero unaddressed feedback items |
| Required status-check contexts | Every required context was reported in `statusCheckRollup.contexts` |
| All `reviewThreads.isResolved` | `true` |
| New code-scanning alerts on this head vs base | `0` |

### 1.3 Auto-finalize

Invoke `/finalize-pr <PR_NUMBER>` with an explicit prepare-only request so this
caller keeps merge ownership and the resolved method. If it reports human
intervention needed, abort with its reason. Re-run the full gate; if any soft block
persists, abort with the specific failing field.

## Step 2: Generate Commit Message (squash only)

Merge commits use GitHub's default subject — skip this step when Step 0.5 resolved to
`merge`. For a squash, generate a conventional title
(`<type>: <description>`, under 70 chars) and a 2-3 line body on what changed and
why from the full changeset (types listed in the reference). Diff commands and
`SQUASH_TITLE`: [execution](references/merge-execution.md).

## Step 3: Execute The Merge

Capture the branch before merging for cleanup. Replace `<PR_NUMBER>` before running:

```bash
BRANCH=$(gh pr view <PR_NUMBER> --json headRefName --jq '.headRefName')
```

Re-read live rules to determine adoption with the canonical
[PR pipeline](../gh-cli-patterns/references/pr-pipeline.md). Adopters execute the pipeline
now, re-reading head, verdict/class, required checks, threads, and holds. Their gate
approval uses only the gate identity. For every PR, recheck the reviewed
`<HEAD_SHA>` and base before merging. If either changed, restart the gate.
Both squash and merge commits require `--match-head-commit <HEAD_SHA>`, including
direct and manual merges. Omit only `--auto` where required below.

- **Non-adopters**: existing readiness checks and a direct merge — omit `--auto`.
- **Adopters**: use `--auto` with the resolved method when live `allow_auto_merge`
  is true and the class permits auto-merge. If explicitly false, merge directly
  without `--auto` after the same full gate passes.
- **RISKY or public-sandbox output**: complete the independent review/manual path
  and omit `--auto`. Public-sandbox output needs independent agy review and a leak
  scan before the owning agent merges. Missing required evidence stops the operation.

Never use `--admin`, and never fall back after a permission refusal or failed gate.
Merge without `--delete-branch` (it breaks `git switch` in bare+worktree repos).
Read back PR state and head — an armed auto-merge is not merged: report it and stop
before cleanup or Step 4. Merge and cleanup commands (remote branch, worktree, local
ref), deleting only after a confirmed merge: [execution](references/merge-execution.md).

## Step 4: Sync Base Branch

After a confirmed merge only: `git switch <BASE_BRANCH>`, `git pull origin
<BASE_BRANCH>`, `git worktree prune`.

## Related Skills

- finalize-pr (github-workflows) — auto-invoked when blockers are found
- promote-release (github-workflows) — `promote/<version>` → `main`; calls this skill, never squashes
- gh-cli-patterns (github-workflows) — command shapes, placeholder convention, readiness gate, default-branch detection
