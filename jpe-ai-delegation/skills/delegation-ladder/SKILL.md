---
name: delegation-ladder
description: "Describes how the maintainer's delegation hook places every spawn: task tags, route lines, refusals and verification rules.
  Use when tagging, sending or checking delegated work on the maintainer's own setup."
---

# Delegation ladder

The binding routing statement is `AGENTS.md, 'Delegation routing'` in the shared instructions repository; this skill
does not restate it. It explains hook behavior, task tags and result checks. Shared doctrine:
`prompt://dryvist/auto-ai-agent/model-delegation`.

- The externally launched Codex lead uses the latest listed stable Sol at `xhigh`; the hook launches only Luna workers at `xhigh`.
  Resolve each family from `codex debug models` at runtime: select the highest semantic version (including major-only versions)
  among `visibility=list` slugs ending exactly `-sol` for the lead or `-luna` for workers. Exclude mini and preview variants.
  Never use `config.toml`, a hard-coded version, or a cache-file fallback. A failed or empty catalog stops lead discovery
  and falls through the worker ladder. The ladder still selects workers; the hook never launches Sol.
- Codex qualifies only with a usable quota reading below 100% used; `codex-quota` refusals or unknown readings do not qualify.
- Complicated bulk and mandatory auth, secrets, router, memory and cluster topics use `[class: bulk-complex]`.
- Public sandboxes accept only obvious, definitely non-sensitive coding in public repos and return a ready PR. Leak-scan before merge. Never auto-merge.
- Antigravity (`agy`) is below subscriptions; omit `--effort`. Operator's Nix
  sets `AGY_MODEL` from the model registry to the agy guard's allowed model.
  Executor routing is automatic; briefs don't pick it.

The hook ranks eligible executors at call time. `agent-route` does not read quota; it reports a route from the hook's ladder data.

| Kind | Sandbox eligibility | Use |
| --- | --- | --- |
| `code` | Public coding tasks | Implementation |
| `private` | Untrusted rows ineligible; trusted local rows allowed | Private coding |
| `simple` | Trusted local first | Well-defined coding |
| `other` | Ineligible | Reads, triage, summaries, review and planning |

## Dispatch and completion

The lead classifies all payload context (attachments, diffs, logs and conversation) before dispatch and uses placeholders
for sensitive systems. The hook screens inline content locally before any classifier or executor, but cannot inspect
attachments or worker-readable files; keep prohibited content out of executor-accessible context.

Codex routing follows `AGENTS.md` → 'Delegation routing' in the shared instructions repository. Plan, design and
architecture reviews and `Explore`/`Plan` agents use the `plan` or `deep` class with a read-only sandbox. Explicit
class tags select these routes; mandatory bulk-complex topics override model selection but preserve an explicit
`plan`/`deep` sandbox. Explicit models, named agents and worktree isolation cannot bypass the ladder. Isolated Codex
tasks use a detached worktree whose path is returned for review. Custom-agent instructions are preserved; namespaced
plugin agents resolve from the installed-plugin registry, and missing definitions stop dispatch. A type retired by
the operator stops dispatch before reading its definition or calling an executor and names its replacement command.
The `~/.config/ai-delegation/retired.json` JSON object maps types to commands; read it once per session, drop and log
malformed entries. The plugin ships no map, so a missing or unreadable file retires nothing.

The hook places each task in this order and logs one JSON `route` line per
decision to `~/.claude/ai-delegation.log`. It also appends one JSON
`agent_launch` end line per routed child attempt and one with executor `none`
when routing stops:

