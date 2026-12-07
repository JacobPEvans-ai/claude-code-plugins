# jpe-ai-delegation

This plugin is specific to the maintainer's own setup and is not intended for general use.

## Skills

- **`/delegation-ladder`** - Apply the maintainer's executor ladder, eligibility rules, and verification steps
- **`/semaphore-converge`** - Ask the router's converge agent for a Semaphore preview, then run one confirmed template by id;
  no caller touches Semaphore directly
- **`/ask-clerk`** - Ask an app's clerk (`agent-<app>-clerk` on the router) to find, read or change records in
  Vikunja, YouTrack, Zammad or any app with a clerk; no caller touches the app directly

## Hooks

- **Spawn router and permission judge** - Apply the maintainer-specific policy documented in the delegation-ladder
  references; untagged spawns are classified on the on-host router's `small` alias and shell permission asks are judged
  on its `medium` alias, so neither utility call spends the Codex subscription
- **Codex eligibility** - When the metrics feed has no fresh Codex row, the hook reads the native `codex-quota`
  command instead (cached for four hours, failures for ten minutes) and skips Codex unless it exits 0 below the
  80-percent used threshold
- **No Claude rung** - No spawn runs on a Claude model: native custom agents take the executor ladder, and when no
  non-Claude executor answers the spawn is refused with `no non-Claude executor answered; nothing ran`, or, when an
  executor was cut off at its time limit, with that executor named as timed out and likely to have left partial work;
  every result and route line names each tried-and-failed executor with its reason; an
  `agent.spawn` hook denies tool-started and teammate subagent spawns
- **Background and time limits** - A spawn that omits `run_in_background` runs in the background where a person is at
  the prompt, as the Agent tool states, and is waited on in a `-p` or SDK run. A waited-on route ends inside the
  engine's `tool.call` limit: each attempt gets only the time its route has left, a queued call holds for its row, and
  a route out of time, or a hook the engine dropped, says so in the refusal. Network work is always waited on
- **Retired agent types** - A type named in the operator's `~/.config/ai-delegation/retired.json` is refused with
  the replacement command its entry names, before any definition is read or executor is called; the plugin ships
  no map, so a missing or malformed file retires nothing
- **Sandbox executors** - Qwen (`opencode-qwen`) ranks first for public coding, ahead of ZCode, OpenCode Go and Cursor
- **Route telemetry** - Route, started and outcome events also go to the session's telemetry collector when one is
  configured. A collector failure never changes the routed result

## Headless harness

- **Alias and child environment** - Harness rows accept only non-Claude, non-Anthropic aliases. Before launch, the hook
  builds a child environment and pins every model selector to the row alias. Anthropic API-key and OAuth credential
  variables are blank, the auth token is set to a local proxy placeholder, and Anthropic base URLs are rejected. The
  child tool allowlist omits `Agent` and `Task`.
- **Result checks** - After a successful run, the hook checks `modelUsage` for forbidden model names. A match is logged
  as a `violation` and blocks that row for the rest of the session. Raw chat-template tokens and `<tool_call>` or
  `<function_call>` tags are rejected; failed answers fall through without logging their text.
- **Model Context Protocol (MCP) agents** - Custom agents that declare `mcpServers` or `mcp__` tools run only on harness
  rows. The hook accepts stdio servers with absolute command paths and string arguments and environment values, passes
  their configuration with `--strict-mcp-config`, and allows only MCP tool patterns from the agent's `tools` list.
  Invalid MCP definitions or MCP tool declarations without server configuration are refused.
- **Network work** - Work that needs network access runs only on harness rows.
- **Code work** - Code for a public repository goes to the sandbox rows, which return a pull request, and skips the
  harness rows. Code for a private or unverified repository can run on the harness rows as well as Codex.
- **Known limit** - `modelUsage` reports the alias requested by the child, so the router's own fallback chain must be
  kept free of Anthropic models.

## Installation

Install it from this repository's marketplace as the [root README](../README.md#installation) shows; the
plugin name is `jpe-ai-delegation`.

## Usage

```text
/delegation-ladder
```

Run `scripts/agent-route <kind>` from the plugin root to print the first
eligible executor. Add `scripts/` to `PATH` to invoke it as `agent-route`.
`AGENT_ROUTE_CODEX_QUOTA=available|exhausted` replaces the Codex quota check
for tests.

Add `--command` to print the reported executor's worker command as one shell-quoted
line after the route, with `<prompt-file>`, `<output-file>`, `<owner/repo>`, `<prompt>`
and `<luna-model>` placeholders; Codex reads its prompt from stdin. The command uses the
writing sandbox (`-s workspace-write`, `--mode accept-edits`); read-only work uses
`-s read-only` and `--mode plan`. Executors without a worker CLI print
`no worker command: <executor>`.

## License

MIT
