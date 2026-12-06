---
name: delegation-ladder
description: "Describes how the maintainer's delegation hook places every spawn: task tags, route lines, refusals and verification rules.
  Use when tagging, sending or checking delegated work on the maintainer's own setup."
---

# Delegation ladder

The routing statement is AGENTS.md, 'Delegation routing', in the shared instructions repository. This skill does
not restate it. The hook places every spawn. The sections below say what the hook does, how to tag a task and how
to check a result. Shared doctrine: `prompt://dryvist/auto-ai-agent/model-delegation`.

- Codex qualifies while `codex-quota` exits 0 (more than 5% left).
- Complicated bulk and mandatory auth, secrets, router, memory and cluster topics name `[class: bulk-complex]`.
- A public sandbox takes only obvious, definitely non-sensitive coding in public repos. Its output is a ready PR.
  Leak-scan it before merge. Never auto-merge it.
- Antigravity (`agy`) runs Hydrogen at `medium` effort (`--model gemini-4-hydrogen-medium --effort medium`), ranked
  below Codex and all other subscriptions wherever Codex is eligible.

The hook ranks the eligible executors at call time, as described below. The `agent-route` helper does not read quota:
it reports a route from the hook's ladder data.

| Kind | Sandbox eligibility | Use |
| --- | --- | --- |
| `code` | Public coding tasks | Implementation |
| `private` | Ineligible | Private tasks |
| `other` | Ineligible | Reads, triage, summaries, review and planning |

## Dispatch and completion

See [Dispatch and completion](references/dispatch.md) for the full dispatch and completion procedure.

## Second-opinion review (agy)

See [Second-opinion review](references/second-opinion.md) for the non-interactive call.

## Verification

Never ask an executor to merge or approve a gate. A shipping Codex worker holds
one credential scoped to the repository its task names, supplied by the operator's
launcher and never by the brief. The trusted lead verifies the exact PR,
repository, base branch, diff, checks, and head SHA
before any merge. Classify the complete input before submission and leak-scan
the output before merge. Apply the prohibited-content rule to every executor
and second-opinion reviewer.

## Related skills

- **delegate-to-ai** (ai-delegation) — generic delegation guidance.
- **local-subagents** (ai-delegation) — local model menu and call contract.
- **multi-model-review** (ai-delegation) — independent review and synthesis.
- [Maintainer-specific routing and executor contract](references/estate-routing.md).
- [Dispatch and completion](references/dispatch.md).
- [Second-opinion review](references/second-opinion.md).
