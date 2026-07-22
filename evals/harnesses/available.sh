#!/usr/bin/env bash
# Which harness adapters can actually run here?
#
#   ./available.sh          # print the names of harnesses whose CLI is installed
#   ./available.sh --all    # print every adapter with its status (available / MISSING)
#
# Each adapter names the CLI it needs via a `# requires: <cmd>` line (falling back to the
# adapter's own basename). Use this before a multi-harness sweep so a missing CLI is reported
# as "not run" instead of silently scoring 0/N.
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ALL=0
[ "${1:-}" = "--all" ] && ALL=1

for a in "$HERE"/*.sh; do
  base="$(basename "$a" .sh)"
  case "$base" in available) continue ;; esac
  # the CLI an adapter needs: declared, else same as the adapter name
  cli="$(sed -n 's/^# requires:[[:space:]]*//p' "$a" | head -1)"
  [ -n "$cli" ] || cli="$base"
  if command -v "$cli" >/dev/null 2>&1; then
    [ "$ALL" -eq 1 ] && printf '%-10s available (%s)\n' "$base" "$(command -v "$cli")" || echo "$base"
  else
    [ "$ALL" -eq 1 ] && printf '%-10s MISSING   (needs `%s` on PATH)\n' "$base" "$cli"
  fi
done
