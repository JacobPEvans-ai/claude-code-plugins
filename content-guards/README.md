# content-guards

Content validation and guard hooks via PostToolUse.

See [ARCHITECTURE.md](ARCHITECTURE.md) for integration diagrams.

## Features

- **markdown-validator**: Validates markdown with markdownlint
- **readme-validator**: Checks README files for required sections and badge health
- **leakage-guard**: Blocks real private-infra identifiers (host IPs, VMIDs) from being written into a public repo
- **credential-guard**: Blocks credential-shaped strings, secret redirects into files, and non-private IPs or internal
  names under a public path; warns on a literal password assignment
- **script question**: Before the Write tool creates a script file, asks the small Claude model whether a native
  option, a maintained tool or existing code does the job. The file ending decides: `.py`, `.sh` and other shells,
  `.js`, `.ts` and their module forms. A file without an ending or one written through Bash is not asked about

## Usage

No manual invocation required. All hooks activate automatically:

- **leakage-guard** — blocks a private host IP or infra VMID in a public-repo write (PreToolUse: Write, Edit)
- **credential-guard** — one process for four credential rules, no network calls (PreToolUse: Write, Edit, MultiEdit, Bash)
- **markdown-validator** — runs markdownlint after writes (PostToolUse: Write, Edit)
- **readme-validator** — checks README required sections after writes (PostToolUse: Write, Edit)

## Installation

Install it from this repository's marketplace as the [root README](../README.md#installation) shows; the
plugin name is `content-guards`.

## Dependencies

- `jq` - JSON processing
- `markdownlint-cli2` - Markdown linting

## Testing

Run tests with bats:

```bash
# From repository root — -r discovers every .bats file recursively
bats -r tests/content-guards

# A single test file
bats tests/content-guards/markdown-validator/validate-markdown.bats
```

Test coverage includes:

- File type filtering (non-markdown, missing, dotfiles)
- Config resolution (project vs fallback)
- Cross-repo editing scenarios
- Unbound variable regression prevention (PR #39, #40)
- README required section and installation code block validation

## License

Apache-2.0
