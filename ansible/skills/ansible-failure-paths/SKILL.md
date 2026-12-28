---
name: ansible-failure-paths
description: Use when writing or reviewing Ansible tasks, handlers or deployed scripts that probe state, delete or replace data, restart services, retry or wait. Covers what must happen when a step fails, is skipped or cannot answer.
---

# Ansible failure paths

Linters pass all of these mistakes. For each task ask: what does the next task do if this one failed, was skipped, or
got no answer?

## 1. Unknown is not an answer

A probe has three results: yes, no, and could not tell. Only yes and no may steer a later task. "Could not tell" fails.

`failed_when: false` followed by `rc != 0` means "absent" turns a timeout into "absent", and the next task overwrites or
deletes. Name the result that means no, and fail on the rest:

```yaml
- name: Check whether the stored token still works
  ansible.builtin.uri:
    url: "{{ myrole_url }}/api/v1/me"
    headers:
      Authorization: "Bearer {{ myrole_token }}"
    status_code: [200, 401]
  register: myrole_token_check
  check_mode: false
  no_log: true

- name: Replace the token
  ansible.builtin.include_tasks: replace_token.yml
  when: myrole_token_check.status == 401
```

- For a file, use `stat`, then let `slurp` fail.
- For a command, accept only the exit code or message that means "not there".
- If an API can refuse with HTTP 200, check the body too.
- An empty list from a source that is never empty is a failed read. In a script, let a read or parse error exit nonzero.
- For a file built from all hosts, require a result from every host in `ansible_play_hosts_all`. `ansible_play_hosts`
  silently drops failed and unreachable hosts.

## 2. Check mode and skipped results

A skipped task still registers its variable, without `rc`, `stdout`, `status` or `content`.

- Give read-only `command`, `shell` and `uri` probes `check_mode: false` and `changed_when: false`.
- Guard readers with `is not skipped`, not with `is defined` or `default(1)`.
- Never register the same name in two tasks: the skipped one overwrites the real result. Reset per-item facts in loops.

## 3. Destroy last

- Build the new copy beside the old one, verify it, switch, and only then delete the old one.
- Prune backups only after the new backup passed its check.
- `creates:` must name something the command writes at its very end. For a copy, write a marker after verification.
- A verification must be able to see what the copy left out: do not give both the same exclusions.
- Delete only what the role made. Check a marker or label first.

## 4. Restarts that get lost

When a host fails, its notified handlers do not run. The next run finds the file unchanged and never notifies again, so
the service keeps the old configuration while the play is green.

- Set `force_handlers: true` on the play, or `meta: flush_handlers` directly after the change and before any task that
  can fail or that needs the new configuration.
- For Compose, put a checksum of the mounted configuration in a service label. Compose then recreates the container
  whenever they differ, also after a failed run.
- Notify the restart on every input: configuration, package or checkout version, and the unit file too. `daemon_reload`
  alone leaves the running process on the old unit.
- In scripts, save "done" only after the action succeeded, and exit nonzero when it did not.

## 5. Waits add up

`retries: N` makes N + 1 attempts. The worst case is `(N + 1) * request timeout + N * delay`, times the loop items, plus
every other wait in the same run. `uri` waits 30 seconds per request unless you set `timeout`.

Write the sum down and keep the whole run under the repository's time limit, 15 minutes where none is stated. Raising a
limit hides a hung step; find the step.

## Prove it

Run the failing case, not only the good one: make the probe return an error, or fail a task after the change and run
again. Keep one test per failure path that could lose data or access.
