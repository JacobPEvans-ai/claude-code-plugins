# ai-delegation

Claude Code plugin for delegating tasks to AI models, orchestrating premium-model work, and running autonomous maintenance loops.

## Maintainer-specific route

The executor route, eligibility rules, and routing hook for the maintainer's own setup ship in
`/delegation-ladder` from `jpe-ai-delegation`.

## Skills

- **`/premium-agent-orchestration`** - Reset to lean orchestrator mode: runs `/agentops:orchestrate`
  for dispatch and adds the decisions the parent keeps, when to hand work over, and how to keep the context small
- **`/fast-subagent`** - What text work to send, and one command that sends it to the
  router's fast-subagent role (capabilities `small` and `medium`); the router owns which
  backend answers and the fallback order, so a re-ranking never needs a redeploy
- **`/openrouter-models`** - Read the router's live menu, choose among hosted models by current price
  and context length, self-enforce a daily spend budget the router does not meter,
  and respect the free-tier prompt-logging caveat
- **`/delegate-to-ai`** - Superseded shim that points to `/agentops:orchestrate`
- **`/local-subagents`** - Superseded shim that points to `/fast-subagent`

`fast-subagent` and `openrouter-models` are written to be harness-agnostic: they
use only shell, `curl`, and `jq`, name no model ids, and read their endpoint from the
environment. Non-Claude harnesses consume them straight from this repository rather than
keeping a second authored copy, so the spend and egress rules cannot drift between them.

## Installation

Install it from this repository's marketplace as the [root README](../README.md#installation) shows; the
plugin name is `ai-delegation`.

Codex reads the same marketplace. `$premium-agent-orchestration` also needs the `orchestrate` skill from agentops:

```bash
codex plugin marketplace add JacobPEvans-ai/claude-code-plugins
codex plugin add ai-delegation@jacobpevans-cc-plugins
```

## Usage

```text
/premium-agent-orchestration
/fast-subagent
/openrouter-models
```

## License

MIT
