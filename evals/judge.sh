#!/usr/bin/env bash
# Qualitative grading pass. Complements grade.sh — it does NOT replace it.
#
#   ./judge.sh <case-name> <output-dir> [label] [model]
#
# grade.sh proves a token is present. This proves it's load-bearing: right value on the
# right path, behaviour rather than a comment claiming the behaviour.
#
# Design notes:
#   * The judge GETS the reference material (the skill) as an answer key. Graders are
#     normally knowledgeable; an ignorant judge cannot tell a real API from a plausible
#     invention, because it is the same kind of model that invents them. It is told to grade
#     correctness, not conformance, so a control using a different style still passes.
#   * Pin the model when tracking over time. Judges drift; grep doesn't. Never average the
#     scores into one number.
#   * Evidence is mandatory. A verdict without a quote is treated as UNCLEAR.
#
# Exit code = number of FAIL verdicts (UNCLEAR does not fail the run, but is reported).
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CASE="${1:?usage: judge.sh <case-name> <output-dir> [label] [model]}"
OUT="${2:?usage: judge.sh <case-name> <output-dir> [label] [model]}"
LABEL="${3:-}"
MODEL="${4:-Gemini 3.1 Pro (High)}"
SKILL_NAME="google-workspace-development"
[ -f "$HERE/cases/$CASE/skill.txt" ] && SKILL_NAME="$(tr -d '[:space:]' < "$HERE/cases/$CASE/skill.txt")"
REFERENCE="${REFERENCE:-$HERE/../skills/$SKILL_NAME}"

RUBRIC="$HERE/cases/$CASE/rubric.md"
[ -f "$RUBRIC" ] || { echo "no rubric for case: $CASE" >&2; exit 99; }
[ -d "$OUT" ]    || { echo "no such output dir: $OUT" >&2; exit 99; }

read -r -d '' PROMPT <<EOF
You are grading generated code against a rubric. Be a harsh, literal reviewer.

REFERENCE MATERIAL (the answer key — authoritative on what the real APIs are):
  $REFERENCE
Consult it as needed. The code under review may invent plausible-looking APIs and use them
consistently; internal consistency is NOT evidence of correctness. Check API names, event
paths and response shapes against the reference.

Read EVERY file under: $OUT

Then evaluate each criterion in this rubric:

--- RUBRIC ---
$(cat "$RUBRIC")
--- END RUBRIC ---

Rules:
1. Grade what the code DOES, not what it says. A comment stating the correct rule is NOT
   evidence that the code follows it. A correct-looking constant on an unused path is not
   evidence either.
2. Cite evidence for every verdict: a short quote or file:line. No evidence => UNCLEAR.
3. Do not give credit for intent, TODOs, or "would be added in production".
4. Do not be charitable. If a criterion is not clearly satisfied, it is FAIL.
5. Judge only the criteria given. Do not invent extra criteria.
6. Grade CORRECTNESS, not conformance or style. The reference expresses preferences (code
   layout, raw JSON vs builder APIs, naming). Ignore those entirely — a different style that
   uses the real APIs correctly PASSES. Only factual API errors and rubric criteria count.

Output ONLY tab-separated lines, one per criterion, no preamble, no markdown:

<VERDICT>\t<CRITERION_ID>\t<EVIDENCE>

VERDICT is exactly PASS, FAIL, or UNCLEAR. Keep EVIDENCE under 160 characters and on one line.
EOF

printf '# case=%s output=%s label=%s judge=%s\n' "$CASE" "$OUT" "$LABEL" "$MODEL"

# stdin from /dev/null: `agy --print` reads stdin to EOF even with the prompt as an argument,
# so an inherited open stdin (background job / socket) blocks it forever and RAW comes back
# empty. Immediate EOF lets it run. (Same fix as harnesses/agy.sh.)
RAW="$(cd "$OUT" && timeout 600 agy --print "$PROMPT" --model "$MODEL" \
        --add-dir "$REFERENCE" --dangerously-skip-permissions </dev/null 2>/dev/null)"

# Keep only well-formed verdict lines.
VERDICTS="$(printf '%s\n' "$RAW" | grep -E '^(PASS|FAIL|UNCLEAR)'$'\t' || true)"

if [ -z "$VERDICTS" ]; then
  echo "judge produced no parseable verdicts — raw output follows" >&2
  printf '%s\n' "$RAW" >&2
  exit 98
fi

printf '%s\n' "$VERDICTS"

p=$(printf '%s\n' "$VERDICTS" | grep -c '^PASS' || true)
f=$(printf '%s\n' "$VERDICTS" | grep -c '^FAIL' || true)
u=$(printf '%s\n' "$VERDICTS" | grep -c '^UNCLEAR' || true)
printf '# passed=%d failed=%d unclear=%d total=%d\n' "$p" "$f" "$u" "$((p+f+u))"
exit "$f"
