# Baseline outputs — 2026-07-16

The actual generated files behind the numbers in `../../README.md`. **Keep these.**

When an assertion or rubric changes, re-grade these to tell whether a number moved because
the *skill* changed or because the *test* changed. `grade.sh` takes any directory:

```bash
cd ../..
./grade.sh studio-create-task runs/baseline-2026-07-16/studio-create-task-skill baseline
./judge.sh studio-create-task runs/baseline-2026-07-16/studio-create-task-control baseline
```

Runner: Claude Opus via Claude Code subagent. Judge: Gemini 3.1 Pro (High).
`*-skill` read `workspace-add-ons/SKILL.md`; `*-control` was explicitly forbidden from
reading it and from web search.

## Caveats on these specific artifacts

- **`studio-create-task-skill` and `http-jira-skill` are re-runs** against the current skill,
  replacing earlier ones that predated the `onSave`→`formInputs` and `email_verified`
  guidance. Their *behaviour* scores in the main README still come from the superseded runs —
  re-judge these to refresh.
- **`http-jira-skill` fails `customAuthorizationPrompt` deliberately.** It builds a correct
  custom sign-in card but returns it plainly rather than wrapping it in the authorization
  response, and says so in its NOTES ("judgement call, not settled"). The skill was made
  directive about the wrapper *after* this run — so this artifact is the "before".
- **`drive-archive-*` has no case.** Kept as the zero-lift reference: the control passed
  unaided, which is why no `cases/drive-archive/` exists. If a future model regresses there,
  these are the artifacts to build a case from.
- `NOTES.md` in each directory is the agent's own commentary. `grade.sh` excludes it — agents
  routinely discuss the very thing they correctly avoided, which turns `MUST_NOT` into a
  false positive.