1. **Eligibility.** On-host aliases, Codex, agy and trusted local rows may see private work. Qwen Code Qwen Cloud
   (`untrusted-job --tool qwen-code-qwencloud`), OpenCode Qwen Cloud (`--tool opencode-qwencloud`), ZCode
   (`untrusted-job --tool zcode`), OpenCode Go (`--tool opencode`) and Cursor (`--tool cursor-agent`) accept only
   non-sensitive `[task: code]` in a verified public repo. Repository visibility verdicts, public or private, cache for
   one hour; API errors are never cached. Cache data
   is in plugin data or `~/.claude/ai-delegation-visibility.json`.
   The client prefers `untrusted-job`, falls back to `zcode-job`, and retries Qwen Cloud once with its legacy tool
   name on an unknown-tool error. `[class: simple]` tries `qwen-code-local`, `opencode-local`, Codex, agy, then public
   Qwen Code. Public coding tries Qwen Code Qwen Cloud, OpenCode Qwen Cloud, ZCode, OpenCode Go, Codex, Cursor, agy, then
   local Qwen Code. Private coding tries Codex, agy, then local Qwen Code. ZCode and Qwen Cloud rows use the `zcode` and
   `qwencloud` quota series for ranking when present. Qwen Cloud gets `AGENT_MODEL=qwencloud-fast` for `[class: simple]`,
   `qwencloud-max` for complex/reasoning work and `[effort: max]`, otherwise `qwencloud-balanced`.
   Clean, pushed repos use the homelab job with `--profile trusted-local`; dirty or unpushed Mac paths run `qwen` or
   `opencode` locally with `AI_LOCAL_CLI_ROUTER_KEY`, or through the host's `AI_LOCAL_CLI_KEY_COMMAND` when the key is unset.

   A row runs only if it meets all job needs. Absolute local paths and worktrees require a local workspace, which public
   sandboxes lack. `[needs: network]` with `[repo: owner/repository]` requires repo egress: a Codex row with an operator
   ship launcher or a public sandbox for a public repo. `[needs: network]` alone requires open-web access; no executor
   offers it, so the spawn is refused. Read-only GitHub work uses `[task: code] [repo: owner/repository]`
   without `[needs: network]`. A shipping Codex worker starts empty, clones the tagged repo, commits through
   the GitHub API (signed), and opens a draft PR; it never sees the caller's checkout, so push a local branch first.
   For an existing PR branch, name an existing worktree or use worktree isolation; sandbox jobs clone the default branch,
   so their brief must tell them to fetch the PR branch. Routed CLI children use event mode: no first event within 60
   seconds means `no_start`; check-ins every five minutes track output, Codex session records and worktree state, and
   three empty checks mean `stalled` before the four-hour backstop. Each start logs `started`.
2. **Local.** Generic, non-isolated, non-code `[class: text]` work goes to on-host `small`, or `local-only` for a larger
   prompt. Generic spawns lacking a recognized class or `[task: code]` tag are classified once by `small`: `text` takes
   this rung, `code` enables sandboxes, and `other` leaves routing unchanged. Recognized tags override classification;
   failure means `other`. Explicit class
   tags except `text` skip classification and this rung. Put all task text in the prompt; the model has no tools. The
   estimate (characters / 3.5 + 2048 output tokens) must fit 60% of the alias context from router `/model/info`. Empty,
   length-cut, error, timeout or chat-template markup (even one-sided) falls through.
