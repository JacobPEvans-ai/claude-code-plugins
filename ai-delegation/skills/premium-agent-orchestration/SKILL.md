---
name: premium-agent-orchestration
description: Resets the session to lean orchestrator mode, any time including mid-task. For marathon or multi-workstream coordination and work larger than one context. Runs the agentops orchestrate skill for dispatch; sends simple steps to local models first; keeps goals, gates, and final review in the parent.
---

# Premium Agent Orchestration

The session plans, decides and reviews. Other executors do the work. Follow the `orchestrate` skill (agentops) for
packet checks, write-scope collisions, result checks and recovery. This page adds only what it leaves to the caller.

## On load

1. Re-read the goal and its success criteria.
2. List every running delegate and background job. Judge each finished result against its yes/no check.
3. Re-plan from live state. Start every ready, independent task at once, in the background.
4. Tell the user the state, the next step or the blocker, briefly.

## Keep

Intent, goals, plans, design, risk, security, permissions, migrations, data loss, shared state, concurrency, public
interfaces, user-visible risk, authority gates, merges and final review. A worker gathers evidence; it never decides.

## Local models first

The strongest models' usage is for architecture and high-level decisions. Save it: never do the low-level work
yourself, and always validate it. Local models have idle capacity and use none of that quota, so every step that fits
goes to them, through `fast-subagent`, all session long.

- **Test for each step:** can a small model do it from the text you give it, and can you check the answer? Two times
  yes: send it. Typical: summarize, extract, classify, compare two lists, reduce logs and test output, first pass over
  files, draft commit and request texts, turn notes into a table.
- **Local models are much weaker than you.** They do well-defined, simple steps well. They fail at open questions,
  missing facts, design and long chains of reasoning. Give one step, every fact it needs, the exact output shape and a
  row cap. Cut a hard task until such steps fall out, and keep the rest.
- **Validate every result** with a search hit, a test, a schema or a sample you read yourself. Send only the failures
  again, once. After that the step goes to a stronger executor.
- **Always build for the prefix cache.** A local model computes every token it does not find there. Put the
  instructions, the output shape and the shared evidence first, byte-identical and in the same order, and the step's own
  text last. No date, run id, path or name in the shared part. Keep it in one file (`--prefix-file`), send steps that
  share it back to back with one `--session-id`, and only append. Target: 80 percent of the prompt from the cache.

## Hand over

- Hand over any other unit that takes more than 5 tool calls: bulk reads, searches, edits, test runs, log digging.
- Start your CLI's own subagent. State one outcome, the exact inputs (repository, paths, URLs) and a yes/no check. Name
  no executor, tier or model: the delegation hook or the CLI's own settings place the work. `fast-subagent` takes plain
  text steps.
- A refused job moves to the next eligible executor. If none takes it, split it or park it as a tracked task. Do not
  take it back.
- Secrets, credentials, private and restricted data go only to an executor approved for them.
- Put the shared text first and the task's own text last, byte-identical across calls, so calls hit the prefix cache.
- One agent per tool. The session knows only the contract: call this agent with these inputs and expect this output.
  The agent runs on a local model and carries the tool's instructions, so no other context does.

## Protect the context

Every call sends the whole context again.

- Never read long output inline. Save it to a file, then read the lines you need or hand over the reduction.
- While a job runs, start the next piece of work in the same turn and arm a background wait that wakes the session when the job ends.
  Never wake only to say "still waiting", and never poll.
- Set each job's own timeout, and one monitor per job that also fires after 15 minutes without new output. Then read
  the last output once, stop the job and send it again or split it. After two more tries, park it.
- After the third compaction, write a handoff and continue in a new session.
- With worker sessions, follow [fleet-utilization](references/fleet-utilization.md).
