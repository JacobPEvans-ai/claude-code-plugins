# Gate Diagnostics

Read this for `BLOCKED` with green checks, `mergeStateStatus` values, or errors
from the [canonical alert count](../SKILL.md#canonical-code-scanning-alert-count).

## PR blocked with all checks green

Inspect the full branch rules and repository rulesets to identify non-check
merge gates (such as `update` bypass-only rules or external `workflows` rules).
Replace `<OWNER>`, `<REPO>`, `<BASE>`, `<RULESET_ID>` before running:

```bash
gh api repos/<OWNER>/<REPO>/rules/branches/<BASE>
gh api "repos/<OWNER>/<REPO>/rulesets?includes_parents=true"
gh api repos/<OWNER>/<REPO>/rulesets/<RULESET_ID>
```

## Code-scanning alert query: 403 handling

**Never collapse every error to `0`.** Two very different conditions both return
**HTTP 403**, so branch on the message, not the status code:

| Message | Meaning | Correct result |
| --- | --- | --- |
| `Code Security must be enabled...` | Scanning is off — there are genuinely no alerts | `0` |
| `Resource not accessible by integration` | The token lacks the scope — the query answered nothing | **fail loudly** |

Treating the second as `0` turns a missing permission into a clean bill of
health, which is how an unreviewed PR passes an alert gate.

## Required token scopes

A 403 here is a credential problem, not a repository problem:

- GitHub App installation tokens need **`security_events: read`**. `checks` and
  `statuses` only expose an analysis's pass/fail rollup, never the alerts.
- Classic PATs need the `security_events` scope (`repo` alone is not enough on
  private repos).

## Fallback when the scope is unavailable

If you cannot get that scope, read the check run instead of guessing — this
reports whether the analysis passed, though not the individual alerts:

```bash
gh pr view <PR_NUMBER> --repo <OWNER>/<REPO> --json statusCheckRollup \
  --jq '[.statusCheckRollup[]? | select(.name|test("CodeQL|Analyze"))
         | "\(.name)=\(.conclusion // .status)"] | join(" ")'
```

## Missing CodeQL check is not proof of no scanning

Absence of a CodeQL check does not prove code scanning is disabled: it is often
enabled through org-level **default setup**, which adds check runs to the PR
without any workflow file in the repo. Grepping `.github/workflows` for
`codeql.yml` will miss it.

## Readiness gate: merge-state values

NOT-ready `mergeStateStatus`: `BEHIND`, `BLOCKED`, `DIRTY`, `DRAFT`, `UNKNOWN`.
`UNSTABLE` blocks unless caused solely by a cancelled advisory check, with every
required check and all other gates passing — a cancelled advisory is not red CI.
Use the per-check comparison in the [PR pipeline](pr-pipeline.md).
