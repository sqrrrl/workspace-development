#!/usr/bin/env bash
# Lint the skills for packaging soundness. The core invariant:
#
#   Every explicit arrow pointer  → `other-skill`  must target a DECLARED dependency
#   (in the owner's `requires:`), so that after flattening it resolves inside the package.
#   An arrow to a skill that isn't in `requires` becomes a dangling pointer once installed.
#
# Freeform prose that merely names a skill (no arrow) is fine — it isn't a directive to follow.
# Exit non-zero if any violation is found, so this can gate a build.
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$HERE/lib.sh"

violations=0
for s in $(all_skills); do
  reqs="$(edges_of "$s" | tr '\n' ' ')"
  # arrow targets in this skill's files that are skill names
  while read -r f; do
    [ -n "$f" ] || continue
    grep -oE '→ *`[a-z][a-z-]+`' "$SKILLS_DIR/$f" 2>/dev/null \
      | grep -oE '`[a-z][a-z-]+`' | tr -d '`' | sort -u \
      | while read -r tgt; do
          all_skills | grep -qx "$tgt" || continue      # only skill-name targets
          [ "$tgt" = "$s" ] && continue
          case " $reqs " in *" $tgt "*) : ;; *)
            echo "DANGLING  $s  → \`$tgt\`  (not in requires: [$reqs])  in $f"
          ;; esac
        done
  done < <(skill_files "$s")
done | sort -u > "$HERE/.check.out"
cat "$HERE/.check.out"
violations=$(grep -c . "$HERE/.check.out"); violations=${violations:-0}
rm -f "$HERE/.check.out"
echo
if [ "$violations" -gt 0 ]; then echo "FAIL: $violations dangling arrow pointer(s)"; exit 1; fi
echo "OK: every arrow pointer targets a declared dependency"
