# ansible

Repository conventions for Ansible playbooks, roles, inventories, and collections.

## What it covers

- Repository ownership and documented layout
- Lint, syntax, and Molecule checks
- Shared workflow and dependency versioning
- Runtime secret handling
- Tasks that stay safe when a step fails, is skipped or cannot answer

## Installation

Install it from this repository's marketplace as the [root README](../README.md#installation) shows; the
plugin name is `ansible`.

## Usage

Use `/ansible-conventions` when changing or reviewing an Ansible repository, and `/ansible-failure-paths` for tasks that
probe state, delete or replace data, restart services or wait.

## License

Apache-2.0
