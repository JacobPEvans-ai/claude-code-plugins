# Ship Dispatch Detail

Reference detail for `ship` Steps 1.5 and 2. Read it when building the context
brief, choosing a dispatch mode, or writing the Git Flow promotion reminder.
Loaded on demand.

## Context brief

Without the brief, subagents resolving PR review threads blindly follow reviewer
suggestions instead of judging whether the feedback is correct.

Required content:

1. **What was built and why** — summarize the changes and their purpose from the
   conversation history (the user's original request, the problem being solved).
2. **Key decisions made** — architectural choices, trade-offs, or deliberate
   patterns chosen during implementation (e.g. "chose X over Y because Z").
3. **Intentional patterns** — things that look wrong but are correct (e.g. "the
   empty catch block is intentional because the caller handles errors").
4. **Scope boundaries** — what is explicitly out of scope for this change.

Format as a concise block, aiming for 10-20 lines:

```text
## Context for PR #<PR_NUMBER>
**Purpose**: [1-2 sentence summary of what and why]
**Key decisions**:
- [decision 1 and rationale]
- [decision 2 and rationale]
**Intentional patterns**:
- [pattern that reviewers might question]
**Out of scope**: [what this PR deliberately does not address]
```

This brief is passed verbatim to each `/finalize-pr` subagent in Step 2.

## Dispatch mode

- **Multiple PRs**: process them **sequentially** — one `/finalize-pr` at a time,
  waiting for each to complete. Overlapping finalization cascades cause API rate
  limit errors.
- **Claude project route:** run one project thread per repository instead of the
  local fan-out; see
  [the claude-projects rule](https://github.com/jpe-ai-agents/ai-llm-prompts/blob/main/auto-ai-agent/instructions/agentsmd/rules/on-demand/claude-projects.md).

## Git Flow promotion reminder

On a Git Flow repo (default branch `develop`), once the feature PR is merged into
`develop` and validated, the `promote/<version>` promotion into `main` must be
driven with `/promote-release`, and the merge added to the active session checklist
as mandatory, not optional, before completing the session. The shared promotion
workflow opens that PR automatically on the next release commit or push to `main`;
never create a `develop`-headed PR into `main` by hand.
