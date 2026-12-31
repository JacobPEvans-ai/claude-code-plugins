# git-guards

Git security and workflow protection via PreToolUse hooks.

See [ARCHITECTURE.md](ARCHITECTURE.md) for integration diagrams.

## Features

- **git-permission-guard**: Blocks dangerous git/gh commands (force and bulk push, hard reset, hook and signing bypass)
- **main-branch-guard**: Prevents file edits on main branch (enforces worktree workflow)

## Usage

No manual invocation required. All hooks activate automatically:

- **git-permission-guard** — fires on every Bash call, blocks dangerous git/gh commands
- **main-branch-guard** — fires on every file edit, blocks edits on main branch

## Installation

Install it from this repository's marketplace as the [root README](../README.md#installation) shows; the
plugin name is `git-guards`.

## License

Apache-2.0
