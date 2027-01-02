# openbao

The OpenBao-backed secrets access model as a Claude Code skill: **mint, don't
store**, and **reading is pre-authorized, writing is gated**.

Most credential mistakes are not "the token leaked" — they are "a standing token
existed at all." This plugin encodes the alternative: obtain a short-lived
credential from a secrets engine at the moment of use, and treat writing a secret
as a human-approved act rather than an ambient capability.

## What it covers

`/openbao-secrets` points to the `secrets-separation` agent rule, the single
statement of the secrets method: path grammar, zones, identity classes,
grants, engines, secret zero and credential handling. The skill restates none
of it. Which engines are configured, mount paths, role names and runbooks
belong in your own private operations docs.

## Installation

Install it from this repository's marketplace as the [root README](../README.md#installation) shows; the
plugin name is `openbao`.

## Usage

No manual invocation required in most cases — the skill triggers when a task
involves obtaining or handling a credential. Invoke it explicitly with:

```text
/openbao-secrets
```

Reach for it before fetching any credential, wiring a service to a secret,
converging something that writes a secret, or whenever you are unsure whether a
credential may simply be taken.

## License

Apache-2.0
