#!/usr/bin/env perl
# Rewrite one markdown file's reference pointers for a flattened package.
#
#   rewrite.pl <owner-skill> <primary-skill> <closure-comma-list> < in > out
#
# In a package, the primary skill sits at the root (SKILL.md + references/*), and every
# dependency D in the closure is vendored as references/D.md (its SKILL.md) plus references/D/*
# (its own references). This rewrites pointers so they resolve against that layout:
#
#   cross-skill, explicit arrow forms (the deliberate "go read X" pointers):
#     → `X`                 →  → `references/X.md`
#     → `X` (`file.md`)     →  → `references/X/file.md`
#   a vendored dependency's OWN internal file refs (its files moved under references/D/):
#     `file.md`             →  `references/D/file.md`
#     references/file.md    →  references/D/file.md
#   the primary's own internal refs already resolve; bare `file.md` is normalised to
#     `references/file.md` for consistency.
#
# Freeform prose that merely NAMES another skill (no arrow) is left alone — the generated
# "Bundled skills" index appended to the package SKILL.md maps those names to their paths.
use strict; use warnings; use utf8;
binmode(STDIN, ':utf8'); binmode(STDOUT, ':utf8');

my ($owner, $primary, $closure_csv) = @ARGV;
my %isskill = map { $_ => 1 } grep { length } split /\s*,\s*/, ($closure_csv // '');
my $is_primary = ($owner eq $primary);

local $/; my $t = <STDIN>; $t //= '';

# 1. cross-skill, file form:  → `X` (`f.md`) or (`sub/f.md`)   (X a closure member)
$t =~ s{(→\s*)`([a-z0-9-]+)`\s*\(`([a-z0-9/-]+\.md)`\)}
       { $isskill{$2} ? "$1`references/$2/$3`" : $& }ge;

# 2. cross-skill, entry form:  → `X`   (X a closure member other than this file's owner)
$t =~ s{(→\s*)`([a-z0-9-]+)`}
       { ($isskill{$2} && $2 ne $owner) ? "$1`references/$2.md`" : $& }ge;

if (!$is_primary) {
  # 3a. this dependency's own path refs (incl. subpaths): references/…f.md → references/OWNER/…f.md
  #     Skip refs whose first path segment is a skill name — those are cross-skill entries
  #     (references/<skill>.md, references/<skill>/…) already produced by rules 1–2.
  $t =~ s{references/([a-z0-9-]+(?:/[a-z0-9-]+)*\.md)}
         { my $rest = $1; (my $first = $rest) =~ s{[/.].*$}{}; $isskill{$first} ? $& : "references/$owner/$rest" }ge;
  # 3b. this dependency's own bare file refs: `f.md` / `sub/f.md` → `references/OWNER/…`
  #     Skip anything already rooted at references/ (produced by 3a or the cross-skill rules)
  #     or whose first segment is another skill.
  $t =~ s{`([a-z0-9-]+(?:/[a-z0-9-]+)*\.md)`}
         { my $rest = $1; (my $first = $rest) =~ s{[/.].*$}{};
           ($first eq 'references' || $isskill{$first}) ? "`$rest`" : "`references/$owner/$rest`" }ge;
} else {
  # 4. primary: normalise bare `f.md` → `references/f.md`; path refs already resolve.
  $t =~ s{`([a-z0-9-]+\.md)`}{`references/$1`}g;
}

print $t;
