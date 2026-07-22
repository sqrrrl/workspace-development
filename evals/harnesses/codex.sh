#!/usr/bin/env bash
# requires: codex
# Harness adapter: OpenAI Codex CLI.  STATUS: UNVERIFIED — `codex` was not installed when this
# was written. Confirm against `codex --help` before trusting a run.
#
# Contract: EVAL_PROMPT EVAL_OUTDIR EVAL_WORKDIR EVAL_ALLOW_DIRS EVAL_MODEL EVAL_TIMEOUT.
set -uo pipefail
command -v codex >/dev/null || { echo "codex not on PATH" >&2; exit 97; }

# `codex exec "<prompt>"` runs non-interactively. Codex sandboxes to the working directory by
# default, so cd'ing into the output dir both scopes writes and — for a control run — keeps
# the repo (and thus the skill) out of reach. Skill mode needs the skill readable: the
# cleanest portable way is to make the model read EVAL_ALLOW_DIR, which the prompt already
# names by absolute path, so we widen the sandbox to include it.
args=(exec)
[ -n "${EVAL_MODEL:-}" ] && args+=(--model "$EVAL_MODEL")
# --full-auto / --dangerously-bypass-approvals-and-sandbox equivalents vary by version; the
# skip-permissions posture is required for an unattended run. Verify the current flag name.
args+=(--dangerously-bypass-approvals-and-sandbox)
# codex --cd takes a single dir. For a single skill this scopes the read root; for a
# COMPOSITION case (several skill dirs) this only grants the first — codex's multi-root story
# needs confirming when the CLI is available. UNVERIFIED adapter; single-skill only for now.
first_dir="$(printf '%s\n' "${EVAL_ALLOW_DIRS:-}" | grep -m1 . || true)"
[ -n "$first_dir" ] && args+=(--cd "$first_dir")
args+=("$EVAL_PROMPT")

cd "$EVAL_WORKDIR"
exec timeout "${EVAL_TIMEOUT:-900}" codex "${args[@]}"
