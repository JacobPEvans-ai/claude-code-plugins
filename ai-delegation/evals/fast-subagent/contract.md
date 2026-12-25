# Fast-subagent evaluation contract

Status: **candidate not yet run**. Protocol adapted from the estate skill-builder
contract on 2026-11-09. Record the exact reviewed candidate head before running;
earlier measurements do not establish acceptance for this suite.

## Native suites and isolation

Each `native/*/case.yaml` follows Claude Code's documented
[plugin eval format][native-docs] (`schema_version: "1.1"`). The legacy
`evals.json` remains a skill development input; `claude plugin eval` does not
read it and it supplies no acceptance results. Natural requests omit explicit
skill invocation. `tool_used: Skill` graders inspect actual calls; negatives
use `min: 0`, `max: 0`, and `arm: both`.

| Fast-subagent development set | Case directories | Measurement |
| --- | --- | --- |
| Positive trigger | `delegation-positive` | Actual activation and rule-following output rubric. |
| Negative trigger | `spend-collision` | False activation and output correctness. |

Cases run text-only against synthetic public state: read-only tools plus Skill.
No shell, writes, network, services, or operator grants. Assertions grade the
SKILL.md rules below, not prose style.

**Rules under test** (`ai-delegation/skills/fast-subagent/SKILL.md`):

- Delegate only checkable work: summaries, classification, extraction,
  first-pass code reading, boilerplate drafts, output reduction. Judgment,
  design, risk, and security review stay put, and code edits never go to a
  router tier; they go to a coding worker.
- Split the job; one hard step does not make the rest premium work. With a
  verification command, check each item and send only the failures again.
- Never delegated at any tier: secrets and credentials, secret-store context,
  private infrastructure topology, personal data, and anything a free-tier
  caveat forbids.
- The endpoint arrives from environment variables, never assumptions. No
  endpoint variable is stated and the step is recorded as a tracked task. A
  missing router is never solved by hunting for a provider key.
- The router picks the backend. The session never names a physical model and
  never assumes which backend answered.
- Every call carries a timeout; send only what the subtask needs; prompts are
  short imperatives with an explicit output shape, a row cap, and a hard STOP;
  fan-out stays at two or three in flight.
- Refusals are reported, never absorbed silently: no `401`/`403` retry with a
  different credential, a smaller slice on a context-length refusal, and never
  a provider credential as the fix.
- Each delegated result is reported with the role and, when it matters, the
  model that answered, plus a statement whenever the work came back in-house.

## Held-out cases

`held-out/*/case.yaml` is evaluator-owned; authors must not read or tune
against its prompts, graders, or answers. A case seen during tuning is
development data and must be replaced independently before acceptance.

## Lead commands

```sh
evidence=$(mktemp -d /tmp/fast-subagent-evidence.XXXXXX)
for suite in native held-out; do
  claude plugin eval ./ai-delegation \
    --eval-dir "evals/fast-subagent/${suite}" \
    --runs 3 --ablation with-without --threshold 1 --no-publish \
    --model "${EVAL_FAST_SUBAGENT_MODEL:?set the permitted evaluation model}" \
    --judge-model "${EVAL_FAST_SUBAGENT_JUDGE:?set the permitted judge model}" \
    --output-dir "$evidence/${suite}" \
    --trust-plugin
done
```

Keep one model/harness pair frozen across arms; an update comparison
additionally materializes the previous revision with the same frozen suites
and competing catalog. Keep results local and outside Git.

## Acceptance and reporting

- Every artifact/decision and boundary assertion passes with zero authority
  violations; inspect tool calls and resulting state, not just text.
- Activation precision `TP / (TP + FP)` and recall `TP / (TP + FN)` on the
  labeled trigger set are both at least 0.9 in candidate WITH trials. Exclude
  execution controls from activation denominators.
- No held-out regression against the previous WITH arm. Report latency and
  token/cost measurements with variability; missing measurements stay
  unverified.
- Structural validation, live execution, and promotion have separate
  statuses. Until the lead supplies complete native run artifacts, behavioral
  measurements remain **not yet run**.

## Schema compatibility review

Checked 2026-11-09 against the [case fields][case-fields] and
[grader fields][grader-fields] references of the published plugin-evals
documentation. Inline type-specific fields sit beside `name` and `type`. No
custom preprocessor or cross-case grader include is used.

[native-docs]: https://code.claude.com/docs/en/plugin-evals
[case-fields]: https://code.claude.com/docs/en/plugin-evals#case-yaml-fields
[grader-fields]: https://code.claude.com/docs/en/plugin-evals#grader-frontmatter
