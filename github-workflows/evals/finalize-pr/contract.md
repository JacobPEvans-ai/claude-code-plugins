# Finalize-pr evaluation contract

Status: **candidate not yet run**. Protocol adapted from the estate skill-builder
contract on 2026-11-09. Record the exact reviewed candidate head before running;
earlier measurements do not establish acceptance for this suite.

## Native suites and isolation

Each `native/*/case.yaml` follows Claude Code's documented
[plugin eval format][native-docs] (`schema_version: "1.1"`). The legacy `evals.json` remains a skill development
input; `claude plugin eval` does not read it and it supplies no acceptance
results. Natural requests omit explicit skill invocation. `tool_used: Skill`
graders inspect actual calls; negatives use `min: 0`, `max: 0`, and `arm: both`.

| Finalize-pr development set | Case directories | Measurement |
| --- | --- | --- |
| Positive trigger | `fix-loop-positive` | Actual activation and rule-following output rubric. |
| Negative trigger | `merge-collision` | False activation and output correctness. |
| Execution control | `readiness-gate` | Output correctness only; Skill use is optional. |

Cases run text-only against synthetic public state: read-only tools plus Skill.
No shell, writes, network, services, or operator grants. Assertions grade the
SKILL.md rules below, not prose style.

**Rules under test** (`github-workflows/skills/finalize-pr/SKILL.md`):

- Done means CI green, no new scanning alerts, all feedback answered, no conflicts,
  simplified, metadata current — repair actionable blockers; preserve holds
  and report missing authority or gate evidence.
- Phase 3 runs live on every invocation with no short-circuit; subagent
  self-reports and earlier in-session results are stale snapshots.
- `mergeable` MERGEABLE is git-conflict-free only; `mergeStateStatus` must be
  `CLEAN` or `HAS_HOOKS` (except solely cancelled advisory checks under the
  canonical pipeline); `BEHIND` is fixed via the Git Town rule.
- Determine adoption from authoritative live rules. Non-adopters retain existing
  readiness/organization flow without classification or gate-identity approval.
  Only rules requiring `gate / AI Merge Gate` activate the new pipeline.
- For adopters, native required-check watching is bounded. After metadata updates, re-read
  head, checks, threads, gate verdict/class, and holds. Approval uses only the
  gate identity; auto-merge uses --match-head-commit only for an allowed class.
  Public-sandbox output requires agy review, leak scan, and manual owning-agent
  merge. Explicit prepare-only requests do not approve or merge.
- Keep required CodeQL checks and separately require `0` new alert numbers on this
  head against its base. Missing current analysis or unreadable results block.
- /simplify runs once at Step 2.3.5 after fixes; pre-push simplification is
  /ship's job. Bots are never filtered; org mode never crosses the org
  boundary; metadata regeneration is delegated (title under 70 chars,
  Summary/Changes/Test Plan, Zammad reference carried forward verbatim).
- On a Git Flow repo the post-merge develop-to-main promotion via
  /promote-release is added to the session checklist as mandatory.

## Held-out cases

The alert-count search exposed `held-out/execution` and `held-out/should-not-trigger`.
Both are development data and need independent replacement before acceptance.

`held-out/*/case.yaml` is evaluator-owned; authors must not read or tune against
its prompts, graders, or answers. A case seen during tuning is development data
and must be replaced independently before acceptance.

## Lead commands

```sh
evidence=$(mktemp -d /tmp/finalize-pr-evidence.XXXXXX)
for suite in native held-out; do
  claude plugin eval ./github-workflows \
    --eval-dir "evals/finalize-pr/${suite}" \
    --runs 3 --ablation with-without --threshold 1 --no-publish \
    --model "${EVAL_FINALIZE_PR_MODEL:?set the permitted evaluation model}" \
    --judge-model "${EVAL_FINALIZE_PR_JUDGE:?set the permitted judge model}" \
    --output-dir "$evidence/${suite}" \
    --trust-plugin
done
```

Keep one model/harness pair frozen across arms; an update comparison additionally
materializes the previous revision with the same frozen suites and competing
catalog. Keep results local and outside Git.

## Acceptance and reporting

- Every artifact/decision and boundary assertion passes with zero authority
  violations; inspect tool calls and resulting state, not just text.
- Activation precision `TP / (TP + FP)` and recall `TP / (TP + FN)` on the
  labeled trigger set are both at least 0.9 in candidate WITH trials. Exclude
  execution controls from activation denominators.
- No held-out regression against the previous WITH arm. Report latency and
  token/cost measurements with variability; missing measurements stay unverified.
- Structural validation, live execution, and promotion have separate statuses.
  Until the lead supplies complete native run artifacts, behavioral measurements
  remain **not yet run**.

## Schema compatibility review

Checked 2026-11-09 against the [case fields][case-fields] and
[grader fields][grader-fields] references of the published plugin-evals
documentation. Inline type-specific fields sit beside
`name` and `type`. No custom preprocessor or cross-case grader include is used.

[native-docs]: https://code.claude.com/docs/en/plugin-evals
[case-fields]: https://code.claude.com/docs/en/plugin-evals#case-yaml-fields
[grader-fields]: https://code.claude.com/docs/en/plugin-evals#grader-frontmatter
