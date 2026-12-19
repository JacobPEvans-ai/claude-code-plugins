---
name: sandbox-subagent
description: Run direct `untrusted-job` sandbox jobs, using Qwen Cloud for verified public repos or trusted-local for allowlisted private repos, when explicitly requested or already routed there. Covers input checks, recovery, model evidence, and result verification; shared delegation policy owns placement.
---

# Sandbox subagent

Use the `untrusted-job` client for an explicit direct request or an already-established sandbox route. Follow the
caller's shared delegation policy for eligibility and placement; this skill does not choose an executor for generic
delegation. Success is a terminal job result with verified provider/model evidence and independently checked output,
not a successful start response. Keep manual-only tools outside this routed skill.

## Verify the inputs and runtime

1. Require an exact `owner/repo`, a bounded coding task, allowed files, expected behavior, verification commands, and
   whether a PR or read-only answer is expected. Include all necessary public context in the brief. Do not attach
   hidden conversation context, private paths, logs, inventory, credentials, incident details, or private repository
   content to Qwen Cloud. Never include secrets or credentials in a brief. Treat every Qwen Cloud input as public.
2. Select the lane before dispatch. For Qwen Cloud, independently verify current repository visibility, for example
   `gh repo view owner/repo --json nameWithOwner,visibility,url`; require `PUBLIC` and an exact repository match. For
   trusted-local work, require the exact private repository to be on the homelab host's allowlist. A familiar owner,
   public directory name, or repository tag is not visibility or allowlist evidence.
3. Run `untrusted-job --help` and `untrusted-job repos`. Require the repository to match the installed dispatcher's
   approved subset and the requested operation to appear in its help. For Qwen Cloud, check applicable dispatcher
   repository properties and default-branch rulesets before submission. The [public dispatcher contract](
   https://github.com/jpe-nix/nix-agent-sandbox/blob/2162d8c759f241fac8ef11853cc4ca151bf7bdc7/README.md#host-dispatcher
   ) requires an active ruleset enforcing pull requests on the default branch; classic branch protection alone does
   not satisfy that contract. Verify any repository opt-in property required by the installed dispatcher too. For
   trusted-local, verify the exact host allowlist match. A refusal or missing proof stops dispatch; do not change
   access policy or switch credentials to bypass it.
4. For Qwen Cloud, use `qwen-code-qwencloud` by default or `opencode-qwencloud`; `qwen-code` and `opencode-qwen` are
   aliases. Select models with `--model`: `qwencloud-fast` is the default, `qwencloud-balanced` is also available,
   and `qwencloud-max` is only for complex work or a brief explicitly marked `[effort: max]`. For trusted-local use
   `--profile trusted-local --tool qwen-code-local`. Capture the installed runtime version and effective
   provider/model selection from supported settings or job evidence. A requested model string, environment variable,
   launcher line, or worker self-report is not proof of effective selection. Before starting Qwen Cloud work,
   establish that fewer than three Qwen Cloud jobs are active; never exceed three concurrent jobs. If model evidence
   or capacity is unknown or throttled, stop dispatch or wait within the caller's time budget; do not loop or submit
   duplicate jobs.
5. Set `UNTRUSTED_OK=public` on every Qwen Cloud `start` and `continue`. Do not use this public-repository opt-in to
   authorize trusted-local work.

## Submit and observe one job

Use the installed command directly after the preflight passes. Replace the placeholders with the verified repository
and a shell-quoted brief appropriate to the selected lane.

For Qwen Cloud, keep the entire brief public:

```sh
UNTRUSTED_OK=public \
  untrusted-job start --tool qwen-code-qwencloud --model qwencloud-fast owner/repo 'Public coding brief with scope, checks, and output contract.'
```

For an allowlisted private repository, use the trusted-local profile:

```sh
untrusted-job start --profile trusted-local --tool qwen-code-local owner/repo 'Bounded task brief with scope, checks, and output contract.'
```

Capture the response and job ID immediately. Check that the response belongs to the requested repository, profile/tool,
and selected model. Keep that ID for all observations:

```sh
untrusted-job status <job-id>
untrusted-job result <job-id>
```

Poll `status` within a deadline chosen before submission. Read `result` only after terminal status; capture the native
result and output artifact. A local timeout does not prove the remote job ended. If start fails ambiguously or returns
no usable ID, preserve the response and reconcile using supported dispatcher evidence. Never blindly repeat `start`,
or move the same task to another executor while the first job may still publish.

For a known job, use one bounded recovery attempt after identifying and correcting the cause. Before `continue`, recheck
the job's profile/tool and exact repository. For Qwen Cloud, reverify public visibility, approved subset, model evidence
and capacity, and include `UNTRUSTED_OK=public`. For trusted-local, verify the exact host allowlist again. Continue
only the same verified repository with a new message inside the original scope:

```sh
UNTRUSTED_OK=public untrusted-job continue <job-id> 'Public correction within the original scope.'
```

For trusted-local, omit `UNTRUSTED_OK=public` when continuing the verified local job. Record the response and inspect
terminal status/result again. If the job is still active at the deadline, report it as running. An unreadable status,
missing result, throttling, and a second failure are incomplete outcomes. Preserve evidence and return control to the
caller's established routing policy without another submission.

## Verify the result

The trusted caller reads the actual output and repeats the requested checks. For a PR, verify its exact repository,
intended base, current head SHA, open and ready state, expected diff, required checks, and applicable review gates.
Leak-scan that exact head before merge; a later head change requires fresh verification. Preserve the caller's readiness
requirements. A worker's pass claim or PR URL alone is insufficient, and a requested PR with no PR is incomplete. For
read-only work, verify the answer against the requested source and confirm the job created no branch or PR.

Report the repository, job ID, observed provider/model and capacity evidence, terminal state, result artifact, PR URL
and head if present, checks actually run, and unresolved blockers. Keep publication, merge, and deployment with the
caller's existing workflow. Never ask this executor to approve gates, auto-merge, or deploy.
