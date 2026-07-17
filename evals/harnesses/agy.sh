#!/usr/bin/env bash
# Harness adapter: antigravity (agy).  STATUS: verified — this is the reference adapter.
#
# Contract (set by run.sh): EVAL_PROMPT EVAL_OUTDIR EVAL_WORKDIR EVAL_ALLOW_DIR EVAL_MODEL
# EVAL_TIMEOUT. Invoke the CLI headless; write output to EVAL_OUTDIR; exit nonzero on failure.
set -uo pipefail
command -v agy >/dev/null || { echo "agy not on PATH" >&2; exit 97; }

args=(--print "$EVAL_PROMPT" --dangerously-skip-permissions)
[ -n "${EVAL_MODEL:-}" ] && args+=(--model "$EVAL_MODEL")
# Grant read access to the skill (skill mode) and always to the output dir. In control mode
# EVAL_ALLOW_DIR is empty, so nothing beyond the workdir is added.
[ -n "${EVAL_ALLOW_DIR:-}" ] && args+=(--add-dir "$EVAL_ALLOW_DIR")
args+=(--add-dir "$EVAL_OUTDIR")

cd "$EVAL_WORKDIR"
exec timeout "${EVAL_TIMEOUT:-900}" agy "${args[@]}"
