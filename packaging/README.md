# Packaging: self-contained skills from a DRY source

Skill installers (Vercel's skill tool and similar) copy **one skill directory** — not its
siblings. So a skill that points at another with `→ `auth`` would install with a **dangling
pointer**. This directory solves that without duplicating anything in source.

## The idea

- **Author once.** Every skill lives once under `src/<name>/`, with cross-references to the
  foundations it builds on (`auth`, `rest-apis`, `workspace-add-ons`, `apps-script`).
- **Declare hard dependencies** in each skill's frontmatter: `requires: [auth, rest-apis]`.
  Prose `→ `skill`` arrows are editorial "see also"; only `requires` decides what gets bundled.
- **Build self-contained packages.** For each skill, `build.sh` computes its dependency
  *closure* and flattens it into one directory: the primary skill's `SKILL.md` at the root, and
  every dependency vendored under `references/<dep>.md` (+ `references/<dep>/…`). Pointers are
  rewritten to those local paths. The result installs standalone — nothing points outside it.

Duplication exists **only in the generated `skills/`**, never in source, so it can't drift: the
copies are regenerated, never hand-edited. Change a foundation once in `src/`; rebuild; every
package that bundles it updates.

## Commands

```
./build.sh --list        # show each skill's dependency closure
./build.sh <skill>       # build one package → skills/<skill>/
./build.sh --all         # build a focused package for every skill
./check.sh               # lint: every → `skill` arrow targets a declared dependency
./verify.sh              # verify built packages: every references/… path resolves in-package
```

Recommended flow: `./check.sh && ./build.sh --all && ./verify.sh`.

## Authoring rules the tooling depends on

- **Declare `requires:`** for every skill an arrow points at. `check.sh` fails the build if an
  arrow targets a skill that isn't in `requires` (that arrow would dangle once installed).
- **Cross-skill pointers use the canonical form** so the rewriter can retarget them:
  - `→ `skill`` — points at that skill's entry (its `SKILL.md`).
  - `→ `skill` (`file.md`)` or `(`sub/file.md`)` — points at one of its reference files.
- **Same-skill references** use a path from the skill root: `references/foo.md`,
  `references/hosts/bar.md`. A bare ``` `foo.md` ``` is treated as `references/foo.md`.
- Freeform prose may still *name* a skill without an arrow; the generated **"Bundled skills"**
  index appended to each package `SKILL.md` maps those names to their vendored paths.

## Files

| File | Role |
|---|---|
| `lib.sh` | closure resolution — reads `requires:` frontmatter, computes transitive deps |
| `rewrite.pl` | pointer rewriting for one file, given its owner skill + the closure |
| `build.sh` | orchestrates copy + rewrite + the bundled-skills index |
| `check.sh` | authoring lint (arrows resolve to declared deps) |
| `verify.sh` | post-build integrity (every path resolves inside the package) |
| `skills/` | generated packages — the committed distributable |

## Not yet built: the mega-bundle

The same engine can emit a single "everything" package for the "give me all of Workspace dev"
case — it's a synthetic primary whose `requires` is every skill, plus a hand-written router
`SKILL.md`. That router is the meta-skill still to be authored; once it exists, `build.sh` treats
it as any other primary.
