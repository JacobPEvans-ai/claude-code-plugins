# homelab-ops

High-level operational runbooks for homelab management: DR-node power
management, DNS ingress convergence, secrets-engine identity bring-up,
Terrakube operations, and LLM router operations.

## Skills

- **`/homelab-runbooks`** - Power-managed DR node wake (Dell PowerEdge/iDRAC),
  DNS ingress-alias record convergence, and OpenBao/Terrakube identity bring-up order
- **`/monitoring-first`** - Read infrastructure and service state from monitoring,
  close telemetry gaps, and route critical alerts and issue notifications
- **`/terrakube-ops`** - Canonical Terrakube login/plan/apply workflow, the gated
  targeted-apply path, workspace lock recovery, the offline-mirror gotcha, the
  token-rotation trap, and the refresh-only 0/0/0 gate for importing existing
  infrastructure into an empty workspace
- **`/llm-router-ops`** - Operate a self-hosted OpenAI-compatible LLM router: client
  wiring, adding a backend model, the env-vs-persisted-config gotcha, and why an
  unauthenticated probe should 401

## Installation

Install it from this repository's marketplace as the [root README](../README.md#installation) shows; the
plugin name is `homelab-ops`.

## Usage

```text
/homelab-runbooks
/monitoring-first
/terrakube-ops
/llm-router-ops
```

## License

MIT
