#!/usr/bin/env bash
# Run both grading layers over one output dir and report them SEPARATELY.
#
#   ./score.sh <case-name> <output-dir> [label] [judge-model]
#
# Two layers, two different questions. Do not average them — the split IS the information:
#
#   grade.sh   FACTS.     Did it use the real API names? Deterministic grep over tokens we
#                         chose to care about. Cheap, stable, no drift.
#   judge.sh   BEHAVIOUR. Did it do the right thing? Placement, pairing, ordering —
#                         mechanism-agnostic, so the judge needs no platform knowledge.
#
# A run can score well on one and badly on the other, and that is a real, useful result:
# an unaided model typically writes behaviourally sensible code against invented APIs.
#
# We do not try to catch every possible invention. There are boundless wrong answers; we
# enumerate the ones we care about and accept the rest.
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CASE="${1:?usage: score.sh <case-name> <output-dir> [label] [judge-model]}"
OUT="${2:?usage: score.sh <case-name> <output-dir> [label] [judge-model]}"
LABEL="${3:-}"
JUDGE_MODEL="${4:-Gemini 3.1 Pro (High)}"

echo "===================== FACTS (grade.sh) ======================="
"$HERE/grade.sh" "$CASE" "$OUT" "$LABEL"; lex=$?

echo
echo "===================== BEHAVIOUR (judge.sh) ==================="
if [ -f "$HERE/cases/$CASE/rubric.md" ]; then
  "$HERE/judge.sh" "$CASE" "$OUT" "$LABEL" "$JUDGE_MODEL"; sem=$?
else
  echo "# no rubric.md for $CASE — skipping"; sem=0
fi

echo
echo "===================== SUMMARY ================================"
printf 'case=%s label=%s\n' "$CASE" "$LABEL"
printf 'fact failures    : %s\n' "$lex"
printf 'behaviour failures: %s%s\n' "$sem" "$([ "$sem" -ge 98 ] && echo '  (judge error, not a code failure)')"
echo 'Read them separately. Do not average.'
