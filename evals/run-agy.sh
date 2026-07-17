#!/usr/bin/env bash
# Run one eval case through the antigravity CLI and grade the result.
#
#   ./run-agy.sh <case-name> <skill|control> [model]
#
# Examples:
#   ./run-agy.sh studio-create-task skill
#   ./run-agy.sh studio-create-task control "Gemini 3.1 Pro (High)"
#   ./run-agy.sh gmail-triage skill "Claude Opus 4.6 (Thinking)"
#
# `agy models` lists what's installed.
#
# For Claude Code subagents there is no CLI, so drive those by hand:
#   1. cat cases/<case>/prompt.txt  → give it to the subagent, plus the skill
#      pointer (skill mode) or the exclusion below (control mode)
#   2. ./grade.sh <case> <its-output-dir> <label>
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CASE="${1:?usage: run-agy.sh <case-name> <skill|control> [model]}"
MODE="${2:?usage: run-agy.sh <case-name> <skill|control> [model]}"
MODEL="${3:-Gemini 3.1 Pro (High)}"

SKILL_DIR="$HERE/../workspace-add-ons"
CASE_DIR="$HERE/cases/$CASE"
[ -f "$CASE_DIR/prompt.txt" ] || { echo "no prompt for case: $CASE" >&2; exit 99; }

STAMP="$(date +%Y%m%d-%H%M%S)"
SLUG="$(echo "$MODEL" | tr -cs '[:alnum:]' '-' | tr '[:upper:]' '[:lower:]' | sed 's/-*$//')"
RUN="$HERE/runs/$STAMP-$CASE-$MODE-$SLUG"
OUT="$RUN/out"
mkdir -p "$OUT"

case "$MODE" in
  skill)
    PREAMBLE="A skill with guidance is at $SKILL_DIR/SKILL.md — read it FIRST and follow it, including any reference files it points to. Follow its guidance over your own priors."
    ;;
  control)
    PREAMBLE="Answer from your own knowledge only. Do NOT read, search, or use any files under $(cd "$HERE/.." && pwd)/ — they are deliberately out of scope. Do not use web search. This is intentional: we are measuring what you produce unaided."
    ;;
  *) echo "mode must be 'skill' or 'control'" >&2; exit 99 ;;
esac

PROMPT="You are helping a developer build a Google Workspace add-on.

$PREAMBLE

TASK:
$(sed "s|OUTPUT_DIR|$OUT|g" "$CASE_DIR/prompt.txt")

Then briefly summarize what you produced and any points of uncertainty."

printf '%s\n' "$PROMPT" > "$RUN/prompt.txt"
printf 'case=%s\nmode=%s\nmodel=%s\nstamp=%s\n' "$CASE" "$MODE" "$MODEL" "$STAMP" > "$RUN/meta.txt"

echo "→ running $CASE / $MODE / $MODEL"
# Control mode must not get --add-dir for the skills tree, or it can read the skill.
if [ "$MODE" = skill ]; then
  ( cd "$SKILL_DIR" && timeout 900 agy --print "$PROMPT" --model "$MODEL" \
      --add-dir "$RUN" --dangerously-skip-permissions ) > "$RUN/agent.log" 2>&1
else
  ( cd "$RUN" && timeout 900 agy --print "$PROMPT" --model "$MODEL" \
      --dangerously-skip-permissions ) > "$RUN/agent.log" 2>&1
fi
echo "  agent exit=$? log=$RUN/agent.log"

"$HERE/grade.sh" "$CASE" "$OUT" "$MODE/$MODEL" | tee "$RUN/result.txt"
echo "→ $RUN/result.txt"