3. **Subscriptions.** Query `AGENT_QUOTA_QUERY_URL` once for the instant `agent_quota_used_percent`,
   `agent_quota_window_seconds` and `agent_quota_reset_timestamp_seconds` series, grouped by `executor` and `window`.
   The plugin has no default: unset means unknown quota and no request. Only the exact selector string is admitted.
   For an https URL, a token file named by `AGENT_QUOTA_TOKEN_FILE` supplies one trimmed token with no whitespace or
   control characters; send it as `Authorization: Bearer` at call time and never log it. Otherwise send no header. The
   hook reads once per session with a 3-second timeout including token read, then refreshes in the background every
   10 minutes. Unreachable store, timeout, non-OK status (including 401/403) or bad JSON means `quota_unreachable`;
   samples older than 15 minutes mean `quota_stale`, and missing series mean `quota_missing`. Never score unknown as
   empty or full; list reasons under route `quota_unknown`. Drop executors with a live window at 95% or more. Rank
   promotions by pace, remaining rows by pace, then agy; foreground and background share eligibility/ranking. Within a
   pace group, readings rank by distance (furthest below, least above); missing readings rank by price × peak
   multiplier (lowest first), then table order.

   Rows in `hooks/lib/policy.ts` define transport, trust and `private_ok`. `~/.config/ai-delegation/executors.json`
   (JSON array) overrides by `id` and adds rows; log and drop invalid rows. Only subscription-trusted rows may set
   `private_ok`; sandbox rows always use `sandbox-public` and false. `kind: "promotion"` requires `expires`; transports
   are `codex`, `agy`, `sandbox` or `router-chat`. `router-chat` handles only local-rung work (`[class: text]`, never
   `[task: code]`) through the same `LITELLM_LOCAL_BASE_URL` call and size gate. Unpaid rows must name on-host alias
   `small` or `local-only` and be subscription-trusted with `private_ok`. `billing: "paid"` may name any router model,
   requires finite positive `budget_daily_usd` (documents the router key's daily cap; the hook does not compare it) and
   `budget_key` (key alias), and cannot be `private_ok`. Paid rows serve public work only while that alias's
   `litellm_remaining_api_key_budget_metric` is fresh and above zero in the quota result. None dispatch today: text
   lacks a public marker and code never reaches `router-chat`. When set, `AGENT_ROUTE_SANDBOX_TOOLS` limits sandbox
   tools; unset enables every table row's tool. Each `route` lists skipped rows with reason `ineligible`, `exhausted`,
   `expired`, `not_installed`, `failed`, `recent_failures`, `budget_unknown` or `budget_spent`.
4. Executor failure, empty answer or unknown quota falls through. If none answers, refuse with
   `no non-Claude executor answered; nothing ran` and route reason `stopped`. When a child times out, stalls, or reaches
   the backstop, name each executor in
   `no non-Claude executor answered; <executor> timed out and may have left partial work`, and include uncommitted
   paths from `git status --porcelain` in its work directory for the lead to inspect before retrying. A skipped
   `recent_failures` executor adds `Retry after <time>.` (earliest cooldown end, ISO 8601 UTC) and `retry_after_ms` to
   the route. If earlier executors ran, put `[fell through: <executor>: <reason>; ...]` immediately above the result
   footer and include the same executor-keyed `reasons` map in the route. Detached routes record `background_job`.
   Only forbidden models, retired agent types, prohibited payloads, or a sandbox job that might still open a PR stop
   routing early.

For sandbox coding, tag `[task: code] [repo: owner/repository]`; a public-repo tag alone does not establish coding.
Untrusted sandboxes accept public repos only; trusted local rows may take private repos. Verify the returned PR is
open, non-draft and for the requested repo. Without one, read `untrusted-job status <job>` every 30 seconds until the
job ends, then verify its PR. A trusted-local job that ends with an answer and no PR ends `answered`: return its answer. If any
other job opened none, continue to the next eligible executor, set `fell_through_from`,
record its reason in `reasons`, and mark `skipped: failed`. A complete dispatcher answer with no job submitted nothing and falls
through likewise; a truncated answer may hide a job, so stop. Every route carries the loaded plugin's `hook_version`.
A `cancelled` job stops routing and
writes outcome plus route reason `sandbox job cancelled`. If it has no `end` when the wait stops,
the handoff fails; inspect before retrying.

Routes list sandbox jobs under `jobs` with `job`, `repo`, `executor` and `started_ms` (clock just before start). When a
later placement considers a sandbox, read the last 128 KiB of the decision log; truncation means no history. In at
most 3 seconds, check status for up to five recent jobs without outcomes; for each ended job write `outcome` with
`job`, `repo`, `executor`, `end`, `ended_ms` and, if ended without a PR or an answer, `reason: job <end state>`. Set `ended_ms` to
start + duration, never later than observation; without duration use observation time. Keep no separate store: read
outcomes from the log, count one per job and ignore entries over a minute in the future. For a repo, skip an executor
as `recent_failures` when at least two of its last three ended jobs were `no_commit`, `timeout`, `rate_limited` (including
budget exhaustion), `refused` or `failed`. Cool down for 60 minutes after the newest failure's `ended_ms`, or until the UTC hour
ends for `rate_limited`.
Failed-start status reads stop after 15 seconds. Routed child attempts also log one `outcome` (`executor`, `end` of
`ok|failed|timeout|cancelled`, `ended_ms`), never prompt/answer text. Outside-signal stops (for example, session
restart) are `cancelled`, not executor faults, and do not count toward cooldown. Across repos, three failures or
timeouts in 60 minutes with no newer success skip the executor for 30 minutes after its newest failure. The hook
never merges; leak-scan the exact PR head before any human merge.

The permission judge uses the on-host `medium` alias through the same local chat endpoint as the text rung; it does not
spend Codex quota. `[class: text]` spawns go to the local rung; `[class: simple]` starts trusted local coding. Supply all
required text in the prompt. Work needing repository access, edits, tests or other tools continues to a tool-capable
executor. Coding tags, custom agents, `Explore`, `Plan` and isolated tasks never take the local rung. The hook
classifies untagged spawns on the on-host `small` alias; each `route` line records its sorted parsed `needs` list,
`kind` as `text`, `code` or `other`, and `source` as `tag`, `classifier` or `none`.

Run `agent-route <code|private|simple|other>` from the plugin root to inspect a
route. `code` means public coding, `private` means trusted coding, and `simple`
means well-defined coding; use `other` for read-only
work even in public repos. The helper reports a route; it does not dispatch or
verify the repository. Test overrides are `AGENT_ROUTE_CODEX_QUOTA=available|exhausted`,
`AGENT_ROUTE_SANDBOX_TOOLS` (space-separated tool ids), `AGENT_ROUTE_SANDBOX_AVAILABLE=yes|no` and
`AGENT_ROUTE_AGY_AVAILABLE=yes|no`.

## Second-opinion review (agy)

Antigravity (`agy`) is both the lowest subscription executor rung on the ladder
and an independent second-opinion reviewer for a high-risk diff. Use it on
public repos and on trusted repos the operator names.

Non-interactive call, checked with `agy --help`:

```sh
agy -p="Read <brief-file> and review the diff it names. Reply with findings only, one per line: SEVERITY | file:line | issue." \
  --add-dir <dir-holding-brief-and-diff> --model "${AGY_MODEL:?}" --mode plan --output-format text
```

- `-p` takes its prompt as a value. It does not read stdin, so put the paths to
  the brief and diff inside the prompt, and pass their directory with `--add-dir`.
- Pass `--model "${AGY_MODEL:?}"` explicitly and omit an effort flag. `agy models`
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
