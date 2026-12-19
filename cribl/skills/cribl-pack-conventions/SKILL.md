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

- Run `make test`, which runs the Vitest suite in `tests/` against a Cribl container; start the container
  with `make docker-up`. Without a Makefile, run `pnpm install` and then `pnpm run test` in `tests/`.
- Run `pnpm run lint` and `pnpm run typecheck` in `tests/` when the pack repository defines those scripts.
- Run tests only against the local container or another isolated test instance, with test-only credentials;
  never point tests at a production Cribl instance.
- Keep workflow logic in reusable workflows or `scripts/*.sh`; do not embed inline scripts in workflows.
- Use the template's workflow files as they are, except `pack_type` in `.github/workflows/test.yml`: set it to
  `edge` or `stream` to match the pack. The workflows call the shared pack test and release workflows in
  `jpe-cribl/.github`.
- Every Cribl version leg marked `required: true` in `test.yml` must pass before merge; the template tests one
  required version. See the template's
  [test harness guide](https://github.com/jpe-cribl/cc-edge-pack-template/blob/main/docs/test-harness.md).

## Release

- Follow the template's
  [release process](https://github.com/jpe-cribl/cc-edge-pack-template/blob/main/docs/release-process.md).

## Do not

- Commit credentials, tokens, or plaintext secret files; resolve secrets at runtime.
- Edit template-owned files directly in a pack repository; propose the change in the template.
- Hand-create release tags or bypass a required test leg.
