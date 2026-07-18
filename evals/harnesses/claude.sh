#!/usr/bin/env bash
# Harness adapter: Claude Code CLI.  STATUS: UNVERIFIED — `claude` was not installed when this
# was written. Flags below are from the documented headless interface; confirm against
# `claude --help` before trusting a run, and delete this comment once you have.
#
# Contract: EVAL_PROMPT EVAL_OUTDIR EVAL_WORKDIR EVAL_ALLOW_DIRS EVAL_MODEL EVAL_TIMEOUT.
set -uo pipefail
command -v claude >/dev/null || { echo "claude not on PATH" >&2; exit 97; }

# claude -p "<prompt>" runs headless (print mode). --add-dir grants extra read roots;
# --dangerously-skip-permissions auto-approves tools; --model selects the model.
args=(-p "$EVAL_PROMPT" --dangerously-skip-permissions)
[ -n "${EVAL_MODEL:-}" ] && args+=(--model "$EVAL_MODEL")
# One --add-dir per skill dir (composition cases pass several, newline-separated).
while IFS= read -r d; do [ -n "$d" ] && args+=(--add-dir "$d"); done <<< "${EVAL_ALLOW_DIRS:-}"
args+=(--add-dir "$EVAL_OUTDIR")

cd "$EVAL_WORKDIR"
exec timeout "${EVAL_TIMEOUT:-900}" claude "${args[@]}"
