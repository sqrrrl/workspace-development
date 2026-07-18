#!/usr/bin/env bash
# Flatten a skill and its dependency closure into a self-contained, installable package.
#
#   ./build.sh <primary-skill>       # build one package → skills/<primary>/
#   ./build.sh --all                 # build a focused package for every skill
#   ./build.sh --list                # show each skill's closure, build nothing
#
# A package is a single directory a copy-one-directory installer can take whole: the primary
# skill's SKILL.md at the root, its dependency closure vendored under references/, and pointers
# rewritten to local paths (see rewrite.pl). Nothing points outside the directory.
#
# Source stays DRY — every skill authored once under src/. Duplication exists only in the
# generated packages under skills/ (the committed distributable), so it can't drift: regenerate.
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$HERE/lib.sh"
DIST="$REPO/skills"          # built, self-contained packages = the distributable
REWRITE="perl $HERE/rewrite.pl"

# Rewrite every .md under a directory in place, attributing ownership to skill $2.
rewrite_tree() { # <dir> <owner> <primary> <closure_csv>
  local dir="$1" owner="$2" primary="$3" csv="$4" f
  find "$dir" -name '*.md' -type f | while read -r f; do
    $REWRITE "$owner" "$primary" "$csv" < "$f" > "$f.tmp" && mv "$f.tmp" "$f"
  done
}

build_package() {
  local primary="$1"
  [ -d "$SKILLS_DIR/$primary" ] || { echo "no such skill: $primary" >&2; return 1; }
  local closure csv dest
  closure="$(closure_of "$primary")"
  csv="$(printf '%s\n' $closure | paste -sd, -)"
  dest="$DIST/$primary"
  rm -rf "$dest"; mkdir -p "$dest/references"

  # Primary SKILL.md: drop the now-meaningless `requires:` line, then rewrite.
  sed '/^requires:[[:space:]]*\[/d' "$SKILLS_DIR/$primary/SKILL.md" \
    | $REWRITE "$primary" "$primary" "$csv" > "$dest/SKILL.md"
  # Primary's own references (whole tree, incl. any subdirs).
  if [ -d "$SKILLS_DIR/$primary/references" ]; then
    cp -r "$SKILLS_DIR/$primary/references/." "$dest/references/"
    rewrite_tree "$dest/references" "$primary" "$primary" "$csv"
  fi

  # Each vendored dependency: SKILL.md → references/D.md (frontmatter stripped), refs → references/D/.
  local d
  for d in $closure; do
    [ "$d" = "$primary" ] && continue
    awk 'NR==1&&/^---[[:space:]]*$/{fm=1;next} fm&&/^---[[:space:]]*$/{fm=0;next} !fm{print}' \
      "$SKILLS_DIR/$d/SKILL.md" | $REWRITE "$d" "$primary" "$csv" > "$dest/references/$d.md"
    if [ -d "$SKILLS_DIR/$d/references" ]; then
      mkdir -p "$dest/references/$d"
      cp -r "$SKILLS_DIR/$d/references/." "$dest/references/$d/"
      rewrite_tree "$dest/references/$d" "$d" "$primary" "$csv"
    fi
  done

  append_index "$dest/SKILL.md" "$primary" "$closure"
  local n; n="$(find "$dest" -name '*.md' | wc -l | tr -d ' ')"
  printf 'built %-24s closure: %-40s (%s files)\n' "$primary" "$(printf '%s ' $closure)" "$n"
}

# Append a machine-followable index of bundled dependencies to the package SKILL.md, so a
# freeform prose mention of a bundled skill name still resolves to a path.
append_index() { # <skillmd> <primary> <closure>
  local md="$1" primary="$2"; shift 2; local closure="$*" d
  local deps=""; for d in $closure; do [ "$d" != "$primary" ] && deps="$deps $d"; done
  [ -n "${deps// }" ] || return 0
  {
    printf '\n---\n\n## Bundled skills (this package is self-contained)\n\n'
    printf 'This package vendors the skills it builds on, so it installs standalone. When the\n'
    printf 'text above refers to one of these skills by name, its content is bundled here:\n\n'
    for d in $deps; do
      if [ -d "$SKILLS_DIR/$d/references" ]; then
        printf -- '- **`%s`** → `references/%s.md` (details under `references/%s/`)\n' "$d" "$d" "$d"
      else
        printf -- '- **`%s`** → `references/%s.md`\n' "$d" "$d"
      fi
    done
  } >> "$md"
}

case "${1:-}" in
  --list)
    for s in $(all_skills); do printf '%-24s : %s\n' "$s" "$(closure_of "$s" | tr '\n' ' ')"; done ;;
  --all)
    mkdir -p "$DIST"
    for s in $(all_skills); do build_package "$s"; done ;;
  "" ) echo "usage: build.sh <primary-skill> | --all | --list" >&2; exit 2 ;;
  * )  mkdir -p "$DIST"; build_package "$1" ;;
esac
