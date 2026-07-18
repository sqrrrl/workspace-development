#!/usr/bin/env bash
# Shared helpers for the packaging build. Sourced by build.sh.
#
# Vocabulary:
#   skill      a source directory under skills/ (SKILL.md [+ references/*.md]).
#   edge       a cross-skill pointer written in prose as  → `other-skill`  (optionally
#              followed by (`file.md`) naming a specific reference file).
#   closure    a skill plus every skill reachable from it through edges (transitive).
#   package    a self-contained, installable directory: one primary skill's SKILL.md at the
#              root, with its whole closure vendored under references/ and pointers rewritten
#              to local paths. Copy-one-directory installers get everything the skill needs.
set -uo pipefail

PKG_HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$PKG_HERE/.." && pwd)"
SKILLS_DIR="$REPO/src"      # DRY source skills

# All source skill names (directory names under skills/).
all_skills() { ls -1 "$SKILLS_DIR" | while read -r d; do [ -f "$SKILLS_DIR/$d/SKILL.md" ] && echo "$d"; done; }

# Files belonging to one skill (SKILL.md + any references/*.md), newline-separated, repo-relative.
skill_files() {
  local s="$1"
  echo "$s/SKILL.md"
  [ -d "$SKILLS_DIR/$s/references" ] && ls -1 "$SKILLS_DIR/$s/references" | while read -r f; do echo "$s/references/$f"; done
}

# Direct HARD dependencies of one skill, one per line. Read from the `requires:` key in the
# SKILL.md YAML frontmatter — an inline list, e.g.  requires: [auth, rest-apis]. Prose  → `name`
# arrows are editorial "see also" pointers and are deliberately NOT treated as dependencies;
# only `requires` controls what a package bundles. Unknown / self names are filtered out.
edges_of() {
  local s="$1" all; all="$(all_skills)"
  sed -n '/^---[[:space:]]*$/,/^---[[:space:]]*$/p' "$SKILLS_DIR/$s/SKILL.md" \
    | grep -E '^requires:' | head -1 \
    | sed -E 's/^requires:[[:space:]]*\[?//; s/\]?[[:space:]]*$//' \
    | tr ',' '\n' | tr -d '[:blank:]' \
    | while read -r tok; do
        [ -n "$tok" ] && [ "$tok" != "$s" ] && printf '%s\n' "$all" | grep -qx "$tok" && echo "$tok"
      done
}

# Transitive closure of a skill (includes the skill itself), one per line, stable order:
# the primary first, then dependencies in discovery order.
closure_of() {
  local root="$1"
  local -a queue=("$root") seen=()
  local cur dep
  _seen() { local x="$1" y; for y in "${seen[@]:-}"; do [ "$y" = "$x" ] && return 0; done; return 1; }
  while [ "${#queue[@]}" -gt 0 ]; do
    cur="${queue[0]}"; queue=("${queue[@]:1}")
    _seen "$cur" && continue
    seen+=("$cur")
    while read -r dep; do
      [ -n "$dep" ] || continue
      _seen "$dep" || queue+=("$dep")
    done < <(edges_of "$cur")
  done
  printf '%s\n' "${seen[@]}"
}
