#!/usr/bin/env bash
# 3-way sweep (control / mono skill / split skills) across every harness that can actually run.
#
#   ./sweep-3way.sh                 # all AVAILABLE harnesses (missing ones are skipped, not failed)
#   ./sweep-3way.sh claude agy      # only these, still existence-checked first
#
# Why the existence check: without it, a missing CLI makes the adapter exit 97, the agent writes
# nothing, and the grader reports 0/N — a number that looks like a quality collapse but is really
# "the tool wasn't installed". run.sh now refuses to grade in that case (exit 97/98); this script
# additionally skips such harnesses up front and says so.
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

MONO="google-workspace-development"
SPLIT="google-workspace-auth google-workspace-apps-script google-workspace-apis google-workspace-add-ons google-workspace-publishing"
CASES="${EVAL_CASES:-gmail-triage rest-auth-backup editor-selection drive-archive studio-create-task calendar-conferencing as-sheets-batch addon-drive-scope}"

# --- resolve harnesses, checking existence ---
want=("$@")
if [ "${#want[@]}" -eq 0 ]; then mapfile -t want < <("$HERE/harnesses/available.sh"); fi
run_h=(); skip_h=()
for h in "${want[@]}"; do
  [ -f "$HERE/harnesses/$h.sh" ] || { skip_h+=("$h (no adapter)"); continue; }
  cli="$(sed -n 's/^# requires:[[:space:]]*//p' "$HERE/harnesses/$h.sh" | head -1)"; [ -n "$cli" ] || cli="$h"
  if command -v "$cli" >/dev/null 2>&1; then run_h+=("$h"); else skip_h+=("$h (needs \`$cli\`)"); fi
done
echo "harnesses to run : ${run_h[*]:-(none)}"
[ "${#skip_h[@]}" -gt 0 ] && echo "harnesses skipped: ${skip_h[*]}"
[ "${#run_h[@]}" -eq 0 ] && { echo "nothing runnable — install a CLI or pass an available harness" >&2; exit 97; }

facts(){ grep -oE '# passed=[0-9]+ failed=[0-9]+ total=[0-9]+' | tail -1 | sed -E 's/# passed=([0-9]+) failed=[0-9]+ total=([0-9]+)/\1\/\2/'; }
one(){ # harness mode skills -> "p/t" or an explicit marker
  local out rc
  out=$(EVAL_SKILLS="$3" "$HERE/run.sh" "$CASE" "$2" "$1" 2>&1); rc=$?
  case $rc in 97) echo "SKIP(no-cli)";; 98) echo "ERR(no-output)";; *) echo "$out" | facts;; esac
}

printf '%-22s %-8s %-8s %-8s %-8s\n' case harness control mono split
for h in "${run_h[@]}"; do
  for CASE in $CASES; do
    printf '%-22s %-8s %-8s %-8s %-8s\n' "$CASE" "$h" \
      "$(one "$h" control "")" "$(one "$h" skill "$MONO")" "$(one "$h" skill "$SPLIT")"
  done
done
