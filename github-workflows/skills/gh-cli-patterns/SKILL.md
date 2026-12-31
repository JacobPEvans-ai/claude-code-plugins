---
name: gh-cli-patterns
description: >-
  Canonical reference for gh CLI command shapes used by skills in this plugin:
  placeholder convention, default-branch (trunk vs git-flow) detection, allowed
  --json fields, GraphQL fallback rules, -f/-F/--raw-field flag semantics, the
  PR-readiness gate, required status contexts, feedback ledger, code-scanning
  alert query, review-thread fetch/count/resolve mutations, heredoc bodies.
  Prevents Unknown JSON field errors and divergent query shapes.
---

# gh CLI Canonical Patterns — github-workflows

## Placeholder Convention

Two notations — never mix them up:

| Notation | Meaning | Example |
|---|---|---|
| `$varName` | GraphQL variable name — **keep as literal text** in the query body | `$prNumber` |
| `<UPPER_NAME>` | Shell template — **replace before running** | `<PR_NUMBER>` |

`<OWNER>`, `<REPO>`, `<PR_NUMBER>`, `<BASE>`, `<DEFAULT_BRANCH>`, `<THREAD_ID>`,
`<DATABASE_ID>` and their derivation commands:
[query-shapes.md](references/query-shapes.md#placeholder-values).

## Canonical Default-Branch Detection

Org repos run one of two branch models. Detect which before using a literal
`main` in a PR base, sync target, or merge command:

```bash
gh repo view --json defaultBranchRef --jq '.defaultBranchRef.name'
# or, without gh: git remote show origin | grep 'HEAD branch'
```

| `<DEFAULT_BRANCH>` | Model | Effect on skills in this plugin |
|---|---|---|
| `main` | Trunk | `main` is the default branch and production; `/merge-pr` uses its normal default (merge commit) or `--squash`/`-s`. |
| `develop` | [git-flow](https://github.com/jpe-ai-agents/ai-llm-prompts/blob/main/auto-ai-agent/instructions/agentsmd/rules/on-demand/git-flow.md) | Feature PRs target the default integration branch `develop` (`/merge-pr` defaults to a merge commit or accepts `--squash`). Production `main` accepts **merge commits only**, no direct pushes. Release-please opens the release PR on `develop` and tags its commit after the `promote/<version>` promotion to `main`. |

**Never infer the model from the current local branch name** — read
`defaultBranchRef` (or `origin/HEAD`) fresh; it differs per repo and invocation.

A git-flow PR whose own base (`gh pr view --json baseRefName --jq '.baseRefName'`)
is `main` is a promotion PR (`promote/<version>`, opened by the shared promotion
workflow). Always use a merge commit. See `/promote-release`.

## REST vs GraphQL

`reviewThreads` is **not** a valid `--json` field — it is GraphQL-only, so
`gh pr view --json reviewThreads` fails with `Unknown JSON field: "reviewThreads"`.

**Rule**: if `gh pr view --json` returns no value for a field, use `gh api graphql` —
other GraphQL-only fields and per-operation routing:
[query-shapes.md](references/query-shapes.md).

## Flag Semantics

`-f` binds a string; `-F` auto-types `Int!`/`Boolean!`; `--raw-field` is literal,
no `$var` expansion — table:
[query-shapes.md](references/query-shapes.md#flag-semantics).

**Never interpolate shell `$VARS` inside a GraphQL query string.** Bind typed
variables with `-f`/`-F`.

## Canonical PR-Readiness Gate

Determine adoption from authoritative live rules first: canonical
[PR pipeline](references/pr-pipeline.md). Its verdict/classification and
gate-identity approval apply only if `gate / AI Merge Gate` is required;
otherwise the existing readiness gate and organization flow remain unchanged.
In adopting repositories missing attestations block; draft/human holds and
unresolved threads always block. Public-sandbox output retains independent
agy review, leak scan, and manual owning-agent merge.

Use `first: 100` (never `first: 25` or `last: 100`) with `pageInfo`. Replace
`<OWNER>`, `<REPO>`, `<PR_NUMBER>`; keep `$owner`/`$repo`/`$prNumber` literal in
the query body.

```bash
gh api graphql -f query='
  query($owner:String!,$repo:String!,$prNumber:Int!){
    repository(owner:$owner,name:$repo){
      pullRequest(number:$prNumber){
        headRefOid baseRefName state mergeable mergeStateStatus isDraft reviewDecision
        commits(last:1){nodes{commit{statusCheckRollup{
          state
          contexts(first:100){nodes{... on CheckRun{name} ... on StatusContext{context}} pageInfo{hasNextPage}}
        }}}}
        reviewThreads(first:100){nodes{isResolved} pageInfo{hasNextPage}}
      }
    }
  }' -f owner=<OWNER> -f repo=<REPO> -F prNumber=<PR_NUMBER>
```

Required values — abort if any fail:

| Field | Required | Abort message |
|---|---|---|
| `state` | `OPEN` | "PR is not open" |
| `mergeable` | `MERGEABLE` | "PR has git conflicts" |
| `mergeStateStatus` | `CLEAN` or `HAS_HOOKS`; cancelled-advisory exception below | "PR blocked: {value}" |
| `isDraft` | `false` | "PR is a draft" |
| `reviewDecision` | `APPROVED` or `null` | "Review decision: {value}" |
| Required check conclusions | All satisfy live branch rules; compare individual results, not the rollup | "Required CI is not passing" |
| Required status-check contexts | Every required `context` exactly matches a CheckRun `name` or StatusContext `context` in `statusCheckRollup.contexts` | Per absent context: `required check never reported: <context>` — never a bare `BLOCKED` result; follow [github-actions-silent-failures](../github-actions-silent-failures/SKILL.md) |
| `statusCheckRollup.contexts.pageInfo.hasNextPage` | `false` | "Status-check rollup is paginated — list every context with `gh pr checks <PR_NUMBER> --json name --jq '.[].name'` before comparing" |
| PR feedback ledger | Zero unaddressed items | "Unaddressed PR feedback — run `/resolve-pr-threads`" |
| All `reviewThreads.isResolved` | `true` | "Unresolved threads" |
| `reviewThreads.pageInfo.hasNextPage` | `false` | ">100 threads — paginate" |

Read required contexts from the base branch rules and compare with the rollup
names (`.name // .context`) before declaring the gate ready:

```bash
gh api repos/<OWNER>/<REPO>/rules/branches/<BASE> \
  --jq '[.[]|select(.type=="required_status_checks")|.parameters.required_status_checks[].context]'
```

Fetch and evaluate the complete [PR feedback ledger](references/pr-feedback-ledger.md). If
`BLOCKED` with all reported checks green, inspect branch rules and rulesets for
non-check merge gates (`update` bypass-only, external `workflows`):
[gate-diagnostics.md](references/gate-diagnostics.md).

> NOT-ready `mergeStateStatus`: `BEHIND`, `BLOCKED`, `DIRTY`, `DRAFT`, `UNKNOWN`.
> `UNSTABLE` blocks unless caused solely by a cancelled advisory check with
> everything else passing — a cancelled advisory is not red CI. Per-check
> comparison: [PR pipeline](references/pr-pipeline.md).

## Canonical Code-Scanning Alert Count

Replace `<OWNER>` and `<REPO>` before running `cscount <OWNER>/<REPO>`.

```bash
cscount() {  # $1 = <OWNER>/<REPO>
  local out
  if out=$(gh api "repos/$1/code-scanning/alerts?state=open&per_page=100" \
             --jq 'length' 2>&1); then
    printf '%s\n' "$out"; return 0
  fi
  case "$out" in
    *"must be enabled"*|*"no analysis found"*|*"HTTP 404"*) echo 0; return 0 ;;
    *) printf 'ALERT COUNT UNKNOWN: %s\n' "$out" >&2; return 1 ;;
  esac
}
```

The count must be `0`. For open alerts, invoke `/resolve-codeql fix`.
Never collapse every error to `0`. For HTTP 403, check the message.
`Code Security must be enabled...` means scanning is off (`0`).
`Resource not accessible by integration` means missing scope. **Fail loudly.**
See [gate diagnostics](references/gate-diagnostics.md) for scopes, the check-run
fallback, and why a missing CodeQL check proves nothing.

## Canonical Review-Thread Queries

Read [review-threads.md](references/review-threads.md) before fetching,
counting, replying to, or resolving threads.
Before merging, the count must return `{"unresolved": 0, "overflow": false}`.
Non-zero `unresolved` or `overflow: true` means threads remain.

Use `resolveReviewThread` and `addPullRequestReviewThreadReply`.
Never use `resolvePullRequestReviewThread` (does not exist) or
`addPullRequestReviewComment` (creates a new comment).

## Canonical Owner-Wide PR Manifest

```bash
gh search prs --owner <OWNER> --state open --limit 200 --json repository,number,title,createdAt,author,isDraft,url
```

An app installation token limits the manifest to repositories in that installation.
State that coverage limit in any sweep or status report.

## Canonical PR Status Summary

Do NOT define local output formats in individual skills — one authoritative format
covers all PR status output: titles, emoji mapping, status tags, data queries,
"affected repos", merge command:
[pr-status-summary.md](references/pr-status-summary.md).

## Heredoc Body Pattern

Heredoc bodies for `gh pr edit`, `gh pr create`, `gh issue comment`; never
`--body-file`: [query-shapes.md](references/query-shapes.md#heredoc-body-pattern).

## Related Skills

- **pr-standards** (github-workflows) — PR creation guards, issue linking
