# content-guards — Architecture

Pre-flight and post-flight content validation through 6 hooks across PreToolUse and
PostToolUse events. These run automatically on every qualifying tool call.

## Validation Pipeline

```mermaid
flowchart TD
    classDef pre fill:#fff3e0,stroke:#e65100,color:#bf360c
    classDef post fill:#e3f2fd,stroke:#1565c0,color:#0d47a1
    classDef tool fill:#f5f5f5,stroke:#616161,color:#212121

    subgraph PRE ["PreToolUse — before content is written"]
        direction TB
        LG["leakage-guard.py\nmatcher: Write | Edit"]:::pre
        CG["credential-guard.py\nmatcher: Write | Edit | MultiEdit | Bash"]:::pre
        WS["script question (prompt hook)\nmatcher: Write"]:::pre
        IS["inline-script-guard.sh\nmatcher: Edit"]:::pre
    end

    TOOL["Tool executes\n(Write, Edit, Bash)"]:::tool

    subgraph POST ["PostToolUse — after content is written"]
        direction TB
        MV["validate-markdown.sh\nmatcher: Write | Edit"]:::post
        RV["validate-readme.py\nmatcher: Write | Edit"]:::post
    end

    PRE -->|"pass (exit 0)"| TOOL
    PRE -->|"block"| BLOCKED["Operation denied"]
    TOOL --> POST
    POST -->|"warn"| WARN["Lint warnings injected\ninto assistant context"]

    classDef block fill:#ffebee,stroke:#c62828,color:#b71c1c
    class BLOCKED block
```

## Hook Details

| Hook | Event | Matcher | What It Does |
|------|-------|---------|-------------|
| leakage-guard | PreToolUse | Write, Edit | Blocks private host IPs / VMIDs in public-repo writes |
| credential-guard | PreToolUse | Write, Edit, MultiEdit, Bash | Blocks credential shapes, secret redirects and non-private IPs under a public path; warns on literal passwords |
| script question | PreToolUse | Write | A native prompt hook for `.sh`, `.bash`, `.py`, `.js`, `.ts` and `.mjs`: asks whether a native option, a maintained tool or existing code does the job |
| inline-script-guard | PreToolUse | Edit | Blocks long shell code inside `.nix` and workflow YAML files |
| markdown-validator | PostToolUse | Write, Edit | Runs markdownlint on written files |
| readme-validator | PostToolUse | Write, Edit | Checks README required sections and badges |

## Where Guards Fire

These hooks run on every file write across all workflows — `/ship`, `/finalize-pr`,
`/resolve-pr-threads`, manual edits, and any other skill that writes files.

See [git-guards/ARCHITECTURE.md](../git-guards/ARCHITECTURE.md) for the companion
runtime protection hooks.
