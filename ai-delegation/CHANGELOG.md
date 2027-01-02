# Changelog

## [6.24.3](https://github.com/JacobPEvans-ai/claude-code-plugins/compare/ai-delegation-v6.24.2...ai-delegation-v6.24.3) (2027-01-02)


### Bug Fixes

* **skills:** state the version of three bundled skills ([#1212](https://github.com/JacobPEvans-ai/claude-code-plugins/issues/1212)) ([f627d55](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/f627d55fe6254198228c22f0c2b6d63c5002bbb0))

## [6.24.2](https://github.com/JacobPEvans-ai/claude-code-plugins/compare/ai-delegation-v6.24.1...ai-delegation-v6.24.2) (2026-12-31)


### Bug Fixes

* **skills:** correct wrong places and remove dated text ([#1203](https://github.com/JacobPEvans-ai/claude-code-plugins/issues/1203)) ([b274629](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/b2746296d7388adc1c5753b3ab22d8fc293e1746))

## [6.24.1](https://github.com/JacobPEvans-ai/claude-code-plugins/compare/ai-delegation-v6.24.0...ai-delegation-v6.24.1) (2026-12-28)


### Bug Fixes

* **ai-delegation:** let the router choose the sampling of a fast call ([#1164](https://github.com/JacobPEvans-ai/claude-code-plugins/issues/1164)) ([aada544](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/aada5440cab6f57f1f6a2d9fb1bf336ddee00702))

## [6.24.0](https://github.com/JacobPEvans-ai/claude-code-plugins/compare/ai-delegation-v6.23.0...ai-delegation-v6.24.0) (2026-12-27)


### Features

* **ai-delegation:** send simple steps to local models first ([#1160](https://github.com/JacobPEvans-ai/claude-code-plugins/issues/1160)) ([23ef32e](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/23ef32ef37fee54c5fe299264ed69d264014c7e4))


### Bug Fixes

* **ai-delegation:** keep the shared-text-first rule for every delegate ([#1162](https://github.com/JacobPEvans-ai/claude-code-plugins/issues/1162)) ([011617e](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/011617e8d09a8ea3f3b20e9996b578abe3e26093))

## [6.23.0](https://github.com/JacobPEvans-ai/claude-code-plugins/compare/ai-delegation-v6.22.0...ai-delegation-v6.23.0) (2026-12-27)


### Features

* **ai-delegation:** let premium-agent-orchestration run in any CLI ([#1158](https://github.com/JacobPEvans-ai/claude-code-plugins/issues/1158)) ([17a014c](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/17a014cb2d9f3de8ded56035d3254181c0ec80cb))

## [6.22.0](https://github.com/JacobPEvans-ai/claude-code-plugins/compare/ai-delegation-v6.21.1...ai-delegation-v6.22.0) (2026-12-25)


### Features

* **ai-delegation:** shorten orchestrator mode and fold local-subagents ([#1138](https://github.com/JacobPEvans-ai/claude-code-plugins/issues/1138)) ([f7ef9a5](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/f7ef9a50bc59c275a8fb3851e174f442779bf33d))

## [6.21.1](https://github.com/JacobPEvans-ai/claude-code-plugins/compare/ai-delegation-v6.21.0...ai-delegation-v6.21.1) (2026-12-24)


### Bug Fixes

* remove superseded skills that other skills and rules replace ([#1121](https://github.com/JacobPEvans-ai/claude-code-plugins/issues/1121)) ([79f69b1](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/79f69b145a6b8d1326f4c39136e9f6b08c7f2b9e))

## [6.21.0](https://github.com/JacobPEvans-ai/claude-code-plugins/compare/ai-delegation-v6.20.1...ai-delegation-v6.21.0) (2026-12-19)


### Features

* **ai-delegation:** sandbox-subagent skill replaces zcode-subagent ([#1056](https://github.com/JacobPEvans-ai/claude-code-plugins/issues/1056)) ([26450e3](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/26450e3081a240b530ef478dd0003c4d687fd936))

## [6.20.1](https://github.com/JacobPEvans-ai/claude-code-plugins/compare/ai-delegation-v6.20.0...ai-delegation-v6.20.1) (2026-12-19)


### Bug Fixes

* **jpe-ai-delegation:** route sandbox jobs through untrusted-job and stop ranking ZCode ([#1046](https://github.com/JacobPEvans-ai/claude-code-plugins/issues/1046)) ([68f1425](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/68f14250bb89ed4b0467d4d302c9afa990cd2a85))

## [6.20.0](https://github.com/JacobPEvans-ai/claude-code-plugins/compare/ai-delegation-v6.19.1...ai-delegation-v6.20.0) (2026-12-09)


### Features

* **ai-delegation:** add direct Z Code job skill ([#1034](https://github.com/JacobPEvans-ai/claude-code-plugins/issues/1034)) ([d29f81f](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/d29f81f45a223fe7779c1287bc99693b28fa3e3a))

## [6.19.1](https://github.com/JacobPEvans-ai/claude-code-plugins/compare/ai-delegation-v6.19.0...ai-delegation-v6.19.1) (2026-11-28)


### Bug Fixes

* **ai-delegation:** skills leave executor placement to the delegation hook ([#942](https://github.com/JacobPEvans-ai/claude-code-plugins/issues/942)) ([3c87169](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/3c87169ae0d476872caa04c32398a7c4bb58ce79))

## [6.19.0](https://github.com/JacobPEvans-ai/claude-code-plugins/compare/ai-delegation-v6.18.0...ai-delegation-v6.19.0) (2026-11-26)


### Features

* **ai-delegation:** add prefix-cache chaining and session affinity to fast-subagent ([#916](https://github.com/JacobPEvans-ai/claude-code-plugins/issues/916)) ([aaace53](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/aaace534d74f7bb35f8bcdf76cd65552a48b5e79))

## [6.18.0](https://github.com/JacobPEvans-ai/claude-code-plugins/compare/ai-delegation-v6.17.0...ai-delegation-v6.18.0) (2026-11-22)


### Features

* **ai-delegation:** event monitors replace the timed idle sweep ([#884](https://github.com/JacobPEvans-ai/claude-code-plugins/issues/884)) ([b658e79](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/b658e79742fc427a1e4f687bf3696ac49b393234))

## [6.17.0](https://github.com/JacobPEvans-ai/claude-code-plugins/compare/ai-delegation-v6.16.0...ai-delegation-v6.17.0) (2026-11-17)


### Features

* **ai-delegation:** run agentops orchestrate from premium-agent-orchestration ([#831](https://github.com/JacobPEvans-ai/claude-code-plugins/issues/831)) ([8077bad](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/8077bad312da6ce1b761bb4d7a5bd64cbee09032))

## [6.16.0](https://github.com/dryvist/claude-code-plugins/compare/ai-delegation-v6.15.0...ai-delegation-v6.16.0) (2026-11-12)


### Features

* add standing rules for agent calls, repeated jobs, session waits and single sources ([#787](https://github.com/dryvist/claude-code-plugins/issues/787)) ([4809c0c](https://github.com/dryvist/claude-code-plugins/commit/4809c0c96d3f80fe1055c80aed74d10dca7108f2))

## [6.15.0](https://github.com/dryvist/claude-code-plugins/compare/ai-delegation-v6.14.0...ai-delegation-v6.15.0) (2026-11-11)


### Features

* **delegation:** keep every worker busy with scheduled idle sweeps and productivity checks ([#775](https://github.com/dryvist/claude-code-plugins/issues/775)) ([a65e8de](https://github.com/dryvist/claude-code-plugins/commit/a65e8de2a98716c54c3e16b175de8794a8b922d7))

## [6.14.0](https://github.com/dryvist/claude-code-plugins/compare/ai-delegation-v6.13.0...ai-delegation-v6.14.0) (2026-11-09)


### Features

* **evals:** add eval suites for local-subagents, premium-agent-orchestration, goal, and replan ([#743](https://github.com/dryvist/claude-code-plugins/issues/743)) ([968a84a](https://github.com/dryvist/claude-code-plugins/commit/968a84a4652a868fa0c1a0285f1b666256a83f5d))

## [6.13.0](https://github.com/dryvist/claude-code-plugins/compare/ai-delegation-v6.12.0...ai-delegation-v6.13.0) (2026-11-09)


### Features

* **delegation:** route ZCode or Codex by sensitivity, other subscriptions, then Haiku; the orchestrator never works solo ([#736](https://github.com/dryvist/claude-code-plugins/issues/736)) ([c90adc5](https://github.com/dryvist/claude-code-plugins/commit/c90adc50445e8a60229bf12e50d2c2743cd7c439))

## [6.12.0](https://github.com/dryvist/claude-code-plugins/compare/ai-delegation-v6.11.0...ai-delegation-v6.12.0) (2026-11-01)


### Features

* **ai-delegation:** make premium-agent-orchestration an inject-anytime reset ([#680](https://github.com/dryvist/claude-code-plugins/issues/680)) ([30b0372](https://github.com/dryvist/claude-code-plugins/commit/30b03722f2495d4c14c97dcf497a2aa29754fdf1))

## [6.11.0](https://github.com/dryvist/claude-code-plugins/compare/ai-delegation-v6.10.0...ai-delegation-v6.11.0) (2026-10-24)


### Features

* **git-workflows:** retire sync-main and git-flow-next in favor of Git Town ([#653](https://github.com/dryvist/claude-code-plugins/issues/653)) ([3930fda](https://github.com/dryvist/claude-code-plugins/commit/3930fda284cbd998b2cedff739c6c5b8e38e4dfd))

## [6.10.0](https://github.com/dryvist/claude-code-plugins/compare/ai-delegation-v6.9.3...ai-delegation-v6.10.0) (2026-10-24)


### Features

* **jpe-ai-delegation:** read Codex results from -o and log every failure reason ([#646](https://github.com/dryvist/claude-code-plugins/issues/646)) ([aaf0455](https://github.com/dryvist/claude-code-plugins/commit/aaf0455886e5d45df57e05114ebc166a12bcc07b))

## [6.9.3](https://github.com/dryvist/claude-code-plugins/compare/ai-delegation-v6.9.2...ai-delegation-v6.9.3) (2026-10-18)


### Bug Fixes

* **jpe-ai-delegation:** state ZCode PRs open ready with human:review ([#639](https://github.com/dryvist/claude-code-plugins/issues/639)) ([a266820](https://github.com/dryvist/claude-code-plugins/commit/a26682049e56602657addf1d70b8574ad9849e08))

## [6.9.2](https://github.com/dryvist/claude-code-plugins/compare/ai-delegation-v6.9.1...ai-delegation-v6.9.2) (2026-10-18)


### Bug Fixes

* **ai-delegation:** point model-tiers backend choice at the core Delegation block ([#636](https://github.com/dryvist/claude-code-plugins/issues/636)) ([7e5b4d8](https://github.com/dryvist/claude-code-plugins/commit/7e5b4d8430f36b7dd4885509874f505a626c5c5c))

## [6.9.1](https://github.com/dryvist/claude-code-plugins/compare/ai-delegation-v6.9.0...ai-delegation-v6.9.1) (2026-10-18)


### Bug Fixes

* **delegation:** gate large fan-outs on machine load, not a worker cap ([#633](https://github.com/dryvist/claude-code-plugins/issues/633)) ([25e8326](https://github.com/dryvist/claude-code-plugins/commit/25e8326b385e24d8309c9b7d6ef4924a3343e558))

## [6.9.0](https://github.com/dryvist/claude-code-plugins/compare/ai-delegation-v6.8.0...ai-delegation-v6.9.0) (2026-10-13)


### Features

* **jpe-ai-delegation:** add maintainer-specific delegation ladder plugin ([#613](https://github.com/dryvist/claude-code-plugins/issues/613)) ([0569795](https://github.com/dryvist/claude-code-plugins/commit/05697952f1808478b0b1de7dc67b6fb3bb46603b))

## [6.8.0](https://github.com/dryvist/claude-code-plugins/compare/ai-delegation-v6.7.1...ai-delegation-v6.8.0) (2026-10-12)


### Features

* **ai-delegation:** route named roster spawns to Codex first ([#603](https://github.com/dryvist/claude-code-plugins/issues/603)) ([98aa911](https://github.com/dryvist/claude-code-plugins/commit/98aa9117b5cfe2a441cd269828fadc9d1cf09961))

## [6.7.1](https://github.com/dryvist/claude-code-plugins/compare/ai-delegation-v6.7.0...ai-delegation-v6.7.1) (2026-10-12)


### Bug Fixes

* **ai-delegation:** default fast-subagent to small ([35aa44b](https://github.com/dryvist/claude-code-plugins/commit/35aa44b15a1f92a15c8cef1ddec500f282e8614a))
* **ai-delegation:** default fast-subagent to small ([#599](https://github.com/dryvist/claude-code-plugins/issues/599)) ([eac5f91](https://github.com/dryvist/claude-code-plugins/commit/eac5f9149203ac81819e6ebceec42990980236bd))

## [6.7.0](https://github.com/dryvist/claude-code-plugins/compare/ai-delegation-v6.6.1...ai-delegation-v6.7.0) (2026-10-11)


### Features

* **ai-delegation:** route opencode, qwen-code, and cursor-agent by name ([#573](https://github.com/dryvist/claude-code-plugins/issues/573)) ([dfb1cf8](https://github.com/dryvist/claude-code-plugins/commit/dfb1cf8c528abf69cc7c896c29866f12994cb516))

## [6.6.1](https://github.com/dryvist/claude-code-plugins/compare/ai-delegation-v6.6.0...ai-delegation-v6.6.1) (2026-10-10)


### Bug Fixes

* **ai-delegation:** default every Luna and Haiku effort to xhigh and pick the model without versions ([#581](https://github.com/dryvist/claude-code-plugins/issues/581)) ([4a0b704](https://github.com/dryvist/claude-code-plugins/commit/4a0b704d7cefd8cdbf89d6387c15017f97d31c84))
* **ai-delegation:** restrict Codex to the Luna family at high, xhigh or max ([#579](https://github.com/dryvist/claude-code-plugins/issues/579)) ([32a2e89](https://github.com/dryvist/claude-code-plugins/commit/32a2e8921b43fd378be94132b399ae3023cd6741))

## [6.6.0](https://github.com/dryvist/claude-code-plugins/compare/ai-delegation-v6.5.0...ai-delegation-v6.6.0) (2026-10-10)


### Features

* **skills:** Claude project routes and cloud-session skips ([#576](https://github.com/dryvist/claude-code-plugins/issues/576)) ([7c4912a](https://github.com/dryvist/claude-code-plugins/commit/7c4912a5450767fc804595ee2946266225a5f5fb))

## [6.5.0](https://github.com/dryvist/claude-code-plugins/compare/ai-delegation-v6.4.1...ai-delegation-v6.5.0) (2026-10-10)


### Features

* **ai-delegation:** subagent router and permission judge mods ([#574](https://github.com/dryvist/claude-code-plugins/issues/574)) ([c9095f5](https://github.com/dryvist/claude-code-plugins/commit/c9095f593d672924ef44addd16d29f68d73629d7))

## [6.4.1](https://github.com/dryvist/claude-code-plugins/compare/ai-delegation-v6.4.0...ai-delegation-v6.4.1) (2026-10-04)


### Bug Fixes

* **ai-delegation:** keep command output as data ([6824af3](https://github.com/dryvist/claude-code-plugins/commit/6824af3a512badbb7725d53612f0fd12abd3ae1b))

## [6.4.0](https://github.com/dryvist/claude-code-plugins/compare/ai-delegation-v6.3.2...ai-delegation-v6.4.0) (2026-10-03)


### Features

* **ai-delegation:** route coding work to ZCode ([a053d81](https://github.com/dryvist/claude-code-plugins/commit/a053d81e267b3b7e2545a9868008fa0b9724c1ef))
* **ai-delegation:** route eligible coding work to ZCode ([a65fa45](https://github.com/dryvist/claude-code-plugins/commit/a65fa452e52970c146728327407ca9f2c4012bc1))

## [6.3.2](https://github.com/dryvist/claude-code-plugins/compare/ai-delegation-v6.3.1...ai-delegation-v6.3.2) (2026-09-19)


### Bug Fixes

* **ai-delegation:** align delegate-to-ai and local-subagents on the shared router ([71a6967](https://github.com/dryvist/claude-code-plugins/commit/71a6967b057678c1207232bb253ec1a836d0fc5b))

## [6.3.1](https://github.com/dryvist/claude-code-plugins/compare/ai-delegation-v6.3.0...ai-delegation-v6.3.1) (2026-09-19)


### Bug Fixes

* **fast-subagent:** exit 7 on an empty completion instead of silent success ([#515](https://github.com/dryvist/claude-code-plugins/issues/515)) ([58a28db](https://github.com/dryvist/claude-code-plugins/commit/58a28db37e5691358cd74b01c1b019df60423dcc))

## [6.3.0](https://github.com/dryvist/claude-code-plugins/compare/ai-delegation-v6.2.1...ai-delegation-v6.3.0) (2026-09-18)


### Features

* **ai-delegation:** add fast-subagent skill and one-command helper ([#510](https://github.com/dryvist/claude-code-plugins/issues/510)) ([0e642a5](https://github.com/dryvist/claude-code-plugins/commit/0e642a5cec5834afce2ae2098f7230031703ade5))
