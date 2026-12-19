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
| `private` | Untrusted rows ineligible; trusted local rows allowed | Private coding |
| `simple` | Trusted local first | Well-defined coding |
| `other` | Ineligible | Reads, triage, summaries, review and planning |

## Dispatch and completion

See [dispatch-and-completion.md](references/dispatch-and-completion.md) for the full
dispatch and completion reference: eligibility, placement order, quota,
sandbox coding, outcome tracking, the permission judge, and `agent-route` usage.

## Second-opinion review (agy)

Antigravity (`agy`) is both the lowest subscription executor rung on the ladder
and an independent second-opinion reviewer for a high-risk diff. Use it on
public repos and on trusted repos the operator names.

Non-interactive call, checked with `agy --help`:

```sh
agy -p="Read <brief-file> and review the diff it names. Reply with findings only, one per line: SEVERITY | file:line | issue." \
  --add-dir <dir-holding-brief-and-diff> --model gemini-4-hydrogen-medium --effort medium --mode plan --output-format text
```

- `-p` takes its prompt as a value. It does not read stdin, so put the paths to
  the brief and diff inside the prompt, and pass their directory with `--add-dir`.
- Pass `--model gemini-4-hydrogen-medium --effort medium` explicitly. `agy models`
  also lists Claude models, which this policy forbids here.
- `--mode plan` is the flag agy documents for plan mode. Its help does not say it
  blocks writes, so the brief must also say not to edit.
- Read stdout and the exit code. A non-zero exit or empty reply is a failed
  review. Never report it as a pass.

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
