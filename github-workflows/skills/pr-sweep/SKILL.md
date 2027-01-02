---
name: pr-sweep
description: "Use when open PRs pile up in one repo or across an owner's repos; triage and drive them through repeated rounds until no open in-scope PR created more than 24 hours ago remains."
---

# PR Sweep

Drive open PRs to zero in repeated rounds: merge safe ones, repair cheaply
repairable ones, keep other stale PRs tracked (invariant 5).
`/prune-branches --sweep` is a different job (repo/worktree state). This skill
decides **which** PRs move and **in what order**; it never reimplements
merging — repairs go to `/finalize-pr`, merges to `/merge-pr` (method
resolution owned there: pass no method flag, state no default).
Branch and PR-target conventions follow the
[Git Town rule](https://github.com/jpe-ai-agents/ai-llm-prompts/blob/main/auto-ai-agent/instructions/agentsmd/rules/on-demand/git-flow.md).

## Completion contract

- Complete only when a fresh end-of-round query returns zero open in-scope
  PRs older than 24h (`createdAt`). Nonzero = round boundary, not completion;
  younger PRs may be triaged opportunistically, never block completion.
- Report the stale count at the start and end of each round.
- Blocked on a human, the run still continues: batched ask, scheduled next
  round (Phase 6), same workers.
- Phase 5 validation before the end-of-round query; a merge is not done until
  its required post-merge validation passes.

## Invariants

1. **Triage is read-only, confers no merge authority.**
2. **Merge only against an execution order pinning the head commit**; head
   moved since triage → order void, re-triage.
3. **Serialize within a repo; parallelize across repos** — ordering, base
   diagnosis, repo-wide gates are per-repo.
4. **Cap concurrent merges globally** (default 2–3).
5. **Every stale PR has exactly one owner, next action, and wake condition at
   every round boundary.**

Re-query before classifying. [Merge state is computed lazily](references/sweep-mechanics.md#merge-state-is-computed-lazily).
Never act on lists from earlier in the session.

## Scope

- `/pr-sweep` — the current repo only.
- `/pr-sweep --org <owner>` — the owner's repos, **all authors**.
- `--author <login>` — optional filter; never default to "mine" (app install
  tokens may carry no user identity — a self-filter silently returns nothing).
- [Claude projects](references/sweep-mechanics.md#claude-project-route) use one
  project thread per repo instead of local fan-out.

Use **gh-cli-patterns**. List PRs and state the count before acting.
Every `MERGE` verdict must pass the
[canonical PR-readiness gate](../gh-cli-patterns/SKILL.md#canonical-pr-readiness-gate)
including zero unaddressed feedback items and all required checks reported. The
[PR feedback ledger](../gh-cli-patterns/references/pr-feedback-ledger.md)
governs all feedback kinds.

## Phases

Begin each round with the [cadence gate](references/dispositions.md#round-loop-and-cadence)
and report the starting stale count. Run all seven phases in order.
Workers fan out in Phases 1 and 3. The lead runs 0, 2, and 4–6.

- **0 — Manifest (lead).** Enumerate repos × open PRs via the
  [owner-wide manifest query](../gh-cli-patterns/SKILL.md#canonical-owner-wide-pr-manifest),
  state token coverage limits, and report open and stale counts.
  [Probe spawning](references/sweep-mechanics.md#working-with-workers) on the smallest PR first,
  then launch one worker per repo in parallel. Run solo if spawning fails.
- **1 — Triage (workers, parallel, read-only).** Classify every stale PR +
  opportunistic younger ones; note repo-level conditions (broken base,
  repo-wide gate, CI-fix state); gather GitHub/local/session evidence per
  [references/dispositions.md](references/dispositions.md); emit the
  [worker-report schema](references/sweep-mechanics.md#worker-report-schema-phase-1--lead)
  — one line per PR, never prose; no writes.
- **2 — Approval (lead, one round).** Batch all escalations into one ask per
  round using the
  [escalation paragraph format](references/sweep-mechanics.md#escalation-paragraph-format)
  (no diffs). Issue per-repo execution orders pinned to `(PR number, head OID)`
  with ordering constraints.
- **3 — Execute (workers).** Same worker, by message (keeps triage context).
  Per repo, serially: take a merge-budget slot, assert head OID unchanged,
  `MERGE` → `/merge-pr` (or [hand off to the lead](references/sweep-mechanics.md)), hold the
  slot through Phase 5 validation. `FIX` → `/finalize-pr`, then re-triage this
  round; `REVIVE`/`CLOSE`/`HANDOFF` follow
  [dispositions.md](references/dispositions.md).
  Defer `CLOSE` if a comment guard blocks.
- **4 — Verify (lead).** Read back each action and record merge times, target
  bases, closed evidence, revive pushes, and acknowledged hand-offs. Keep
  every merged PR in the validation queue.
- **5 — Validate (lead).** Use an event-driven monitor for [post-merge CI](references/sweep-mechanics.md#post-merge-verification)
  on the base. Attribute results by timestamp against merge time. On a Git Flow repo
  with `develop` ahead of `main` after merges: run `/promote-release`, then
  the repo's documented end-to-end or deploy check, and move the consumer
  deployment file per the promotion follow-through contract. Done only once
  these pass; failures → FIX/ESCALATE, round stays active.
- **6 — Re-enter (lead).** Re-query open in-scope PRs, count stale (>24h):
  zero → final report; else refresh the ownership ledger from fresh worker
  evidence, ≤ one batched human ask, schedule the next round per the cadence
  rules, continue the same workers.

The lead blocks only at Phase 2 and Phase 4–6. Workers re-derive repo details,
not the lead.

## Classification

Exactly one verdict per PR; rank up when unsure.

| Verdict | When | Action |
| --- | --- | --- |
| **MERGE** | Canonical gate passed; low blast radius or approved escalation. | `/merge-pr`, then Phase 5. |
| **FIX** | One `/finalize-pr` from the gate (stale deleted-workflow checks, title/diff mismatches: [dispositions.md](references/dispositions.md#verdict-evidence-rules)). | Repair; re-triage this round. |
| **REVIVE** | Unpushed commits on a local branch/worktree complete the PR; no live session owns it. | Push only from a branch this session owns; re-triage. |
| **CLOSE** (superseded / merged-elsewhere / obsolete / empty) | Positive evidence only: empty diff against base, every commit's patch-id already on base, a named merged PR supersedes it, or the change's target no longer exists. | Comment with evidence, close, then delete the remote branch and matching local branch/worktree through `/prune-branches`. |
| **HANDOFF(session)** | A live session owns the branch. | Message, require ack; track until closed. |
| **ESCALATE** | Human judgment or a gate required. | One batched ask per round; keep tracked. |

CLOSE never rests on age or "could not reproduce". A linked merged PR counts only when it
settles the claim, and a person's statement that the claim still holds keeps the item open.

## Never auto-merge

- Never merge a draft or bypass failing checks. Repair failures or route to ESCALATE/HANDOFF.
  Drafts, merge conflicts, or non-infrastructure check failures route to ESCALATE
  unless a one-step repair qualifies as FIX.
- Promotion PR into a production branch: ESCALATE and `/promote-release`.
- Auth, secrets, migrations, permissions, live infra: ESCALATE; lead decides.
- Never close or merge a PR with a human "do not merge" or "do not close",
  a prior refusal, or a review-gate label such as `needs-lead`. ESCALATE it.
  Route `human:review` to the [second-reader disposition](references/dispositions.md#verdict-evidence-rules)
  instead of review-gate escalation.
- `/merge-pr` refusal: ESCALATE, reason verbatim.
- Another session actively working: HANDOFF. A gate needing human approval the
  sweep cannot give: ESCALATE.

Every route has an owner, next action, and wake condition. Nothing ends in a
terminal hold.

## Report

Emit the [final report](references/sweep-mechanics.md#round-report-template) only
when the fresh stale count is zero. Intermediate rounds emit a round report and
ownership ledger. File follow-ups per the project's issue-routing convention.
