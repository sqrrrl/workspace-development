#!/usr/bin/env bash
# requires: agy
# Harness adapter: antigravity (agy).  STATUS: verified — this is the reference adapter.
#
# Contract (set by run.sh): EVAL_PROMPT EVAL_OUTDIR EVAL_WORKDIR EVAL_ALLOW_DIRS EVAL_MODEL
# EVAL_TIMEOUT. Invoke the CLI headless; write output to EVAL_OUTDIR; exit nonzero on failure.
set -uo pipefail
command -v agy >/dev/null || { echo "agy not on PATH" >&2; exit 97; }

args=(--print "$EVAL_PROMPT" --dangerously-skip-permissions)
[ -n "${EVAL_MODEL:-}" ] && args+=(--model "$EVAL_MODEL")
# Grant read access to each skill dir (skill mode; may be several for a composition case) and
# always to the output dir. In control mode EVAL_ALLOW_DIRS is empty — nothing beyond workdir.
while IFS= read -r d; do [ -n "$d" ] && args+=(--add-dir "$d"); done <<< "${EVAL_ALLOW_DIRS:-}"
args+=(--add-dir "$EVAL_OUTDIR")

cd "$EVAL_WORKDIR"
# stdin MUST be /dev/null: `agy --print` reads stdin to EOF even with the prompt passed as an
# argument, so an inherited open stdin (e.g. a socket in a background job) blocks it forever —
# it produces zero output and hits the timeout. Redirecting to /dev/null gives an immediate EOF.
exec timeout "${EVAL_TIMEOUT:-900}" agy "${args[@]}" </dev/null
