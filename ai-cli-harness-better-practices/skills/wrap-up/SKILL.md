---
name: wrap-up
description: "End a session: check what is really done, file follow-ups, clean up when nothing is open, hand the rest over. Use when the user stops or the work is finished."
---

# Wrap up

1. **Check what is done.** Gather the plan, the task list and the branches from source; they change during a session, so
   an earlier answer in this conversation is no proof. Check each "done" with `/agentops:research` against the files, the
   test run, the pull request or the live system. Without proof it is open. Outside a repository, skip the promotion
   check. In a repository, run it as one block:

   ```bash
   default_branch=$(git symbolic-ref --short refs/remotes/origin/HEAD 2>/dev/null)
   default_branch=${default_branch#origin/}
   [ -n "$default_branch" ] || default_branch=$(
     gh repo view --json defaultBranchRef --jq '.defaultBranchRef.name' 2>/dev/null)

   if [ -z "$default_branch" ]; then
     echo "BLOCKED: default branch unresolved"
   elif [ "$default_branch" = develop ]; then
     git fetch origin --force develop main && git log --oneline origin/main..origin/develop
   else
     echo "trunk repository: nothing to promote"
   fi
   ```

   Listed commits are open work for `promote-release`. `BLOCKED` or a failed fetch counts as open.
2. **File follow-ups** that outlive the session with `track-followups`, before the handover, so that it can name their ids.
3. **Every request, task and plan item is done** (an idea for later is a follow-up, not open work): in a repository run
   `refresh-repo`, then `prune-branches`. After a real failure, run `/agentops:postmortem`. In or outside a repository,
   write any follow-ups into a handover the way step 4 writes one.
4. **Anything is open:** clean nothing up; the next session needs the worktrees. Follow the `handoff` skill, in
   `~/.agents/skills/handoff/SKILL.md` if it is not listed; if it is not installed, write the document yourself. Redact
   secrets and personal data. Save it beside the plan file, or beside the repository or working folder when there is no
   plan file, not in the temporary folder. Put every open plan item and task into exactly one independent piece of work,
   each with its absolute folder, what it waits for, full URLs, and a `/goal` line from the `goal` skill.
5. **Report** in a few lines, with or without a repository: done or open, the ids filed, the path of the handover, and
   each step skipped with its reason.
