# Delegation hook reference

Read this page to configure or debug the hook. [The delegation-ladder skill](../SKILL.md) covers daily use. The code in
`hooks/register.ts` and `hooks/lib/policy.ts` is the source for every rule here.

## Settings

| Setting | Effect |
| --- | --- |
| `AGENT_QUOTA_QUERY_URL` | Metrics store with the `agent_quota_*` series. No default; unset means unknown quota |
| `AGENT_QUOTA_TOKEN_FILE` | File with one bearer token for an https URL, read at call time and never logged |
| `AGENT_ROUTE_SANDBOX_TOOLS` | Limits the sandbox tools; unset enables every row's tool |
| `AI_LOCAL_CLI_ROUTER_KEY`, `AI_LOCAL_CLI_KEY_COMMAND` | Router key, or the command that prints it, for local coding on dirty or unpushed paths |
| `AGY_MODEL` | Antigravity model; the operator's Nix sets it from the model registry |
| `~/.config/ai-delegation/executors.json` | JSON array that overrides rows by `id` or adds rows; invalid rows are dropped and logged |
| `~/.config/ai-delegation/retired.json` | JSON object of agent type to replacement command; a missing file retires nothing |

In `executors.json`, only subscription-trusted rows may set `private_ok`, and sandbox rows never may. A `promotion` row
requires `expires`. A `billing: "paid"` row requires a positive `budget_daily_usd` and a `budget_key`, and serves public
work only while that key's remaining budget is fresh and above zero.

## Order

1. **Eligibility.** A row runs only if it may see the payload and meets every need. Absolute local paths and worktrees
   need a local workspace, which a public sandbox lacks. Private work uses only trusted local rows, Codex and
   Antigravity. Repository visibility is cached for one hour.
2. **Local text.** Generic text work goes to the on-host `small` alias, or `medium` for a larger prompt. An untagged spawn
   is classified once by `small`; a failed classification leaves routing unchanged. An empty, cut or late answer falls
   through.
3. **Quota.** The hook reads quota once per session and refreshes it every 10 minutes. It drops an executor with a live
   window at 100%, and Codex whenever `codex-quota` refuses. A sample older than 15 minutes is `quota_stale`, a missing
   series `quota_missing` and a failed query `quota_unreachable`.
4. **Rank.** Promotions, Codex, the prepaid ZCode and Qwen Cloud plans, our own model, the other subscriptions,
   Antigravity. Codex joins the other subscriptions while it is more than 14 points over its pace line. Headroom against
   pace, then price, orders the rows inside a tier. Simple work starts at our own model. Antigravity uses at most 14% of
   its week per UTC day and does not run while its usage is unknown.
5. **Fall through.** Failure or an empty answer moves to the next row. A forbidden model, a retired agent type, a
   prohibited payload, a shipping request for advisory work, a cancelled job or a sandbox job that might still open a PR
   stops routing early.

## Limits and cooldowns

- A routed child must send its first event within 60 seconds. It is `stalled` after three empty five-minute checks and is
  stopped after four hours.
- For one repository, two failures in an executor's last three ended jobs skip it for 60 minutes, or until the UTC hour
  ends when it was rate limited.
- Across repositories, three failures in 60 minutes with no newer success skip the executor for 30 minutes.
- An outside stop, such as a session restart, is `cancelled` and does not count.
- `route` lines name each skipped row's reason: `ineligible`, `exhausted`, `expired`, `not_installed`, `failed`,
  `recent_failures`, `budget_unknown` or `budget_spent`.

## Fixed rules

- No Claude model runs a spawn, whatever the caller, the agent definition or the isolation mode asks for.
- Codex runs `plan` and `deep` on Astra and all other classes on Luna, both at `xhigh`. The `agent_launch` line records
  the family in `tier`. Both families share the Codex quota and cooldown. A missing family skips to the next executor.
- `Explore`, `Plan`, `plan` and `deep` work stays in a read-only sandbox. Custom-agent instructions are kept; a missing
  definition stops dispatch.
- The permission judge uses the on-host `medium` alias. A failure or an unclear verdict leaves the dialog open for the
  person and never allows.
- Test overrides for `agent-route`: `AGENT_ROUTE_CODEX_QUOTA=available|exhausted`,
  `AGENT_ROUTE_SANDBOX_AVAILABLE=yes|no` and `AGENT_ROUTE_AGY_AVAILABLE=yes|no`.
