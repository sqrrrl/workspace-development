#!/usr/bin/env bash
# requires: claude
# Harness adapter: Claude Code CLI.  STATUS: verified 2026-07-21 against claude 2.1.216 —
# `-p/--print`, `--add-dir`, `--dangerously-skip-permissions` and `--model` all confirmed against
# the live `--help`, and a full case ran end-to-end.
#
# Not on PATH by default here; make it available first, e.g.
#   nix shell github:sadjow/claude-code-nix --command ./sweep-3way.sh claude
# (Running inside the nix shell keeps the existence check below meaningful.)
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
