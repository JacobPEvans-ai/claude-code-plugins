---
name: ansible-conventions
description: Use when creating, reviewing, linting, testing, versioning or releasing Ansible playbooks, roles, inventories or collections. Covers repository ownership, role inputs, shared CI and secrets.
---

# Ansible Repository Conventions

## Start with repository ownership

- Read the repository's `AGENTS.md` and follow its ownership map. Keep changes in the repository that owns the playbook, role, inventory, or collection.
- Follow the documented layout. When present, use `playbooks/` for orchestration,
  `roles/` for reusable configuration, `inventory/` for inventory resolution,
  and `docs/agents/` for repository guidance.
- Keep shared role and collection dependencies in `requirements.yml`. When it
  declares both collections and roles, install both with
  `ansible-galaxy install -r requirements.yml`.

## Lint and test

- Run `ansible-lint` and `ansible-playbook --syntax-check <playbook>` for the affected content.
- Run the repository's documented Molecule scenario with
  `molecule test -s <scenario>`. Follow CI's changed-role selection and run
  the full matrix at the documented promotion boundary.
- Use repository-provided fast and extended test tiers; do not replace a failing check with a weaker command.

## Shared workflows and versions

- A collection calls `jpe-ansible/.github/.github/workflows/_collection-ci.yml@v0`, which runs lint, sanity, the Galaxy
  importer and the changelog check. Other shared workflows come from `JacobPEvans/.github` at `@v1`.
- In `galaxy.yml`, give every dependency a lower bound that was tested, never `"*"`. Exact pins belong in
  `requirements.yml`.
- When a repository consumes `dryvist/homelab-contracts`, use a major-version
  release tag and follow that repository's pinning policy. Do not consume a
  moving branch.
- Keep dependency versions in their documented single source of truth.

## Roles in a public collection

A role is a contract for strangers. Its defaults work, or fail with a clear message, without the author's inventory.

- Take every site value as a documented role variable. Do not read `hostvars['localhost']`, a fixed inventory group or
  generated inventory data in `defaults/`; the calling repository maps those to role variables.
- Keep real names, access lists, repository targets and network details in the calling repository.
- A feature that contacts, exposes or deletes something is off by default.
- Comments and README text say what the code does now. They hold no dates, history or site wiring.
- One role has one home. Search the other collections before adding a role or copying a script.
- Before you write, move or upgrade a role for an app, look for a maintained one, first in
  [mother-of-all-self-hosting](https://github.com/orgs/mother-of-all-self-hosting/repositories?type=all). Pin it in
  `requirements.yml` as `version: <full commit> # <tag>`; the shared Renovate preset updates both. Use it unmodified;
  the calling repository holds only the values. Those roles are AGPL-3.0, so never copy their code. Read the role's
  uninstall tasks first: some delete the app's folder when the role is switched off, so keep the data outside that
  folder.

## Secrets

- Resolve secrets from OpenBao at runtime. Never commit secret values, plaintext secret files, rendered credentials, or tokens.
- Keep roles independent of the secret injector; read values through the repository's documented runtime interface.
- Where a general Ansible guide names another secret store or sets `validate_certs: false`, these rules win: verify the
  certificate and pass a private CA through `ca_path`.
- A file that holds a secret gets mode `0600`, or `0640` with the service's group. That includes Compose files, unit
  files and scripts with a token in them. Prefer a separate environment file.
- Keep a secret off the command line, where every local user can read it. Use stdin, a file or the environment:
  `curl -H @<(printf 'Authorization: Bearer %s\n' "$TOKEN")`.
- Put `no_log: true` on each task that handles a secret, templates included, because `--diff` prints them. Do not put it
  on a whole block: it hides why the other tasks failed.
- When a task removes a credential, use the same variable for the path as the task that wrote it.

## Do not

- Move a role or playbook across repository ownership boundaries without updating the owning project.
- Put environment-specific host data or credentials in public defaults or committed inventory.
- Run a broad converge for a scoped development change; use the documented tags, limits, and test tiers.
