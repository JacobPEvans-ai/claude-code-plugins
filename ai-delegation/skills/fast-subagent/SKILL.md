---
name: fast-subagent
description: Local models first. Use for any routine, checkable text step, all session, to save the strongest models for decisions — bulk reading, summarize, extract, classify, reformat, draft boilerplate, first pass over a file. One command; the router picks the backend and its fallbacks. Names no model ids.
license: MIT
metadata:
  version: 1.0.0
  author: ai-delegation maintainers
  hermes: '{"category":"research","related_skills":["openrouter-models","premium-agent-orchestration"],"tags":["delegation","routing","cost","local"]}'
---

# fast-subagent

One command sends a text step to the router. In Claude Code a plain `Agent` call does the same through the delegation
hook; use the command in a pipe, a script or another CLI.

## 1. When — every routine step, all session long

| Send | Keep |
| --- | --- |
| Summarize a file, log or diff | What the user wants |
| Classify or triage a batch | Architecture, design and tradeoffs |
| Extract fields into a schema | Risk and security judgment |
| First pass over unfamiliar code | Contradictory evidence |
| Boilerplate text from a stated pattern | The final answer to the user |
| Reduce command or test output | Code edits: hand those to a coding worker |

- **Why.** The strongest models' usage is for architecture and high-level decisions. Local models have idle capacity,
  so low-level text work never belongs in the premium session. Validating it always does.
- **Know the limit.** A local model is much weaker than you: good at one well-defined step, bad at open questions,
  missing facts and long chains of reasoning.
- **Do not decide once.** Send the fifth log the same way as the first. Repeated calls keep the prompt cache warm.
- **Split the job.** One hard step does not make the other eight premium work.
- **The result must be checkable** against a grep hit, a test or a schema. Check each item, and send only the failures
  again. Without a check, say the result is unverified.
- **Never send** secrets, credentials, secret-store context, private topology or personal data.

## 2. How — one command

```sh
printf '%s\n' "$INSTRUCTION" "$INPUT" | fast-subagent.sh
```

`fast-subagent.sh` lives in this skill's `scripts/` directory (resolve it
relative to this file; it needs only `bash`, `curl`, `jq`). It reads the
endpoint from the environment — `LLM_ROUTER_URL` + `LLM_ROUTER_TOKEN_FILE`, or
the local proxy's `OPENAI_API_BASE_URL` / `LITELLM_LOCAL_BASE_URL` +
`LITELLM_LOCAL_KEY` — sends one bounded request to the router's fast role,
prints the answer on stdout and `model=<what answered> fallbacks=<n>` on stderr.

Options: `--model CAPABILITY` (override the fast role's capability name), `--system TEXT`,
`--prefix-file FILE` (shared leading text or saved JSON `messages` array),
`--save-chain FILE` (persist `messages` + reply for chained KV cache reuse),
`--session-id ID` (pin LiteLLM `session_affinity` to the warm slot),
`--max-tokens N`, `--timeout SEC`, `--raw` (full JSON), `--release` (see §4).

Always build for the prefix cache. Put the instructions, the output shape and the
shared evidence first, byte-identical and in the same order; the step's own text
goes last. No date, run id, path or name in the shared part. For steps over the
same evidence use `--prefix-file` + `--save-chain` + `--session-id`, so every
follow-up appends only its own text and hits the warm KV cache slot.

Write the prompt for a small model — short imperatives, an explicit output
shape, a row cap, a hard STOP:

```text
Extract every failing test from the input. Do not explain or fix.
Output ONLY: test name | file | first error line. At most 40 rows. STOP.
```

Send only what the step needs. A call that carries your whole conversation costs
more than doing the step yourself. Keep two or three calls in flight, never an
unbounded batch: many local backends serve one request at a time.

## 3. What the router decides, not you

`fast` is a role whose target and fallback order live in the router's own
database and are edited in its admin UI — the operator can reorder or retarget
the chain at any time without a converge, a rebuild, or a change to this skill.
So: never name a physical model, never assume which backend answered, and read
`model=` on stderr when it matters. `fallbacks=1` or more means the first rung
was busy and the router moved on; that is the chain working, not an error.
Shared doctrine: `prompt://dryvist/auto-ai-agent/model-delegation`.

## 4. When it says no

| Exit | Meaning | Do |
| --- | --- | --- |
| 2 | No endpoint in the environment | Say so and record the step as a tracked task. Do not look for a provider key. |
| 3 | `401`/`403` | Report it. Never retry with a different credential. |
| 4 | Still busy after one `Retry-After` wait | Report it; re-send the step later, split it, or record it as a tracked task. Do not loop. |
| 5 | Transport or request failure | Report the message. A `400` naming an unknown model means the role is not seeded on this router yet. A context-length refusal means the input needs a smaller slice. |
| 7 | `200` but no text (budget spent on reasoning, `finish_reason=length`) | Retry once with a higher `--max-tokens`; never treat empty output as an answer. |

None of these allows a silent fallback. If you do the step yourself, say so.

`--release` on your **last** call of a burst frees the single-slot backend for
the next caller instead of waiting for the lock's own timeout. It is a
courtesy: the timeout is what guarantees release, so never depend on it.

## 5. Report what you used

Name the role and, when the reader needs it, the `model=` line, for each
delegated result. Say when a step did not place and what you did instead.

## Related skills

- **openrouter-models** (ai-delegation) — the router's live menu, the spend budget and the free-tier logging rule.
- **premium-agent-orchestration** (ai-delegation) — which decisions a premium
  session keeps.
- **`/agentops:orchestrate`** — dispatch and result checks for delegated work; the maintainer-specific executor ladder is in `jpe-ai-delegation`.
