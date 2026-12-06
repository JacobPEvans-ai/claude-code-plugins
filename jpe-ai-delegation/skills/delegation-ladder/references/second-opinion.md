# Second-opinion review (agy)

Antigravity (`agy`) is both the lowest subscription executor rung on the ladder
and an independent second-opinion reviewer for a high-risk diff. Use it on
public repos and on trusted repos the operator names.

Non-interactive call, checked with `agy --help`:

```sh
agy -p="Read <brief-file> and review the diff it names. Reply with findings only, one per line: SEVERITY | file:line | issue." \
  --add-dir <dir-holding-brief-and-diff> --model gemini-4-hydrogen-medium --effort medium --mode plan --output-format text
```

- `-p` takes its prompt as a value. It does not read stdin, so put the paths to
  the brief and diff inside the prompt, and pass their directory with `--add-dir`.
- Pass `--model gemini-4-hydrogen-medium --effort medium` explicitly. `agy models`
  also lists Claude models, which this policy forbids here.
- `--mode plan` is the flag agy documents for plan mode. Its help does not say it
  blocks writes, so the brief must also say not to edit.
- Read stdout and the exit code. A non-zero exit or empty reply is a failed
  review. Never report it as a pass.