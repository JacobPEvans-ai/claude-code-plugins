# Merge Readiness Checks

Reference detail for `merge-pr` Step 1. Read it when applying the hard stops,
resolving a soft block, or reporting a blocked merge — it carries the exact
conditions and abort messages. Loaded on demand.

Step 1 runs the canonical
[PR-readiness gate](../../gh-cli-patterns/SKILL.md#canonical-pr-readiness-gate) and the
**canonical code-scanning alert count** from /gh-cli-patterns, replacing
`<OWNER>`, `<REPO>`, `<PR_NUMBER>` per the placeholder convention. The gate covers
every item in the [PR feedback ledger](../../gh-cli-patterns/references/pr-feedback-ledger.md).
CodeQL is separate from CI — check both.

## Step 0 refusal message

> "This is a `promote/<version>` → `main` promotion PR on a git-flow repo.
> `main` accepts merge commits only — squash and rebase are banned by ruleset, no exceptions.
> Run `/promote-release` instead, or merge manually with `gh pr merge --merge`."

## 1.1 Hard stops (abort immediately, no finalize)

| Condition | Message |
|-----------|---------|
| `state != OPEN` | "PR is closed or merged — nothing to do" |
| `isDraft == true` | "PR is a draft — mark it ready for review first" |
| `reviewThreads.pageInfo.hasNextPage == true` | ">100 review threads — paginate manually and re-verify before merging" |

## 1.2 Soft blocks (invoke /finalize-pr, then re-verify)

If any check fails, run Step 1.3 and re-run the full gate. Abort with the listed
reason if the gate still fails after finalization.

| Check | Must be | Abort message |
|-------|---------|---------------|
| `mergeable` | `MERGEABLE` | "PR has git conflicts — unresolvable" |
| `mergeStateStatus` | `CLEAN` or `HAS_HOOKS`, or the canonical cancelled-advisory exception | "PR merge state is {value} — still blocked after finalize" |
| `reviewDecision` | `APPROVED` or `null` | "Review decision is {value}" |
| Required check conclusions | All satisfy live branch rules | "Required CI is not passing" |
| PR feedback ledger | Zero unaddressed feedback items | "Unaddressed PR feedback remains" |
| Required status-check contexts | Every required context reported in `statusCheckRollup.contexts` | "required check never reported: `<context>`" — see [github-actions-silent-failures](../../github-actions-silent-failures/SKILL.md) |
| All `reviewThreads.isResolved` | `true` | "Unresolved review threads remain" |
| CodeQL alert count | `0` | "Open CodeQL alerts remain — fix them, see /gh-cli-patterns" |

## Gate-identity approval

On an adopting repository only: if the gate identity's required approval is the
sole remaining blocker, run the approval portion of the canonical
[PR pipeline](../../gh-cli-patterns/references/pr-pipeline.md) after the exact-head
verdict/class passes, then re-read the full readiness gate. Do not loop
finalization for that approval.
