#!/usr/bin/env bash
# Check that every internal doc reference in a skill resolves to a real file.
# The skill cross-references docs by shorthand paths relative to references/ (no `references/`
# prefix, no `.md`), e.g. `auth/model`, `rest/scaling`, `addons/hosts/gmail`. A reference is a
# backtick token whose first path segment is a known top-level doc area. Directory mentions
# (trailing `/`) and globs (`*`) are skipped — they name a folder, not a file.
#
#   tools/check-refs.sh            # check every skill under skills/
# Exit non-zero if any skill has a dangling internal reference.
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SKILLS="$(cd "$HERE/.." && pwd)/skills"
[ -d "$SKILLS" ] || { echo "no skills/ dir" >&2; exit 2; }

AREAS='auth|rest|apps-script|addons|mechanisms'
total_miss=0
for pkg in "$SKILLS"/*/; do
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
    printf '%-30s OK (%s internal refs, %s docs)\n' "$(basename "$pkg")" "$n" "$(find "$pkg" -name '*.md' | wc -l | tr -d ' ')"
  fi
  total_miss=$((total_miss+miss))
done
echo
if [ "$total_miss" -gt 0 ]; then echo "FAIL: $total_miss dangling reference(s)"; exit 1; fi
echo "OK: every skill's internal references resolve"
