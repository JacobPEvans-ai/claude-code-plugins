# git-workflows

Claude Code plugin for local Git standards and pre-commit architecture.

For branch creation and PR-branch sync, follow the [Git Town rule](https://github.com/jpe-ai-agents/ai-llm-prompts/blob/main/auto-ai-agent/instructions/agentsmd/rules/on-demand/git-flow.md).
For PR readiness and rebase-merge workflows, see the `github-workflows` plugin
(`/refresh-repo`, `/rebase-pr`).

Session-continuity skills (`/wrap-up`, `/replan`,
`/session-status`) are **not** in this plugin. They live in
`ai-cli-harness-better-practices` — they are session concerns, not git concerns,
and run with or without a repository.

See [ARCHITECTURE.md](ARCHITECTURE.md) for integration diagrams.

## Skills

- **`/git-workflow-standards`** - Branch hygiene, merge conflict resolution, and worktree cleanup
- **`/pre-commit-architecture`** - Canonical pre-commit hook architecture: where hook definitions and shared lint configs live

## Installation

Install it from this repository's marketplace as the [root README](../README.md#installation) shows; the
plugin name is `git-workflows`.

## Usage

```text
/pre-commit-architecture
```

## Dependencies

No plugin is invoked programmatically; every skill here uses `git` directly.

Skills that *did* orchestrate across plugins — including the `/wrap-up` that
used to live here — moved to `ai-cli-harness-better-practices`, and their
dependencies moved with them.

## License

Apache-2.0
