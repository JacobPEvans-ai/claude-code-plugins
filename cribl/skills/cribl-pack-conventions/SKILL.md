---
name: cribl-pack-conventions
description: >-
  Use when working in a Cribl pack repository; follow its template boundary, test
  commands, and shared workflow conventions, and consult the template docs for
  validation and releases.
---

# Cribl Pack Conventions

## Keep the pack boundary clear

- Read the pack repository's `AGENTS.md` before editing.
- Keep pack-owned changes in the pack repository. Use the template's
  [file boundary guide](https://github.com/jpe-cribl/cc-edge-pack-template/blob/main/docs/file-boundary.md)
  to distinguish pack-owned files from template-owned files.
- Follow the template's
  [validator rules](https://github.com/jpe-cribl/cc-edge-pack-template/blob/main/docs/validator-rules.md)
  for naming, routes, and validation.

## Test and workflow mechanics

- Run `make test` when provided by the pack repository.
- Run `pnpm lint` and `pnpm typecheck` when the pack repository defines those scripts.
- Run the shared pytest suite through the shared workflow.
- Keep workflow logic in reusable workflows or `scripts/*.sh`; do not embed inline scripts in workflows.
- Call shared repository-level workflows from `jpe-cribl/.github` pinned to a
  specific version tag such as `@v1`; do not consume floating tags such as `@v0`.

## Release

- Follow the template's
  [release process](https://github.com/jpe-cribl/cc-edge-pack-template/blob/main/docs/release-process.md).

## Do not

- Commit credentials, tokens, or plaintext secret files; resolve secrets at runtime.
- Edit template-owned files directly in a pack repository; propose the change in the template.
- Hand-create release tags or bypass a required test leg.
