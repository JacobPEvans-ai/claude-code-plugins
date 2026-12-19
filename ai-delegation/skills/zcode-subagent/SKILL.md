---
name: zcode-subagent
description: Run direct Z Code jobs for non-sensitive code in verified public, approved repositories when explicitly requested or already routed to Z Code. Covers native model selection, job recovery, and result verification; shared delegation policy still owns placement.
---

# Z Code subagent

Use the installed Z Code runtime for an explicit direct request or an
already-established Z Code route. Follow the caller's shared delegation policy
for eligibility and placement; this skill does not choose an executor for
generic delegation. Success is a terminal job result with verified model
evidence and independently checked output, not a successful start response.

## Verify the inputs and runtime

1. Require an exact `owner/repo`, a bounded coding task, allowed files, expected
   behavior, verification commands, and whether a PR or read-only answer is
   expected. Include all necessary public context in the brief. Do not attach
   hidden conversation context, private paths, logs, inventory, credentials,
   incident details, or private repository content. The sandbox may publish the
   full brief; treat every input as public.
2. Independently verify current repository visibility through GitHub, for
   example `gh repo view owner/repo --json nameWithOwner,visibility,url`.
   Require `PUBLIC` and an exact repository match. A familiar owner, public
   directory name, or repository tag is not visibility evidence.
3. Run `untrusted-job --help` and `untrusted-job repos`. Require the repository to match
   the installed dispatcher's approved subset and the requested operation to
   appear in its help. Check the applicable dispatcher repository properties
   and default-branch rulesets before submission. The
   [public dispatcher contract](https://github.com/jpe-nix/nix-agent-sandbox/blob/2162d8c759f241fac8ef11853cc4ca151bf7bdc7/README.md#host-dispatcher)
   requires an active ruleset enforcing pull requests on the default branch;
   classic branch protection alone does not satisfy that contract. Verify any
   repository opt-in property required by the installed dispatcher too. A refusal
   or missing proof stops this dispatch; do not change access policy or switch
   credentials to bypass it.
4. Capture the installed runtime version, effective provider/model selection,
   and current capacity from native settings or supported telemetry. Use the
   current supported Flash model for routine work. Check the
   [native model settings](https://zcode.z.ai/en/docs/configuration) and
   [model FAQ](https://zcode.z.ai/en/docs/qa), then verify that the installed
   runtime actually offers and selects it. A model name in the brief, an
   environment variable, a launcher `model=` line, or worker self-report is
   not proof of native selection. Missing runtime/model proof is a failed
   readiness check, not permission to assume a default.
5. Read live quota and reset information before starting; consult the
   [plan FAQ](https://docs.z.ai/devpack/faq) when interpreting capacity.
   Record the observation time and available capacity without account or
   credential details. Do not freeze plan limits, promotional multipliers,
   or model versions into a second configuration. If capacity is exhausted,
   unknown, or throttled, stop dispatch or wait for the reported reset within
   the caller's time budget; do not loop or submit duplicate jobs.

## Submit and observe one job

Use the installed command directly after the preflight passes. Replace the
placeholders with the verified repository and a shell-quoted public brief:

```sh
UNTRUSTED_OK=public UNTRUSTED_JOB_JSON=1 untrusted-job start --tool zcode owner/repo 'Public coding brief with scope, checks, and output contract.'
```

Capture the response and job ID immediately. Check that the response belongs
to the requested repository and tool. Keep that ID for all observations:

```sh
untrusted-job status <job-id>
untrusted-job result <job-id> --output <local-result-file>
```

Poll `status` within a deadline chosen before submission. Read `result` only
after terminal status; capture the native result and output file. A local
timeout does not prove the remote job ended. If start fails ambiguously or
returns no usable ID, preserve the response and reconcile with the native job
view or dispatcher records. Never blindly repeat `start`, or move the same
task to another executor while the first job may still publish.

For a known job, use one bounded recovery attempt after identifying and
correcting the cause. Before `continue`, recheck the job's tool and exact
repository, public visibility, approved subset, and model/capacity evidence.
Only continue the same verified public repository with a new public message:

```sh
UNTRUSTED_OK=public UNTRUSTED_JOB_JSON=1 untrusted-job continue <job-id> 'Public correction within the original scope.'
```

Record its response and inspect terminal status/result again. If the job is
still active at the deadline, report it as running or cancel it with
`untrusted-job cancel <job-id>` when authorized, then verify terminal status.
Cancellation, throttling, an unreadable status, a missing result, and a second
failure are incomplete outcomes. Preserve evidence and return control to the
caller's established routing policy without another submission.

## Native interactive selection

When the batch runtime cannot prove or select the requested model, an
authorized interactive session can use `zcode owner/repo` for the same verified
repository. Check its installed help first. Select the model in the native
model picker and verify the effective provider/model before sending the brief;
do not invent a launcher model flag or rely on remembered defaults. Native
interactive work uses its own session/task record; record that identifier and
terminal output rather than inventing a batch job ID.

For an explicitly requested architecture task, allow one manual GLM-5.4 run
through this native selection path. Capture its model and capacity evidence,
then return routine work to the supported Flash selection. This exception
does not alter shared placement policy, install models, or authorize a
persistent configuration change.

## Verify the result

The trusted caller reads the actual output and repeats the requested checks.
For a PR, verify its exact repository, intended base, current head SHA, open
and ready state, expected diff, required checks, and applicable review gates.
Leak-scan that exact head before merge; a later head change requires fresh
verification. Preserve the caller's readiness requirements. A worker's pass
claim or PR URL alone is insufficient, and a requested PR with no PR is
incomplete. For read-only work, verify the answer against the requested public
source and confirm the job created no branch or PR.

Report the repository, job or native task ID, observed model and capacity,
terminal state, result artifact, PR URL and head if present, checks actually
run, and unresolved blockers. Keep publication, merge, and deployment with the
caller's existing workflow. Never ask this executor to approve gates,
auto-merge, or deploy.
