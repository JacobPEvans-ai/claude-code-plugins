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
- **Nothing in the session prompt** - The router infers the kind of work and its repository, so a session makes a plain
  `Agent` call. Tags still win when present. A prompt that names no path belongs to the session's repository for the
  trusted local lane only; public sandbox coding needs a tag or a path in a verified public repository, while
  `[needs: network]` without a repository tag uses the web-research lane
- **Codex eligibility** - The hook skips Codex whenever the native `codex-quota` command refuses, whatever the metrics
  feed says. It keeps each answer for ten minutes. When the feed has no fresh Codex row, Codex runs only if
  `codex-quota` exits 0 below the 100-percent used threshold
- **No Claude rung** - No spawn runs on a Claude model of the session's subscription. The one Claude model is Sonnet inside
  `agy`, from its own pool, once agy's Gemini week is used up, and never for advice or a review. Native custom agents take the executor ladder, and when no
  non-Claude executor answers the spawn is refused with `no non-Claude executor answered; nothing ran`, or, when an
  executor was cut off at its time limit, with that executor named as timed out and likely to have left partial work;
  every result and route line names each tried-and-failed executor with its reason; an
  `agent.spawn` hook denies tool-started and teammate subagent spawns
- **Stopping a job** - A signal to the `codex` or `agy` process the hook spawned ends the job, and no other executor
  takes it over. A signal to one of its inner processes can come back as an ordinary exit, and then the next one does
- **Background and time limits** - A spawn that omits `run_in_background` runs in the background where a person is at
  the prompt, as the Agent tool states, and is waited on in a `-p` or SDK run. Background and waited-on spawns use the
  same eligibility and executor ranking; route telemetry records the generated background job id. A waited-on route ends inside the
  engine's `tool.call` limit: each attempt gets only the time its route has left, a queued call holds for its row, and
  a route out of time, or a hook the engine dropped, says so in the refusal. Network work is always waited on
- **Retired agent types** - A type named in the operator's `~/.config/ai-delegation/retired.json` is refused with
  the replacement command its entry names, before any definition is read or executor is called; the plugin ships
  no map, so a missing or malformed file retires nothing
- **Coding lanes** - Codex comes first, then the prepaid ZCode and Qwen Cloud plans, then the trusted local model, then
  the other subscriptions, and Antigravity last. Codex joins the other subscriptions while it is more than 14 points over
  its pace line. The prepaid plans are untrusted public lanes, so private work skips them. `[class: simple]` work starts
  at the trusted local model
- **Antigravity share** - Antigravity uses at most 14% of its week per UTC day. It does not run while its usage is
  unknown
- **Route telemetry** - Route, started and outcome events also go to the session's telemetry collector when one is
  configured. A collector failure never changes the routed result
- **Subscription usage** - The same collector receives `agent_quota_used_percent`, `agent_quota_window_seconds` and
  `agent_quota_reset_timestamp_seconds` for the Claude and agy windows. Claude's come from the session, agy's from
  `agy usage` on session start and measurements, at most once every ten minutes. Only percentages and times are sent
  and, for Claude, the account id from its settings file as the label `user_account_uuid`, never a login, name or
  address

## Installation

Install it from this repository's marketplace as the [root README](../README.md#installation) shows; the
plugin name is `jpe-ai-delegation`.

```text
/plugin install jpe-ai-delegation --marketplace JacobPEvans-ai/claude-code-plugins
```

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
and `<luna-model>` placeholders. Resolve `<luna-model>` at dispatch time from
`codex debug models`: select `visibility=list`, an exact `-luna` suffix, and the
highest stable semantic version (major-only versions count). Exclude mini and
preview variants. If the catalog fails or has no match, stop or take the next
eligible ladder executor; never read `config.toml`, a cache file, or pin a version.
Codex reads its prompt from stdin. The command uses the
writing sandbox (`-s workspace-write`, `--mode accept-edits`); read-only work uses
`-s read-only` and `--mode plan`. Executors without a worker CLI print
`no worker command: <executor>`.

The externally launched Codex lead uses the latest listed stable Sol at `xhigh`,
resolved from `codex debug models` with the same version and visibility rules and
an exact `-sol` suffix. The worker hook launches Luna at `xhigh`; it never launches
Sol. The executor ladder still selects workers.

## License

MIT
