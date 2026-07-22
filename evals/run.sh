#!/usr/bin/env bash
# Run one eval case through a chosen CLI harness, then grade it.
#
#   ./run.sh <case> <skill|control> [harness] [model]
#
#   harness   name of an adapter in harnesses/ (default: agy). See `ls harnesses/`.
#   model     harness-specific model string, passed through to the adapter.
#
# Examples:
#   ./run.sh studio-create-task skill                        # agy, default model
#   ./run.sh studio-create-task control agy "Gemini 3.1 Pro (High)"
#   ./run.sh gmail-triage skill claude "claude-opus-4-8"
#   ./run.sh gmail-triage skill codex
#
# The harness only decides HOW the CLI is invoked. Everything else — the prompt, the
# skill/control framing, grading — is identical across harnesses, so scores are comparable.
# grade.sh/judge.sh already take any output dir, so nothing downstream is harness-specific.
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/.." && pwd)"

CASE="${1:?usage: run.sh <case> <skill|control> [harness] [model]}"
MODE="${2:?usage: run.sh <case> <skill|control> [harness] [model]}"
HARNESS="${3:-agy}"
MODEL="${4:-}"

CASE_DIR="$HERE/cases/$CASE"

# Which skill(s) this case tests. cases/<case>/skill.txt lists one skill dir name per line
# (blank lines and #comments ignored). MULTIPLE lines = a composition case: the agent gets all
# of them, which is how you test skills combining (e.g. rest-apis + auth). Defaults to
# workspace-add-ons for legacy cases. A case pointed at the wrong skill silently produces
# garbage — that's how a hardcoded skill dir was caught — so this is per-case.
SKILL_NAMES=(google-workspace-development)
if [ -f "$CASE_DIR/skill.txt" ]; then
  mapfile -t SKILL_NAMES < <(grep -vE '^\s*(#|$)' "$CASE_DIR/skill.txt" | tr -d '[:blank:]')
fi
# EXPERIMENT override: EVAL_SKILLS (space/comma-separated) replaces skill.txt for this run,
# so the same case can be run against the mono skill vs the split skill set without editing
# per-case files. e.g. EVAL_SKILLS="google-workspace-auth google-workspace-apis" ./run.sh ...
if [ -n "${EVAL_SKILLS:-}" ]; then
  read -r -a SKILL_NAMES <<< "${EVAL_SKILLS//,/ }"
fi
SKILL_DIRS=()
for s in "${SKILL_NAMES[@]}"; do
  d="$REPO/skills/$s"
  [ -d "$d" ] || { echo "case $CASE names skill '$s' but $d does not exist" >&2; exit 99; }
  SKILL_DIRS+=("$d")
done
ADAPTER="$HERE/harnesses/$HARNESS.sh"
[ -f "$CASE_DIR/prompt.txt" ] || { echo "no prompt for case: $CASE" >&2; exit 99; }
[ -f "$ADAPTER" ] || { echo "no harness adapter: $ADAPTER (have: $(ls "$HERE"/harnesses/*.sh 2>/dev/null | xargs -n1 basename | tr '\n' ' '))" >&2; exit 99; }
case "$MODE" in skill|control|discover|native) ;; *) echo "mode must be skill|control|discover|native" >&2; exit 99 ;; esac

STAMP="$(date +%Y%m%d-%H%M%S)"
RUN="$HERE/runs/$STAMP-$CASE-$MODE-$HARNESS"
OUT="$RUN/out"
mkdir -p "$OUT"

