# project-standards

Skills/tools registry lookup, Nix tool policy, and app config capture.

See [ARCHITECTURE.md](ARCHITECTURE.md) for integration diagrams.

## Skills

- **`/skills-registry`** - Lookup table for all available tools, skills, commands, agents, plugins
- **`/nix-tool-policy`** - Never install tools that Nix dev shells provide; use the dev shell or a temporary nix shell
- **`/capture-app-config`** - Unlock Nix-managed app settings, capture UI changes, verify, and freeze

## Installation

Install it from this repository's marketplace as the [root README](../README.md#installation) shows; the
plugin name is `project-standards`.

## Usage

```text
/skills-registry
/capture-app-config
```

## License

MIT
