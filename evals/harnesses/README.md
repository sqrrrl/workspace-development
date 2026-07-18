# Harness adapters

One adapter per CLI. `run.sh <case> <mode> <harness>` picks `harnesses/<harness>.sh`. The
adapter is the **only** place a harness's specific flags live — the prompt, the skill/control
framing, and grading are identical across all of them, so scores compare directly.

## Contract

`run.sh` exports these and runs `bash harnesses/<harness>.sh`:

| env var | meaning |
|---|---|
| `EVAL_PROMPT` | the full prompt to send |
| `EVAL_OUTDIR` | absolute dir the agent must write its output files into |
| `EVAL_WORKDIR` | cwd to start the agent in (a neutral empty dir) |
| `EVAL_ALLOW_DIRS` | **newline-separated** dirs to grant read access to (the skill(s), in skill mode; more than one = a composition case); **empty in control mode** |
| `EVAL_MODEL` | model string, harness-specific; empty means the harness default |
| `EVAL_TIMEOUT` | seconds |

The adapter must: run the CLI **headless / non-interactive**, auto-approving tools; grant read
access to `EVAL_ALLOW_DIRS` (when non-empty) and `EVAL_OUTDIR`; and exit nonzero on failure.
Keep it to a dozen lines — if it grows, the complexity belongs in the CLI, not here.

## Isolation

Control-mode isolation is **primarily the prompt instruction** ("do not read anything under
the repo"). `run.sh` backs it up structurally by starting the agent in a neutral cwd and
leaving `EVAL_ALLOW_DIRS` empty. Real filesystem sandboxing is a per-harness bonus — wire it in
the adapter if the CLI offers it (e.g. Codex sandboxes to cwd by default), but don't assume it.
If a control run's output ever cites the skill, the isolation failed for that harness — treat
that run as void and harden the adapter.

## Status

| adapter | status |
|---|---|
| `agy.sh` | **verified** — the reference adapter |
| `claude.sh` | unverified — `claude` wasn't installed; flags from the documented interface |
| `codex.sh` | unverified — `codex` wasn't installed; flags need confirming |

Unverified adapters exit 97 if the CLI isn't on PATH. Before trusting one, confirm its flags
against the live `--help`, do a throwaway run, and delete the "UNVERIFIED" banner.

## Adding a harness

1. Copy `agy.sh`, rename, swap in the CLI's headless invocation.
2. Map the contract: prompt as an argument, `EVAL_MODEL` → the model flag, `EVAL_ALLOW_DIRS` →
   whatever grants a read root, `EVAL_OUTDIR` → also readable/writable.
3. Make sure control mode genuinely can't reach the repo (see Isolation).
4. `./run.sh <case> control <harness>` first — if the control passes suspiciously well, check
   it didn't read the skill.
