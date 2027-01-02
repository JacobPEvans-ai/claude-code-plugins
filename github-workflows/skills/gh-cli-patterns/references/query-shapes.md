# Query Shapes

Reference detail for `gh-cli-patterns`. Read it when filling a placeholder or
choosing between REST and GraphQL.

## Placeholder Values

```text
<OWNER>          → $(gh repo view --json owner --jq '.owner.login')
<REPO>           → $(gh repo view --json name  --jq '.name')
<PR_NUMBER>      → $(gh pr view  --json number --jq '.number')  (integer)
<BASE>           → $(gh pr view --json baseRefName --jq '.baseRefName')
<DEFAULT_BRANCH> → $(gh repo view --json defaultBranchRef --jq '.defaultBranchRef.name')
<THREAD_ID>      → PRRT_* node ID from the fetch-threads query (string)
<DATABASE_ID>    → numeric comment ID from the fetch-threads query
```

## REST vs GraphQL Operation Routing

Fields not returned by `gh pr view --json` need `gh api graphql`. Beyond
`reviewThreads`, these are GraphQL-only: inline thread structure and resolution
status.

| Operation | Use |
|---|---|
| Fetch unresolved threads | GraphQL — see [review-threads.md](review-threads.md) |
| Verify thread resolution count | GraphQL — see [review-threads.md](review-threads.md) |
| Resolve a thread | GraphQL — `resolveReviewThread` mutation |
| Reply to a thread | GraphQL (`addPullRequestReviewThreadReply`) or REST (simpler for markdown/special chars) |
| Reply to a PR-level comment | REST `repos/<OWNER>/<REPO>/issues/<PR_NUMBER>/comments` |
| PR state fields (`state`, `mergeable`, `mergeStateStatus`, etc.) | `gh pr view --json` if listed; else GraphQL |
