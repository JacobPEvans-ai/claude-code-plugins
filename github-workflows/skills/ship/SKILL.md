---
name: ship
description: >-
  Commit, push, create PR(s), and auto-finalize — full automation pipeline.
  Handles uncommitted changes and recently created PRs.
allowed-tools: Bash(git *), Bash(gh *), Bash(pre-commit *), Bash(npm run lint*), Bash(make lint*), Agent, Read, Grep, Glob, Skill
---

# Ship

> ⛔ **NOT RESUMABLE.** Run from Step 0 on every `/ship` invocation. Never refer to
> "the PR I just finalized" or "already verified" from an earlier message.

## Rate Limit Awareness

`/finalize-pr` fans out to `/resolve-codeql`, `/resolve-pr-threads`, `/simplify`, and
metadata, so:

- Process PRs **sequentially** — never dispatch parallel subagents for multiple PRs.
- Let `/finalize-pr` manage its own internal concurrency; its fixes are single-PR scoped.

## Step 0: Verify Working Directory

```bash
git rev-parse --git-dir 2>/dev/null
```

**If this fails** (non-zero exit, or the directory doesn't exist): stop immediately and
report that the working directory is not a git repository — usually a worktree cleaned up
after a PR merge — and to start a new session with a worktree via
`/superpowers:using-git-worktrees`. Do NOT recover, `cd` elsewhere, or fall through.

## Step 1: Detect Scope

Identify all PRs that need finalization.

### 1.1 Check for Uncommitted Changes

```bash
git status --porcelain
```

**If changes exist** (staged or unstaged), execute inline:

0. **Claim check** (session-coordination rule): before creating a PR, search for an open
   PR (draft or ready) from another session covering the same issue or files:

   ```bash
   gh pr list --state open --json number,title,isDraft,headRefName,body
   ```

   If one exists, do NOT create a duplicate: stop, report it, offer consolidation
   (comment with your session id; earliest claim wins).
1. On the default branch, create `{type}/{sid8}-{description}` per the Git Town rule below.
   Derive type and description from the changes. `{sid8}` is the session id per session-coordination.
2. Stage: `git add <relevant files>` (no `-A` — be selective).
3. Commit: `git commit -m "type: description"` (conventional commit message).
4. **Simplify**: run /simplify on all committed changes; if it changes anything, stage and
   `git commit --amend --no-edit`.
5. Run available linters/tests (`pre-commit run --all-files`, `npm run lint`, `make lint`).
   Fix failures and amend. Skip this step if no lint command is discoverable.
6. Push: `git push -u origin HEAD`.
7. Create the PR: `gh pr create --fill` (or a title/body from the commit). Draft if it
   must wait for a person; include the session id (`<runtime>-<host>-<8hex>`) in the body.
   Never arm auto-merge at creation. After finalization the canonical
   [PR pipeline](../gh-cli-patterns/references/pr-pipeline.md) owns check waiting,
   gate-identity approval, and exact-head merge only where live rules require
   `gate / AI Merge Gate`; otherwise the organization workflow arms it (merge commits into
   Git Flow `main`, squash otherwise), never agents. Verify the PR's state before
   reporting; never assume it merged.
8. **Pacing**: `sleep 2` after `gh pr create`.
9. Capture the PR number from the output (look for the `pull/NUMBER` pattern).
10. Add it to the PR list.

**If no changes**: skip to 1.2.

### 1.2 Scan for Recently Created/Mentioned PRs

Add PRs recently created or mentioned in conversation, plus the current branch's PR, to
the list:

```bash
gh pr view --json number --jq '.number' 2>/dev/null || true
```

### 1.3 Deduplicate

Remove duplicate PR numbers from the combined list (Step 1.1 + Step 1.2).

**If the list is empty**: report "Nothing to ship — no uncommitted changes and no open PRs
on this branch." and stop.

## Step 1.5: Build Context Brief

Build a brief, passed verbatim to every `/finalize-pr` subagent in Step 2, so thread
resolvers judge reviewer feedback instead of obeying it blindly. It covers: what was built
and why, key decisions and trade-offs, intentional patterns that look wrong but are correct,
and scope boundaries. Use the [10-20 line template](references/ship-dispatch.md#context-brief).

## Step 2: Finalize PRs

- **Single PR**: invoke `/finalize-pr <PR_NUMBER>` directly via the Skill tool — no
  subagent; the Step 1.5 brief is already in context.
- **2+ PRs**: invoke `/finalize-pr <PR_NUMBER>` via the Skill tool one at a time, waiting
  for each and recording the result (ready / blocked). Dispatch modes:
  [ship-dispatch.md](references/ship-dispatch.md#dispatch-mode).
- **Git Flow**: after the feature PR merges into `develop` and validates,
  `/promote-release` owns the `promote/<version>` → `main` promotion — a mandatory
  session-checklist item, never a hand-created `develop`-headed PR:
  [ship-dispatch.md](references/ship-dispatch.md#git-flow-promotion-reminder).

`/finalize-pr` handles review thread resolution via `/resolve-pr-threads` → `/agentops:research`.
**Never run `/resolve-pr-threads` separately.** Concurrent runs race on GraphQL mutations and git pushes.

## Step 3: Aggregate Results

Wait for all `/finalize-pr` agents to complete. **Re-verify live state before reporting
"Ready to merge".** For each PR reported ready in Step 2, run both /gh-cli-patterns gates.

- **Gate 1**: the
  [canonical PR-readiness gate](../gh-cli-patterns/SKILL.md#canonical-pr-readiness-gate)
  with the narrow cancelled-advisory exception. Require zero unaddressed feedback items
  in the [PR feedback ledger](../gh-cli-patterns/references/pr-feedback-ledger.md)
  and every required status context reported. For each absence, report
  `required check never reported: <context>` and follow
  [github-actions-silent-failures](../github-actions-silent-failures/SKILL.md).
- **Gate 2**: [`cscount`](../gh-cli-patterns/SKILL.md#canonical-code-scanning-alert-count)
  must succeed with `0` new alerts on Gate 1's head against its base.
  Missing current analysis or an unreadable count blocks readiness. Required
  CodeQL checks remain separate.

If the pipeline already merged the PR, verify `MERGED` and the merged head instead of
applying the open-PR gate. If a gate fails on an open PR, re-invoke
`/finalize-pr <PR_NUMBER>`, wait, and re-run both gates; list "Ready to merge" only once both
pass. Preserve draft/manual holds and report missing authority (missing gate attestations
only where live rules require `gate / AI Merge Gate`) without looping on them. Distinguish
auto-merge armed from merged.

After both gates pass for a PR, [record the evidence](references/validation-evidence.md)
(commit status + `validated:*` label mirror). The commit status is machine truth, bound
to the exact head SHA. The label is only a human-visible mirror and goes stale on new commits.

Fetch each PR's full URL via `gh pr view <PR_NUMBER> --json url --jq '.url'`.
Then emit the [Canonical PR Status Summary](../gh-cli-patterns/references/pr-status-summary.md)
titled `Ship Summary`. Section 1 covers this invocation's PRs. Section 2 lists all open
PRs in the current repo, including unrelated ones.

## Related Skills

- finalize-pr (github-workflows) — drives each PR to mergeable state
- merge-pr (github-workflows) — merge a PR after ship reports it ready
- gh-cli-patterns (github-workflows) — command shapes, PR gate, code-scanning query
- For branch creation and PR-branch sync, follow the
  [Git Town rule](https://github.com/jpe-ai-agents/ai-llm-prompts/blob/v1/auto-ai-agent/instructions/agentsmd/rules/on-demand/git-flow.md).
