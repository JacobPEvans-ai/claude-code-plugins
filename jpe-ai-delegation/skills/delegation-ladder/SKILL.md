---
name: delegation-ladder
description: "Describes how the maintainer's delegation hook places every spawn: task tags, route lines, refusals and verification rules.
  Use when tagging, sending or checking delegated work on the maintainer's own setup."
---

# Delegation ladder

The binding routing statement is `AGENTS.md, 'Delegation routing'` in the shared instructions repository; this skill
does not restate it. It covers tags, refusals and result checks. Settings, ranking and cooldowns are in
[the hook reference](references/estate-routing.md); read it only to configure or debug the hook.

## Send

Make a plain `Agent` call. The hook reads the kind of work and the repository from the brief and the session, ranks the
eligible executors and falls through on failure. A tag wins over what the hook reads. Add one only for these cases:

- `[needs: network] [repo: owner/repository]`: The worker must push. Add `[task: code]` when the work is coding.
  The worker clones the repository, so push a local branch first.
- `[task: code] [repo: owner/repository]`: Coding in a public repository that the brief does not name by path. Codex
  publishes the task itself when it has a launcher, the repository is verified public, every `[repo: ...]` tag names the
  same one, and the brief has no `[needs: ...]` tag, local path or isolation. This tag promotes a classifier's `plan`
  to `standard`; explicit advisory classes and a brief without this tag keep their class.
- `[class: text]`: Text work with all input in the prompt; the model has no tools.
- `[class: simple]`: Small coding with a clear check; trusted local models go first.
- `[class: plan]`, `[class: deep]`: Design or architecture review in a read-only sandbox. The hook refuses a request
  to push with either class.
- `[class: bulk-complex]`: Complicated bulk work. The hook adds it itself for auth, secrets, router,
  memory and cluster topics.

`[needs: network]` without a repository tag means web research. The prompt may hold public text only: the hook
refuses one that holds a name from the workstation's private name list.

| Kind | Sandbox eligibility | Use |
| --- | --- | --- |
| `code` | Public coding tasks | Implementation |
| `private` | Untrusted rows ineligible; trusted local rows allowed | Private coding |
| `simple` | Trusted local first | Well-defined coding |
| `other` | Ineligible | Reads, triage, summaries, review and planning |

## Keep out of a brief

The hook screens inline text before any model sees it. It cannot read attachments or files a worker can open. Classify
the whole payload yourself, logs and diffs included, and use placeholders for sensitive systems. Public sandboxes accept
only obvious, definitely non-sensitive coding in public repos.

## Read a refusal

- `no non-Claude executor answered; nothing ran`: split the task, wait for the time after `Retry after`, or track it.
- `<executor> timed out and may have left partial work`: inspect the paths it lists before you retry.
- `[fell through: <executor>: <reason>; ...]`: the answer is good; the named executors failed first.

`~/.claude/ai-delegation.log` holds one `route` line per decision and one `agent_launch` end line per attempt that the
dispatcher does not report itself.
Codex qualifies only with a usable quota reading below 100% used; `codex-quota` prints the current one.
`agent-route <code|private|simple|other>` prints the first match in a fixed list, not the hook's
ranking. It does not read quota and does not dispatch.

## Check the result

- Never ask an executor to merge or approve a gate.
- Before a merge, verify the exact PR, repository, base branch, diff, checks and head SHA yourself.
- A public-sandbox job returns a patch and pushes nothing. Apply it in a new worktree, read every line and run the tests.
  Leak-scan it before you push. Never auto-merge it.
- A sandbox job without a patch or a PR is not done. Read `untrusted-job status <job>` for its end state.

## Second opinion

Antigravity (`agy`) is also an independent second-opinion reviewer for a high-risk diff, on public repos and on trusted
repos the operator names:

```sh
agy -p="Read <brief-file> and review the diff it names. Reply with findings only, one per line: SEVERITY | file:line | issue." \
  --add-dir <dir-holding-brief-and-diff> --model "${AGY_MODEL:?}" --mode plan --output-format text
```

`-p` takes the prompt as its value and does not read stdin. Omit an effort flag. Say in the brief not to edit, because
the help for `--mode plan` does not promise it. A non-zero exit or an empty reply is a failed review, never a pass.
