## Dispatch and completion: eligibility and placement

The lead classifies the full payload, including attachments, diffs, logs and
conversation context, before dispatch. Use placeholders in work about sensitive
systems. The hook screens inline payloads locally before calling any classifier
or executor; it cannot inspect attachments or files that workers might read.
The lead must keep prohibited content out of executor-accessible context.

Codex routing follows AGENTS.md, 'Delegation routing' in the shared
instructions repository. Plan, design and architecture review use the `plan` or `deep` class and a read-only sandbox,
as do `Explore` and `Plan` agents. Explicit class tags select these routes;
mandatory bulk-complex topics override model selection while preserving an
explicit `plan` or `deep` read-only sandbox. Explicit models, named agents and
worktree isolation cannot bypass the ladder. Isolated Codex tasks get a
detached worktree, whose path is returned for review. Custom-agent
instructions are preserved; namespaced plugin agents resolve from the local
installed-plugin registry. Missing definitions stop dispatch. An agent type the
operator retired stops dispatch before any definition is read or executor is
called, with the replacement command its entry names in
`~/.config/ai-delegation/retired.json` (a JSON object from type to command,
read once per session; malformed entries are dropped and named in the log);
the plugin ships no map, so a missing or unreadable file retires nothing.

The hook places each task in this order and logs one JSON `route` line per
decision to `~/.claude/ai-delegation.log`:

1. Eligibility. On-host local aliases, Codex, Antigravity (`agy`) and trusted local rows may see private work.
   Qwen Code Qwen Cloud (`untrusted-job --tool qwen-code-qwencloud`), OpenCode Qwen Cloud
   (`untrusted-job --tool opencode-qwencloud`), OpenCode Go (`untrusted-job --tool opencode`) and Cursor
   (`untrusted-job --tool cursor-agent`) see only non-sensitive `[task: code]` work in a verified public repository.
   The sandbox client prefers `untrusted-job` and falls back to `zcode-job`; Qwen Cloud retries once with its legacy
   tool name when the client reports an unknown tool.
   `[class: simple]` tries `qwen-code-local`, `opencode-local`, Codex, agy and public Qwen Code in that order.
   Public coding tries Qwen Code Qwen Cloud, OpenCode Qwen Cloud, OpenCode Go, Codex, Cursor, agy and local Qwen Code.
   Private coding tries Codex, agy and local Qwen Code.
   Qwen Cloud receives `AGENT_MODEL=qwencloud-fast` for `[class: simple]`, `qwencloud-max` for complex or reasoning work
   and `[effort: max]`, and `qwencloud-balanced` otherwise.
   The local rows use the homelab job with `--profile trusted-local` when the repository is clean and pushed. A dirty or
   unpushed Mac path runs `qwen` or `opencode` locally only when `AI_LOCAL_CLI_ROUTER_KEY` is present.
   A row takes a job only when it offers everything the job needs. A job that names an absolute local path or asks for a worktree
   needs a local workspace, which the public sandboxes lack. `[needs: network]` with `[repo: owner/repository]` needs repository
   egress: a Codex row with an operator ship launcher or a public sandbox for a public repository. `[needs: network]`
   alone needs open-web access, which no executor currently offers, so the spawn is refused.

   A shipping Codex worker starts in an empty directory, clones the tagged repository, commits through the GitHub API so the commit is
   signed, and opens a draft pull request. It never sees the caller's checkout: push a local branch first.

   Codex and Antigravity run in event mode: no event in 60 seconds ends `no_start`, 5 quiet minutes ends `stalled`, and the job moves
   to the next eligible row. Each start writes a `started` line to the decision log.
2. Local. A generic, non-isolated, non-code spawn marked `[class: text]` goes
   to the on-host `small` alias, or `local-only` when the prompt is larger.
   A generic spawn without a recognized class tag or `[task: code]` is classified
   once on the on-host `small` alias: `text` takes this rung, `code` makes the
   sandboxes eligible, and `other` changes nothing; recognized tags override
   classification, and a failed classification is `other`.
   A recognized explicit class tag other than `text` is never classified and never takes this rung.
   Put all of the task's text in the prompt; the local model has no tools. The token estimate (characters / 3.5 plus 2048 output) must fit in
   60% of the alias's context window from the router's `/model/info`. An empty
   answer, a length cut-off, an error, a timeout or chat-template markup
   (including one-sided forms) falls through.
