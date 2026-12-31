# Findings and rule trace

Rule trace and retained conflicts for the builder guidance registers: vendor records live in
[builder guidance sources](sources.md), and the ecosystem and research
records live in the [ecosystem and research register](sources-ecosystem.md).

## Contents

- [Vendor register](sources.md)
- [Ecosystem and research register](sources-ecosystem.md)
- [Rule trace and local policy](#rule-trace-and-local-policy)
- [Conflicts retained explicitly](#conflicts-retained-explicitly)

## Rule trace and local policy

- Establish contract: A1/O1 support focused scope; G2 supports least privilege.
- Canonical inputs, connector ownership, generated exports, routing, sandbox
  code work, tracing fields, and the 7-day promotion gate are retained local
  platform policy, not requirements attributed to a vendor.
- E2: [agent standards](https://github.com/jpe-ai-agents/ai-llm-prompts/blob/main/auto-ai-agent/instructions/agentsmd/rules/on-demand/agent-standards.md),
  policy revision **2026-11-08**, retrieved **2026-11-09**; source IDs resolve through that
  policy's per-publisher Anthropic, OpenAI, ecosystem, and platform source files.
  Shared defaults follow the operator's DRY ruling of 2026-11-06. This refresh
  does not change the platform architecture.
- Tool/permission decisions: A2, A13, A18, A20, O2, O4, A23–A25, G2, C2, D14;
  managed checkpoints (O10) apply from the [evaluation contract](evaluation-contract.md).
  Context and execution: A1, O1, O3. Subagent structure: A21, A26.
  Numerical runtime budgets come from the task/runtime owner, not these sources.
- Render/evaluate: A3, G1, G3, G4, G5, C1, C3, F6, R1; shared evaluation-conduct
  rules, including grader calibration with the position-bias check, apply from
  the [evaluation contract](evaluation-contract.md). Import/shadow/promotion
  and reporting retain those gates, with D5/D7 contract pins and reproducibility
  snapshots; O3 supports typed final/error results. Static validation proves
  structure only.
- Builder [native development cases](../../../evals/agent-builder/native/) are visible to the
  author. Independent evaluation owns the unseen acceptance cases and runs
  them through the [shared native protocol](../../../evals/native-protocol.md).

## Conflicts retained explicitly

Anthropic A1 favors less repetition, while the local skill authoring limits
require safety rules to remain inline even when repeated. Keep that exception;
disclose reference material only. The local byte/token budgets take precedence
over upstream character/word recommendations; see E1 in the skill register.
SDK guardrails are reference semantics, not a mandate to add SDK code: use the
platform's existing enforcement and stop if it cannot enforce the boundary.
