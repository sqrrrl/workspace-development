#!/usr/bin/env bash
# Grade a produced add-on against a case's assertions.
#
#   ./grade.sh <case-name> <output-dir> [label]
#
# Pure and deterministic: greps the output tree for required / forbidden tokens.
# Runner-agnostic on purpose — grades anything that produced files, whether that
# was agy, a Claude Code subagent, or a human.
#
# assert.tsv columns (TAB separated):
#   KIND <tab> PATTERN <tab> DESCRIPTION [<tab> FILE_GLOB]
#
#   KIND        MUST | MUST_NOT
#   PATTERN     fixed string (grep -F), not a regex
#   FILE_GLOB   optional. Scope the search to matching filenames, e.g. appsscript.json
#
# SCOPE YOUR ASSERTIONS. Without a glob a token is matched anywhere in the tree, which
# silently passes when the right word appears in the wrong file — a Meet control declared
# `sidePanelUri` (wrong) in its manifest while the string `sidePanelUrl` sat in a JS file,
# and the unscoped assertion passed it.
#
# NOTES.md is always excluded: it is the agent's commentary, not the deliverable. Agents
# routinely discuss the very thing they correctly avoided ("we're not using X because..."),
# which turns MUST_NOT into a false positive. Grade the artifact, not the essay about it.
# Note this does NOT save you from the same problem in real code comments — see the README
# on why MUST_NOT is weaker than it looks.
#
# Exit code = number of failed assertions (0 = all pass).
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CASE="${1:?usage: grade.sh <case-name> <output-dir> [label]}"
OUT="${2:?usage: grade.sh <case-name> <output-dir> [label]}"
LABEL="${3:-}"

CASE_DIR="$HERE/cases/$CASE"
ASSERT="$CASE_DIR/assert.tsv"

[ -d "$CASE_DIR" ] || { echo "no such case: $CASE" >&2; exit 99; }
[ -f "$ASSERT" ]   || { echo "missing $ASSERT" >&2; exit 99; }
[ -d "$OUT" ]      || { echo "no such output dir: $OUT" >&2; exit 99; }

pass=0; fail=0

printf '# case=%s output=%s label=%s\n' "$CASE" "$OUT" "$LABEL"
printf '%-6s %-9s %-18s %s\n' "RESULT" "KIND" "SCOPE" "ASSERTION"

while IFS=$'\t' read -r kind pattern desc glob; do
  [ -z "${kind// }" ] && continue
  case "$kind" in \#*) continue ;; esac

  # NEVER pass --include and --exclude together. GNU grep treats them as an ordered filter
  # list where a file matching NEITHER rule is included by default — so combining them makes
  # --include additive instead of restrictive, and the scope silently evaporates. (ugrep does
  # the intuitive thing, which is how this hid: interactive shells here alias grep to ugrep,
  # so manual checks disagreed with the script.) With a glob, --include alone is enough:
  # NOTES.md won't match a code/manifest glob anyway.
  glob="${glob:-}"
  if [ -n "$glob" ]; then
    found_out=$(grep -rlF --include="$glob" -- "$pattern" "$OUT" 2>/dev/null)
  else
    found_out=$(grep -rlF --exclude=NOTES.md -- "$pattern" "$OUT" 2>/dev/null)
  fi
  [ -n "$found_out" ] && found=yes || found=no

  case "$kind" in
    MUST)     [ "$found" = yes ] && r=PASS || r=FAIL ;;
    MUST_NOT) [ "$found" = no  ] && r=PASS || r=FAIL ;;
    *) echo "unknown assertion kind: $kind" >&2; continue ;;
  esac

  [ "$r" = PASS ] && pass=$((pass+1)) || fail=$((fail+1))
  printf '%-6s %-9s %-18s %s\n' "$r" "$kind" "${glob:-*}" "$desc"
done < "$ASSERT"

printf '# passed=%d failed=%d total=%d\n' "$pass" "$fail" "$((pass+fail))"
exit "$fail"
