# Multi-PR modes: `all` and `org`

Reference detail for `finalize-pr`. Read this when invoked with `all`
(repo-wide) or `org` (org-wide); single/current-branch runs never need it.

## Discovery (Phase 1.2–1.4)

- **Repo-wide (`all`)**: list all open PRs (limit 50) with number, title,
  author, headRefName.
- **Org-wide (`org`)**: enumerate repos; list open PRs per repo (limit 50
  each, 50 total cap); include the `repository` field. Org mode never crosses
  the org boundary the current repo implies.
- **Confirm the batch (1.4)**: display the discovery list before proceeding.
  Verify the working tree is clean — if dirty, ask the user to commit or
  stash. Note the current branch for restoration.

Bot-tagged PRs (Phase 1.3) are included in these lists and processed
identically to human PRs; never filter them out.

## Per-PR loop (Phases 2–5)

Execute Phases 2-5 once per PR, in sequence. At the start of each iteration,
check out that PR's branch; in org mode pass `repository.nameWithOwner` from
Phase 1 as the `--repo` argument when checking out.

After each PR: record the result (ready / blocked), restore the original
branch, and continue to the next PR. If a PR needs human intervention
(unresolvable conflict, unrecoverable CI failure, etc.), log it with reason
and continue — do not stop the batch for one blocked PR. Do NOT emit a ready
report during the loop; that happens in Phase 6.

## Phase 6: Aggregate Report

Emit the **Canonical PR Status Summary** as defined in /gh-cli-patterns,
titled `Finalization Summary`:

- Section 1 = all PRs processed this run.
- Section 2 = all open PRs in affected repos (current repo for `all` mode;
  all repos from Phase 1 discovery for `org` mode).
- Show the target repo as a label next to each merge command (no `--repo`
  flag; the user runs from the correct worktree).
