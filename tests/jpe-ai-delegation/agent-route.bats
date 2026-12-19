#!/usr/bin/env bats

setup() {
  REPO_ROOT="$(cd "$BATS_TEST_DIRNAME/../.." && pwd)"
  PATH="$REPO_ROOT/jpe-ai-delegation/scripts:$PATH"
  export PATH
  unset AGENT_ROUTE_CODEX_QUOTA AGENT_ROUTE_GLM_MODEL AGENT_ROUTE_OPENCODE_GO_MODEL
  unset LLM_ROUTER_URL LLM_ROUTER_TOKEN_FILE LITELLM_LOCAL_BASE_URL
  export AGENT_ROUTE_SANDBOX_AVAILABLE=no
  export AGENT_ROUTE_AGY_AVAILABLE=no
}

assert_route() {
  local expected=$1
  local codex_quota=$2
  local kind=$3
  shift 3
  run env AGENT_ROUTE_CODEX_QUOTA="$codex_quota" "$@" agent-route "$kind"
  [ "$status" -eq 0 ]
  [ "$output" = "$expected" ]
}

@test "quota-available Codex takes private and other work" {
  for kind in private other; do
    assert_route Codex available "$kind" AGENT_ROUTE_SANDBOX_AVAILABLE=yes AGENT_ROUTE_GLM_MODEL=glm AGENT_ROUTE_OPENCODE_GO_MODEL=go LITELLM_LOCAL_BASE_URL=http://localhost
  done
}

@test "eligible public coding selects the sandbox before Codex and GLM" {
  assert_route 'Qwen sandbox' available code AGENT_ROUTE_SANDBOX_AVAILABLE=yes AGENT_ROUTE_GLM_MODEL=glm LITELLM_LOCAL_BASE_URL=http://localhost
  assert_route 'Qwen sandbox' exhausted code AGENT_ROUTE_SANDBOX_AVAILABLE=yes AGENT_ROUTE_GLM_MODEL=glm LITELLM_LOCAL_BASE_URL=http://localhost
}

@test "private work never selects a sandbox or the public-only gateways" {
  run env AGENT_ROUTE_CODEX_QUOTA=exhausted AGENT_ROUTE_SANDBOX_AVAILABLE=yes AGENT_ROUTE_GLM_MODEL=glm AGENT_ROUTE_OPENCODE_GO_MODEL=go LITELLM_LOCAL_BASE_URL=http://localhost agent-route private
  [ "$status" -eq 1 ]
  [ "$output" = 'agent-route: no eligible executor' ]
  run jq -e '.kinds.private.rungs | any(.gate == "sandbox" or .gate == "glm" or .gate == "opencode-go")' "$REPO_ROOT/jpe-ai-delegation/skills/delegation-ladder/ladder.json"
  [ "$status" -eq 1 ]
}

@test "read-only and other work never selects a sandbox" {
  assert_route Codex available other AGENT_ROUTE_SANDBOX_AVAILABLE=yes
  run env AGENT_ROUTE_CODEX_QUOTA=exhausted AGENT_ROUTE_SANDBOX_AVAILABLE=yes agent-route other
  [ "$status" -eq 1 ]
  [ "$output" = 'agent-route: no eligible executor' ]
  run jq -e '[.kinds.other.rungs[].name] | any(test("sandbox"))' "$REPO_ROOT/jpe-ai-delegation/skills/delegation-ladder/ladder.json"
  [ "$status" -eq 1 ]
}

@test "GLM then OpenCode Go are eligible for public kinds while capped" {
  for kind in code other; do
    assert_route 'Z.ai GLM' exhausted "$kind" AGENT_ROUTE_GLM_MODEL=glm AGENT_ROUTE_OPENCODE_GO_MODEL=go LITELLM_LOCAL_BASE_URL=http://localhost
    assert_route 'OpenCode Go' exhausted "$kind" AGENT_ROUTE_OPENCODE_GO_MODEL=go LITELLM_LOCAL_BASE_URL=http://localhost
  done
}

@test "unconfigured gateways do not qualify, leaving no eligible executor" {
  for kind in code private other; do
    run env AGENT_ROUTE_CODEX_QUOTA=exhausted agent-route "$kind"
    [ "$status" -eq 1 ]
    [ "$output" = 'agent-route: no eligible executor' ]
    run env AGENT_ROUTE_CODEX_QUOTA=exhausted AGENT_ROUTE_SANDBOX_AVAILABLE=no AGENT_ROUTE_GLM_MODEL=glm AGENT_ROUTE_OPENCODE_GO_MODEL=go agent-route "$kind"
    [ "$status" -eq 1 ]
    [ "$output" = 'agent-route: no eligible executor' ]
  done
}

@test "sandbox availability is detected natively when not overridden" {
  mkdir -p "$BATS_TEST_TMPDIR/bin"
  printf '#!/usr/bin/env bash\nexit 0\n' > "$BATS_TEST_TMPDIR/bin/untrusted-job"
  chmod +x "$BATS_TEST_TMPDIR/bin/untrusted-job"
  run env -u AGENT_ROUTE_SANDBOX_AVAILABLE AGENT_ROUTE_CODEX_QUOTA=exhausted PATH="$BATS_TEST_TMPDIR/bin:$PATH" agent-route code
  [ "$status" -eq 0 ]
  [ "$output" = 'Qwen sandbox' ]
}

