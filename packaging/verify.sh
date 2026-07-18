#!/usr/bin/env bash
# Verify built packages are self-contained: every references/… path mentioned in a package's
# markdown must resolve to a real file inside that same package. Catches rewrite bugs and
# authoring refs that point at a file that moved or never existed.
#
#   ./verify.sh            # verify everything under skills/
# Exit non-zero if any package has a dangling internal path.
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DIST="$(cd "$HERE/.." && pwd)/skills"
[ -d "$DIST" ] || { echo "no skills/ — run ./build.sh --all first" >&2; exit 2; }

total_miss=0
for pkg in "$DIST"/*/; do
  [ -d "$pkg" ] || continue
  miss=0
  while read -r p; do
    [ -n "$p" ] || continue
    [ -f "$pkg$p" ] || { echo "  MISSING in $(basename "$pkg"): $p"; miss=$((miss+1)); }
  done < <(grep -rhoE 'references/[a-z0-9/-]+\.md' "$pkg" 2>/dev/null | sort -u)
  if [ "$miss" -eq 0 ]; then
    printf '%-26s OK (%s paths, %s files)\n' "$(basename "$pkg")" \
      "$(grep -rhoE 'references/[a-z0-9/-]+\.md' "$pkg" | sort -u | wc -l | tr -d ' ')" \
      "$(find "$pkg" -name '*.md' | wc -l | tr -d ' ')"
  fi
  total_miss=$((total_miss+miss))
done
echo
if [ "$total_miss" -gt 0 ]; then echo "FAIL: $total_miss dangling internal path(s)"; exit 1; fi
echo "OK: every package is self-contained"
