#!/usr/bin/env bash
# Promote a fresh run to be the baseline artifact for a case, then re-checkpoint.
#
#   ./promote.sh <case> <skill|control> <source-dir>
#
# Use when a run supersedes the stored baseline — e.g. the skill gained guidance and you
# re-ran the case, so the old artifact no longer reflects the skill under test.
#
# The old artifact is REPLACED. That's the point: a baseline that predates current guidance
# reports a phantom improvement the next time anyone runs it. (Both of ours did, once.)
# Git keeps the old one, so nothing is actually lost.
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CASE="${1:?usage: promote.sh <case> <skill|control> <source-dir>}"
MODE="${2:?usage: promote.sh <case> <skill|control> <source-dir>}"
SRC="${3:?usage: promote.sh <case> <skill|control> <source-dir>}"

[ -d "$HERE/cases/$CASE" ] || { echo "no such case: $CASE" >&2; exit 99; }
[ -d "$SRC" ]              || { echo "no such source dir: $SRC" >&2; exit 99; }
case "$MODE" in skill|control) ;; *) echo "mode must be skill|control" >&2; exit 99 ;; esac

BASE="$(ls -d "$HERE"/runs/baseline-* 2>/dev/null | sort | tail -1)"
[ -n "$BASE" ] || { echo "no runs/baseline-* directory found" >&2; exit 99; }

DEST="$BASE/$CASE-$MODE"
rm -rf "$DEST"; mkdir -p "$DEST"
cp -r "$SRC"/. "$DEST"/
echo "promoted $SRC → $DEST"

"$HERE/grade.sh" "$CASE" "$DEST" "promoted" | tail -1
echo
echo "Now re-checkpoint:  ./snapshot.sh --commit"
