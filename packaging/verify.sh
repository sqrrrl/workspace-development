#!/usr/bin/env bash
# Verify built skills are self-contained: every internal doc reference resolves to a real file.
# The skill uses shorthand paths relative to references/ (no `references/` prefix, no `.md`),
# e.g. `auth/model`, `rest/scaling`, `addons/hosts/gmail`. A ref is any backtick token whose
# first path segment is a known top-level doc area. Directory mentions (trailing `/`) and globs
# (`*`) are skipped — they name a folder, not a file.
#
#   ./verify.sh            # verify everything under skills/
# Exit non-zero if any skill has a dangling internal reference.
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DIST="$(cd "$HERE/.." && pwd)/skills"
[ -d "$DIST" ] || { echo "no skills/ — run ./build.sh --all first" >&2; exit 2; }

AREAS='auth|rest|apps-script|addons|mechanisms'
total_miss=0
for pkg in "$DIST"/*/; do
  [ -d "$pkg" ] || continue
  [ -d "$pkg/references" ] || continue
  miss=0
  while read -r ref; do
    [ -n "$ref" ] || continue
    case "$ref" in */) continue ;; esac        # directory mention, not a file
    [ -f "$pkg/references/$ref.md" ] || { echo "  DANGLING in $(basename "$pkg"): $ref"; miss=$((miss+1)); }
  done < <(grep -rhoE "\`($AREAS)/[a-z0-9/-]+\`" "$pkg/SKILL.md" "$pkg/references" 2>/dev/null \
             | tr -d '`' | grep -v '\*' | sort -u)
  if [ "$miss" -eq 0 ]; then
    n=$(grep -rhoE "\`($AREAS)/[a-z0-9/-]+\`" "$pkg/SKILL.md" "$pkg/references" 2>/dev/null | tr -d '`' | grep -vE '/$|\*' | sort -u | wc -l | tr -d ' ')
    printf '%-24s OK (%s internal refs, %s docs)\n' "$(basename "$pkg")" "$n" "$(find "$pkg" -name '*.md' | wc -l | tr -d ' ')"
  fi
  total_miss=$((total_miss+miss))
done
echo
if [ "$total_miss" -gt 0 ]; then echo "FAIL: $total_miss dangling reference(s)"; exit 1; fi
echo "OK: every skill's internal references resolve"
