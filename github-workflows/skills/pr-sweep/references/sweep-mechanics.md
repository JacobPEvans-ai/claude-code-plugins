# Sweep Mechanics

Diagnosis and orchestration detail for `/pr-sweep`. Load when running a sweep
that spans more than a couple of PRs. Command shapes come from
**gh-cli-patterns**; nothing here restates them.

## Part 1 — Triage mechanics

### Merge state is computed lazily

`mergeable` and `mergeStateStatus` return `UNKNOWN` on a first query. The
query itself triggers computation; a second query returns the truth. Classify
on the second read. A single pass mis-buckets PRs and sends workers to repair
things that were never broken.

### `UNSTABLE` is not `BLOCKED`

They are different problems and want different responses.

| State | Means | Response |
| --- | --- | --- |
| `CLEAN` | Nothing outstanding | MERGE candidate |
| `UNSTABLE` | A non-required check is red; the merge is still permitted | Judgment: is the red check meaningful to this change? |
| `BLOCKED` | A branch rule is unsatisfied | Use the [canonical PR-readiness gate](../../gh-cli-patterns/SKILL.md#canonical-pr-readiness-gate); report any required check that never reported by name |
| `DIRTY` | Conflicts | FIX or ESCALATE |

An unresolved review thread or any other unaddressed item in the
[PR feedback ledger](../../gh-cli-patterns/references/pr-feedback-ledger.md)
is a **FIX**, not an ESCALATE. Process the feedback through `/resolve-pr-threads`;
resolve a thread only after its feedback is answered, never to clear a gate.

### `BLOCKED` with every check green

When `mergeStateStatus` is `BLOCKED` while every reported check is green, inspect
branch rules and rulesets per **gh-cli-patterns**. Known causes:

- An `update` rule (only bypass actors may merge into the branch, so the sweep's
  token cannot merge any PR there).
- A `workflows` rule requiring a workflow from another repository that never
  reports on the PR.

`gh pr merge` then fails with `"the base branch policy prohibits the merge"`.
Classify as a repo-wide gate: emit **one** `ESCALATE` per repo naming the
ruleset, not one per PR. Never pass `--admin`.

### Cancelled is not failed

Read the failing job's log before diagnosing. A job that ends with
`The operation was canceled` after its assertions passed is infrastructure:
re-run the failed jobs once (`gh run rerun <id> --failed`) and watch the run.
Automation may merge the PR as soon as it turns green, so re-query before
merging.

### Status rollups go stale

A PR showing a failed check may already have been fixed by a later commit.
Re-read current status before doing any repair work. Sending an agent to fix
an already-fixed problem is a common and expensive miss.

### Correlated failures mean the base is broken

If two or more independent PRs fail the **same** set of checks, suspect the
base branch, not the PRs.

1. Prove it: run the workflow against the base branch itself, with no PR
   involved. If it fails there, the PRs are inheriting it.
2. Decide per PR on that evidence. A PR whose own new tests pass and whose
   files do not touch the failing area is usually still safe.
3. Verify afterwards by comparing failing **sets**, not red-versus-green. The
   question is "did the set shrink from 7 to 6", never "is it green".
4. Emit **one repo-level finding**, not N identical per-PR escalations.

### Repo-wide gates block their own fix

Some checks scan the whole tree rather than the diff. One violating file then
fails every PR in the repo — including the PR that fixes it. This inverts the
normal order:

- The fix lands **first**, in its own small PR, before anything else can go
  green.
- Compute headroom against what in-flight PRs will add, not just current
  state. A fix that lands exactly at the limit re-breaks on the next append.
- Never satisfy the gate by adding the file to an ignore list. If the project
  has already made that exclusion somewhere authoritative, duplicating it
  locally is both a suppression and a second source of truth.

### Merged content can fail what neither side fails

A promotion or long-lived branch can trip a per-file limit that **both**
branches pass individually, because both edited the same file. Measure the
**merged** content, not either side. Reproduce locally with a no-commit merge
before concluding anything.

### Infrastructure failure has a signature

Learn it — it is the one case where re-running is correct rather than
merging around a red check:

- Job conclusion is `failure`, but **zero steps** are marked failed.
- The key step's conclusion is `null` — it never reported.
- Log retrieval 404s (the log blob does not exist).
- Often several jobs die at once, on different runners.

That is a lost or killed runner. Re-run the failed jobs. Corroborate
mechanically first: do the failing jobs even touch the changed code? If they
do not, and the one job that *does* exercise it passed, the case is strong.
Never merge around a red check on a hunch — either it re-runs green, or it
goes to ESCALATE.

Capacity is finite: launching many merges at once can itself take runners
down. That is what the global merge budget prevents.

`CLOSE` requires an evidence comment. If a local pre-publish guard blocks
comments (for example, its judge is unavailable), defer the close to the next
round and record it as an infrastructure finding — never close without the
comment.

### CI-fix automation state

During triage, record whether the repo's CI-fix workflow ran for a blocked PR
and its outcome:

- **skipped:** its enable variable is not `'true'` or its trigger event did not
  match.
- **dry run:** dry-run stays on unless the dry-run variable is exactly `'false'`.
- **handed off:** the fixer does not commit patches under `.github/` and leaves
  an artifact instead.
- **absent:** no CI-fix workflow exists.

Report this under `Repo findings` with the exact variable to set; do not set
repository variables from the sweep.

### Post-merge verification

- **Wait** for merge-triggered CI before declaring anything clean. Checking
  too early reads pre-merge runs and proves nothing.
- Attribute every red by **timestamp against merge time**. Reds that predate
  the sweep are not the sweep's.
- A job that fails while its downstream publish step merely *skips* produces
  no visible signal. Surface it as a finding rather than letting it pass.

### Phase 4 closeout record

Read back each executed action and record: merge times, target bases, closed
evidence, revive pushes, and acknowledged hand-offs. Keep every merged PR in
the validation queue until its Phase 5 validation passes.

## Part 2 — Parallel protocol

### Worker report schema (Phase 1 → lead)

Per repo, one block:

```text
repo: <name>   default-branch: <name>   open: <count>
PRs:
  <#N> <verdict> — <title> | <state> | age=<hours>h owner=<session|none> | +<a>/-<d> f=<files> | <reason or question>
repo-findings:
  <broken base | repo-wide gate + required order | CI-fix state | infra failure | none>
```

Verdicts are `MERGE` / `FIX` / `REVIVE(branch)` / `CLOSE(evidence)` /
`HANDOFF(session)` / `ESCALATE(question)`. Nothing in this block authorizes a
write.

### Execution order schema (Phase 2 → workers)

```text
repo: <name>
  merge: <#N> head=<OID> [after:<#M>]
  fix:   <#N> head=<OID>
  revive: <#N> head=<OID> branch=<local-branch>
  close: <#N> head=<OID> — <evidence>
  handoff: <#N> → <session>
  escalate: <#N> — <question>
```

The `head` OID is the safety mechanism. At merge time the worker re-reads the
head and aborts that item if it moved — someone pushed, and the triage that
justified the merge is stale. Void items return to triage; they are never
merged on the old evidence.

**Why this exists:** an approval sent as advice can be raced. A worker that
merges while the lead's decision is still in flight forces a fix-forward
follow-up. The phase boundary gates the write itself, so the race cannot
happen rather than being discouraged.

When a worker returns a `MERGE` verdict with the pinned head OID but cannot
merge, the lead merges with `gh pr merge <n> --squash --match-head-commit <oid>`
(merge method per `/merge-pr`), preserving invariant 2.

Rebasing a conflicted PR branch rewrites it (a force-push or
`gh pr update-branch --rebase`). If the session's permission layer denies
either, do not retry by another route: `ESCALATE` the PR as "needs rebase".
Prefer follow-up commits, which never rewrite a branch.

Where the base requires signed commits, every follow-up commit must be signed.
A commit built with git plumbing or by a sandboxed worker may be unsigned; the
lead amends it with `git commit --amend --no-edit -S` before the first push.

### Concurrency

- One worker per repo; launch all independent, ready repos in parallel. A
  worker that pushes holds a token scoped to its one repository. Executor
  routing and tag syntax live in `jpe-ai-delegation:delegation-ladder`.
- When workers cannot reach GitHub, split the work: the lead reads and pushes,
  and workers only edit a local worktree the lead prepared, named by absolute
  path.
- Within a repo, merges are strictly serial.
- A global merge budget (default 2–3) caps concurrent merge-triggered CI
  across all repos.
- Where the credential or locking model is per-repo, within-repo
  serialization is already forced; keep it regardless, because it also bounds
  blast radius.

### Working with workers

- **Reuse context.** Continue the triage worker into execution by message
  rather than spawning a fresh agent. The diagnosis it already did is the
  context the fix needs.
- **Probe before a wide fan-out:** send **one** worker for the smallest PR
  first and confirm it can read and write that repository before launching the
  rest; a failure every worker shares then costs one spawn, not a round. Keep a
  serial fallback if spawning fails.
- **Poll nothing.** Use event-driven monitors for CI completion, and batch
  status queries for many PRs into a single loop.
- **Require primary sources.** Delegates misattribute claims ("you said X")
  and will propose a banned shortcut with a persuasive justification. Ask
  where a load-bearing fact came from, and expect to say no.
- **Read summarizing diffs line by line.** A delegate condensing a rules or
  instructions file can silently invert a default — turning "most changes
  require this" into "when needed". Size and token checks do not catch
  semantic drift; only reading does.
- **Batch judgment calls.** Collect low-confidence decisions into one
  escalation round instead of interrupting per PR.

### Escalation paragraph format

One per PR, no diffs:

```text
<repo#N> — <title>. <+a/-d, f files>, <state>, <checks>. <One line on what
makes it uncertain.> Question: <specific yes/no>.
```

### Claude project route

On Claude projects, run one project thread per repository instead of the local
worker fan-out; see the
[claude-projects rule](https://github.com/jpe-ai-agents/ai-llm-prompts/blob/main/auto-ai-agent/instructions/agentsmd/rules/on-demand/claude-projects.md).

### Round report template

```text
PR Sweep — <scope> — round <n>
  Merged:     <repo#N> — <title>
  Fixed+merged: <repo#N> — <what was repaired>
  Closed: <repo#N> — <evidence>
  Revived: <repo#N> — <branch>
  Handed off: <repo#N> → <session> (ack <timestamp>)
  Validated: <repo#N> — <CI / promotion / e2e result>
  Escalated:  <repo#N> — <question> → <decision>
  Repo findings: <broken base | repo-wide gate | CI-fix state | infra failure>
  Open before → after: <b> → <a>
  Stale open (>24h) before → after: <b> → <a>
```
