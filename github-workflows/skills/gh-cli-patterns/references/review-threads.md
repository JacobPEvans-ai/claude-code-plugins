# Review-Thread Queries and Mutations

Reference detail for `gh-cli-patterns`. Read it when fetching, counting,
replying to, or resolving review threads. Loaded on demand.

Replace `<OWNER>`, `<REPO>`, `<PR_NUMBER>`, `<THREAD_ID>`, `<DATABASE_ID>` with
inline literal substitution before running (uses `--raw-field` — no `-f`/`-F`
variable binding).

## Fetch unresolved threads

`id` = `PRRT_*` node ID for mutations, `databaseId` = numeric ID for REST replies.

```bash
gh api graphql --raw-field 'query=query {
  repository(owner: "<OWNER>", name: "<REPO>") {
    pullRequest(number: <PR_NUMBER>) {
      reviewThreads(first: 100) {
        nodes {
          id isResolved path line startLine
          comments(first: 100) {
            nodes { id databaseId body author { login } createdAt }
          }
        }
      }
    }
  }
}'
```

## Count unresolved

Must equal `0` before merging; checks overflow:

```bash
gh api graphql --raw-field 'query=query {
  repository(owner: "<OWNER>", name: "<REPO>") {
    pullRequest(number: <PR_NUMBER>) {
      reviewThreads(first: 100) { nodes { isResolved } pageInfo { hasNextPage } }
    }
  }
}' --jq '{unresolved: ([.data.repository.pullRequest.reviewThreads.nodes[]
  | select(.isResolved == false)] | length),
  overflow: .data.repository.pullRequest.reviewThreads.pageInfo.hasNextPage}'
```

Must return `{"unresolved": 0, "overflow": false}`. Non-zero `unresolved` or
`overflow: true` means threads remain.

## Mutation names

| Operation | Correct | WRONG — do not use |
|---|---|---|
| Reply | `addPullRequestReviewThreadReply` | `addPullRequestReviewComment` (creates new comment, not a reply) |
| Resolve | `resolveReviewThread` | `resolvePullRequestReviewThread` (does not exist) |

## Reply and resolve

```bash
# Reply via GraphQL (use REST below for markdown/special characters)
gh api graphql --raw-field 'query=mutation {
  addPullRequestReviewThreadReply(
    input: {pullRequestReviewThreadId: "<THREAD_ID>", body: "reply text"}
  ) { comment { id body } }
}'

# Reply via REST (simpler for markdown and special characters)
gh api repos/<OWNER>/<REPO>/pulls/<PR_NUMBER>/comments/<DATABASE_ID>/replies -f body="reply text"

# Resolve
gh api graphql --raw-field 'query=mutation {
  resolveReviewThread(input: {threadId: "<THREAD_ID>"}) { thread { id isResolved } }
}'
```

## Failure guide

| Symptom | Action |
|---|---|
| Stale `<THREAD_ID>` | Re-fetch threads |
| Permission error | `gh auth status` |
| Wrong mutation name | Check the Mutation names table |