@test "the command checks codex-quota before fallback eligibility" {
  mkdir -p "$BATS_TEST_TMPDIR/bin"
  cat > "$BATS_TEST_TMPDIR/bin/codex-quota" <<'STUB'
#!/usr/bin/env bash
exit "$CODEX_QUOTA_EXIT"
STUB
  chmod +x "$BATS_TEST_TMPDIR/bin/codex-quota"
  run env -u AGENT_ROUTE_SANDBOX_AVAILABLE -u AGENT_ROUTE_CODEX_QUOTA CODEX_QUOTA_EXIT=0 PATH="$BATS_TEST_TMPDIR/bin:$PATH" agent-route private
  [ "$status" -eq 0 ]
  [ "$output" = Codex ]
  run env -u AGENT_ROUTE_CODEX_QUOTA CODEX_QUOTA_EXIT=1 AGENT_ROUTE_SANDBOX_AVAILABLE=yes PATH="$BATS_TEST_TMPDIR/bin:$PATH" agent-route code
  [ "$status" -eq 0 ]
  [ "$output" = 'Qwen sandbox' ]
  run env -u AGENT_ROUTE_SANDBOX_AVAILABLE -u AGENT_ROUTE_CODEX_QUOTA CODEX_QUOTA_EXIT=127 PATH="$BATS_TEST_TMPDIR/bin:$PATH" agent-route code
  [ "$status" -eq 1 ]
  [ "$output" = 'agent-route: Codex quota status unavailable' ]
}

@test "unknown kinds, flags and quota overrides are rejected" {
  run agent-route unknown
  [ "$status" -eq 2 ]
  [ "$output" = 'agent-route: unknown kind: unknown' ]
  run agent-route code --zcode available
  [ "$status" -eq 2 ]
  [ "$output" = 'agent-route: usage: agent-route <code|private|other>' ]
  run env AGENT_ROUTE_CODEX_QUOTA=maybe agent-route code
  [ "$status" -eq 2 ]
}

@test "Antigravity is the fallback rung below Codex and all other subscriptions" {
  for kind in code private other; do
    assert_route Antigravity exhausted "$kind" AGENT_ROUTE_AGY_AVAILABLE=yes
  done
  assert_route Codex available private AGENT_ROUTE_AGY_AVAILABLE=yes
  assert_route 'OpenCode Go' exhausted other AGENT_ROUTE_OPENCODE_GO_MODEL=go LITELLM_LOCAL_BASE_URL=http://localhost AGENT_ROUTE_AGY_AVAILABLE=yes
}

@test "--command prints the worker command after the route line" {
  run env AGENT_ROUTE_CODEX_QUOTA=available agent-route private --command
  [ "$status" -eq 0 ]
  [ "${lines[0]}" = 'Codex' ]
  [ "${lines[1]}" = "codex exec --json -s workspace-write -c 'model_reasoning_effort=\"xhigh\"' --skip-git-repo-check -m '<luna-model>' -o '<output-file>' -" ]
  run env AGENT_ROUTE_CODEX_QUOTA=exhausted AGENT_ROUTE_SANDBOX_AVAILABLE=yes agent-route code --command
  [ "$status" -eq 0 ]
  [ "${lines[0]}" = 'Qwen sandbox' ]
  [ "${lines[1]}" = "untrusted-job start --tool opencode-qwen '<owner/repo>' '<prompt>'" ]
  run env AGENT_ROUTE_CODEX_QUOTA=exhausted AGENT_ROUTE_AGY_AVAILABLE=yes agent-route private --command
  [ "$status" -eq 0 ]
  [ "${lines[0]}" = 'Antigravity' ]
  [ "${lines[1]}" = "agy --model gemini-4-hydrogen-medium --effort medium --mode accept-edits --sandbox --output-format stream-json '--print=<prompt-file>'" ]
  run env AGENT_ROUTE_CODEX_QUOTA=exhausted AGENT_ROUTE_GLM_MODEL=glm LITELLM_LOCAL_BASE_URL=http://localhost agent-route other --command
  [ "$status" -eq 0 ]
  [ "${lines[0]}" = 'Z.ai GLM' ]
  [ "${lines[1]}" = 'no worker command: Z.ai GLM' ]
  run env AGENT_ROUTE_CODEX_QUOTA=exhausted AGENT_ROUTE_OPENCODE_GO_MODEL=go LITELLM_LOCAL_BASE_URL=http://localhost agent-route other --command
  [ "$status" -eq 0 ]
  [ "${lines[0]}" = 'OpenCode Go' ]
  [ "${lines[1]}" = 'no worker command: OpenCode Go' ]
}

@test "Antigravity availability is detected natively when not overridden" {
  mkdir -p "$BATS_TEST_TMPDIR/bin"
  printf '#!/usr/bin/env bash\nexit 0\n' > "$BATS_TEST_TMPDIR/bin/agy"
  chmod +x "$BATS_TEST_TMPDIR/bin/agy"
  run env -u AGENT_ROUTE_AGY_AVAILABLE AGENT_ROUTE_CODEX_QUOTA=exhausted PATH="$BATS_TEST_TMPDIR/bin:$PATH" agent-route private
  [ "$status" -eq 0 ]
  [ "$output" = 'Antigravity' ]
}
