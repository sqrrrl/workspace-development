# skills/ — generated, do not edit

These are the **built, self-contained skill packages** — the distributable that skill installers
consume (each directory installs whole, with its dependencies vendored under `references/`).

**Do not edit anything in here.** It is generated from `src/` by the packaging build; your
changes will be overwritten on the next build. Edit the source instead:

```
# edit src/<skill>/...
cd packaging && ./check.sh && ./build.sh --all && ./verify.sh
```

See `packaging/README.md` for how the flattening works.
