# Merge Execution

Reference detail for `merge-pr`. Read it in Step 2 when the resolved method is
squash, and in Steps 3–4 when issuing the merge and cleaning up. Loaded on demand.

## Squash commit message (Step 2)

Analyze the full changeset. Replace `<PR_NUMBER>` and `<BASE_BRANCH>` (from Step 0)
before running:

```bash
git fetch origin <BASE_BRANCH>
git diff origin/<BASE_BRANCH>...HEAD
git log --oneline origin/<BASE_BRANCH>..HEAD
```

Generate a release-note-friendly message:

- **Title**: conventional commit format (`<type>: <description>`, under 70 chars)
- **Body**: 2-3 line explanation of what changed and why

Types: `feat`, `fix`, `refactor`, `docs`, `test`, `chore`

Store the title in a shell variable:

```bash
SQUASH_TITLE="<generated title>"
```

## Merge commands (Step 3)

Capture the branch name before merging — it is needed for cleanup:

```bash
BRANCH=$(gh pr view <PR_NUMBER> --json headRefName --jq '.headRefName')
```

**Squash** (Step 0.5 resolved to squash, whether from `--squash`/`-s` or the
merge-commit fallback):

```bash
gh pr merge <PR_NUMBER> --auto --match-head-commit <HEAD_SHA> --squash --subject "$SQUASH_TITLE" --body "$(cat <<'EOF'
... generated body ...
EOF
)"
```

**Merge commit** (default):

```bash
gh pr merge <PR_NUMBER> --auto --match-head-commit <HEAD_SHA> --merge
```

Single-quoted `'EOF'` prevents shell expansion. The closing `EOF` must be alone on
its own line with no leading whitespace. Merge without `--delete-branch` — it
breaks `git switch` in bare+worktree repos.

## Cleanup after a confirmed merge

Read back PR state and head first. If auto-merge is merely armed, report it and
stop before cleanup or Step 4. Delete branches and worktrees only after a
confirmed merge.

Delete the remote branch (GitHub may have auto-deleted it on merge, so `|| true`
handles that):

```bash
git push origin --delete "$BRANCH" || true
```

Find and remove the local worktree by branch name (works in any repo layout):

```bash
WORKTREE_PATH=$(git worktree list --porcelain | awk -v b="refs/heads/$BRANCH" '/^worktree/{p=$2} $0=="branch "b{print p}')
[ -n "$WORKTREE_PATH" ] && git worktree remove "$WORKTREE_PATH" || true
```

Delete the local branch ref (a safe no-op if absent):

```bash
git branch -d "$BRANCH" || true
```