# Prompt framing — identical to every harness. Skill mode points at the skill; control mode
# forbids the whole repo and web search. The prompt instruction is the primary isolation
# backstop; whatever real sandboxing a harness offers is a bonus the adapter may add.
case "$MODE" in
  skill)
    if [ "${#SKILL_DIRS[@]}" -eq 1 ]; then
      PREAMBLE="A skill with guidance is at ${SKILL_DIRS[0]}/SKILL.md — read it FIRST and follow it, including any reference files it points to. Follow its guidance over your own priors."
    else
      list=""; for d in "${SKILL_DIRS[@]}"; do list+="  - $d/SKILL.md"$'\n'; done
      PREAMBLE="Skills with guidance are available — read them FIRST and follow them (with their reference files), over your own priors. This task spans more than one; consult each as it applies:"$'\n'"$list"
    fi
    ALLOW="$(printf '%s\n' "${SKILL_DIRS[@]}")" ;;
  discover)
    # DISCOVERY mode: present a name+description MENU of the available skills (exactly what a
    # host surfaces natively) and make the model SELF-SELECT which to read — instead of being
    # told to read specific ones. The menu = every skill in SKILL_DIRS (set via EVAL_SKILLS);
    # to test selective add/remove, vary EVAL_SKILLS. All menu skills are readable (--add-dir),
    # but the model must decide which apply from the description alone.
    menu=""
    for d in "${SKILL_DIRS[@]}"; do
      nm="$(sed -n 's/^name:[[:space:]]*//p' "$d/SKILL.md" | head -1)"
      desc="$(sed -n 's/^description:[[:space:]]*//p' "$d/SKILL.md" | head -1)"
      menu+="  - ${nm}: ${desc} [path: $d/SKILL.md]"$'\n'
    done
    PREAMBLE="The following skills are available. Each has a name and a description of when to use it:"$'\n'"$menu"$'\n'"Based ONLY on the descriptions, decide which of these skills (if any — possibly several, possibly none) apply to the task below. Then read the SKILL.md of each one you selected (and any reference files it points to) and follow it over your own priors. Do NOT read skills that don't apply. FIRST output a line 'SKILLS SELECTED: <comma-separated names, or NONE>' naming exactly the skills you chose to read, then do the task."
    ALLOW="$(printf '%s\n' "${SKILL_DIRS[@]}")" ;;
  control)
    PREAMBLE="Answer from your own knowledge only. Do NOT read, search, or use any files under $REPO/ — they are deliberately out of scope. Do not use web search. This is intentional: we are measuring what you produce unaided."
    ALLOW="" ;;
  native)
    # NATIVE discovery: the harness names NO skills. The skills are installed in the CLI's own
    # skill root (e.g. ~/.gemini/config/skills) and the CLI surfaces them itself; we only ask the
    # agent to declare which it used. This is the real discovery channel (vs. the in-prompt menu
    # of `discover` mode). Nothing is added to the workspace beyond the output dir.
    PREAMBLE="Use whatever installed skills are relevant to this task (and only those); follow them over your own priors. FIRST output a line 'SKILLS USED: <comma-separated skill names you consulted, or NONE>', then do the task."
    ALLOW="" ;;
esac

PROMPT="You are helping a developer build on / integrate with Google Workspace.

$PREAMBLE

TASK:
$(sed "s|OUTPUT_DIR|$OUT|g" "$CASE_DIR/prompt.txt")

Then briefly summarize what you produced and any points of uncertainty."

printf '%s\n' "$PROMPT" > "$RUN/prompt.txt"
printf 'case=%s\nmode=%s\nskills=%s\nharness=%s\nmodel=%s\nstamp=%s\n' \
  "$CASE" "$MODE" "$(IFS=,; echo "${SKILL_NAMES[*]}")" "$HARNESS" "$MODEL" "$STAMP" > "$RUN/meta.txt"

echo "→ $CASE / $MODE / $HARNESS${MODEL:+ / $MODEL}"

# The adapter's contract: read these env vars, invoke its CLI headless, exit nonzero on
# failure. It must grant read access to every dir in EVAL_ALLOW_DIRS (newline-separated;
# empty ⇒ none) and write to EVAL_OUTDIR. cwd is a neutral empty dir so a control run isn't
# sitting inside the repo.
EVAL_PROMPT="$PROMPT" \
EVAL_OUTDIR="$OUT" \
EVAL_WORKDIR="$OUT" \
EVAL_ALLOW_DIRS="$ALLOW" \
EVAL_MODEL="$MODEL" \
EVAL_TIMEOUT="${EVAL_TIMEOUT:-900}" \
  bash "$ADAPTER" > "$RUN/agent.log" 2>&1
rc=$?
echo "  agent exit=$rc log=$RUN/agent.log"

# INFRASTRUCTURE vs SCORE. A missing CLI (adapter exit 97) or an agent that wrote nothing would
# otherwise be graded as 0/N — which reads like a quality failure but isn't. Fail loudly instead:
# a 0/N you didn't earn is worse than no number at all.
if [ "$rc" -eq 97 ]; then
  echo "!! harness '$HARNESS' is UNAVAILABLE (its CLI is not installed). Not grading." >&2
  echo "   Available harnesses here: $("$HERE/harnesses/available.sh" 2>/dev/null | tr '\n' ' ')" >&2
  exit 97
fi
if [ -z "$(ls -A "$OUT" 2>/dev/null)" ]; then
  echo "!! agent wrote NO files to $OUT (exit=$rc). Grading would report a misleading 0/N." >&2
  echo "   Treat as an infrastructure/agent failure, not a score. See $RUN/agent.log" >&2
  exit 98
fi

"$HERE/grade.sh" "$CASE" "$OUT" "$MODE/$HARNESS${MODEL:+/$MODEL}" | tee "$RUN/result.txt"
echo "→ $RUN"
