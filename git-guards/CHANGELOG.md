# Changelog

## [6.4.1](https://github.com/JacobPEvans-ai/claude-code-plugins/compare/git-guards-v6.4.0...git-guards-v6.4.1) (2026-12-31)


### Bug Fixes

* **github-workflows:** point rebase-pr to merge-pr ([#1206](https://github.com/JacobPEvans-ai/claude-code-plugins/issues/1206)) ([66467f1](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/66467f14543440bf1ed276f0edd518151d46a8c9))

## [6.4.0](https://github.com/JacobPEvans-ai/claude-code-plugins/compare/git-guards-v6.3.2...git-guards-v6.4.0) (2026-12-31)


### Features

* **git-guards:** deny hard resets and name the safe form ([#1199](https://github.com/JacobPEvans-ai/claude-code-plugins/issues/1199)) ([c1a2469](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/c1a246911cf6125c80f6de64aea074c861fe8ef1))

## [6.3.2](https://github.com/JacobPEvans-ai/claude-code-plugins/compare/git-guards-v6.3.1...git-guards-v6.3.2) (2026-12-25)


### Bug Fixes

* **guards:** read whole commands and know files in new folders ([#1124](https://github.com/JacobPEvans-ai/claude-code-plugins/issues/1124)) ([b6a6967](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/b6a69673be1333ce47f543d8295b886f8e25c9bd))

## [6.3.1](https://github.com/JacobPEvans-ai/claude-code-plugins/compare/git-guards-v6.3.0...git-guards-v6.3.1) (2026-12-24)


### Bug Fixes

* **git-guards:** answer with deny or no decision ([#1118](https://github.com/JacobPEvans-ai/claude-code-plugins/issues/1118)) ([7e5afd5](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/7e5afd5ccead56dbba41cc7c327628ef09b0bf38))

## [6.3.0](https://github.com/JacobPEvans-ai/claude-code-plugins/compare/git-guards-v6.2.7...git-guards-v6.3.0) (2026-12-23)


### Features

* **agent:** qwen-code-local run j-4e4e28af28045aa2 ([6573632](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/65736329a2925fbcf1771d6ed713a9a533ef5ad1))

## [6.2.7](https://github.com/JacobPEvans-ai/claude-code-plugins/compare/git-guards-v6.2.6...git-guards-v6.2.7) (2026-12-22)


### Bug Fixes

* **content-guards:** stop refusing scratch files and drafts ([#1091](https://github.com/JacobPEvans-ai/claude-code-plugins/issues/1091)) ([1eb6e87](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/1eb6e8787ddc38b49b602a86389879b498b3754e))

## [6.2.6](https://github.com/JacobPEvans-ai/claude-code-plugins/compare/git-guards-v6.2.5...git-guards-v6.2.6) (2026-12-06)


### Bug Fixes

* **git-guards:** align the merge guard and PR sweep rules with the current merge policy ([#995](https://github.com/JacobPEvans-ai/claude-code-plugins/issues/995)) ([ddb4f1e](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/ddb4f1e0bf6704e2ef1ab514b2a871a1cf483b16))

## [6.2.5](https://github.com/JacobPEvans-ai/claude-code-plugins/compare/git-guards-v6.2.4...git-guards-v6.2.5) (2026-11-22)


### Bug Fixes

* **guards:** judge-down rule, block messages that name the allowed form, two false positives ([#886](https://github.com/JacobPEvans-ai/claude-code-plugins/issues/886)) ([937df4e](https://github.com/JacobPEvans-ai/claude-code-plugins/commit/937df4ea13a6a4ef3e66fd39c717334b2ace249c))

## [6.2.4](https://github.com/dryvist/claude-code-plugins/compare/git-guards-v6.2.3...git-guards-v6.2.4) (2026-09-25)


### Bug Fixes

* **git-guards:** remove the worktree-reminder UserPromptSubmit hook ([c4cd574](https://github.com/dryvist/claude-code-plugins/commit/c4cd574dc8abaeff2017c5fdbf4c9e612668173d))
* **hooks:** remove the worktree-reminder and post-pr-create hooks ([e5a21dd](https://github.com/dryvist/claude-code-plugins/commit/e5a21dd791d5119fb55db3d64ad933aae1afca83))

## [6.2.3](https://github.com/dryvist/claude-code-plugins/compare/git-guards-v6.2.2...git-guards-v6.2.3) (2026-09-22)


### Bug Fixes

* **git-guards,script-guards:** fire worktree reminder once per session; drop research-reminder ([#524](https://github.com/dryvist/claude-code-plugins/issues/524)) ([5d6f2eb](https://github.com/dryvist/claude-code-plugins/commit/5d6f2eb950a46d2b82e1463799d514679dbd0a23))

## [6.2.2](https://github.com/dryvist/claude-code-plugins/compare/git-guards-v6.2.1...git-guards-v6.2.2) (2026-09-15)


### Bug Fixes

* **git-guards:** close gh api/graphql bypass of the pr-comment deny ([#507](https://github.com/dryvist/claude-code-plugins/issues/507)) ([7e9aa6f](https://github.com/dryvist/claude-code-plugins/commit/7e9aa6f4947d332eb1a248e6cb531a9416222794))
