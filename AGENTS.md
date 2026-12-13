# AGENTS.md

Guidance for OpenCode (and any other coding agent) working in this repository.

## What this repo is

A 3D modeling workspace. The root provides Nix/Node tooling, a generic viewer,
and a Sculta MCP server. Models are projects under `projects/<slug>/`, each with
a `model.sculta` source and a `project.json` metadata file.

## Environment

Run commands inside the Nix dev shell, or use the `nix run` apps. `.envrc`
loads the flake automatically when direnv + nix-direnv are active; otherwise run
`nix develop` first.

```bash
direnv allow        # once, if using direnv
nix develop         # fallback when direnv is not hooked in
npm run build -- <project>
```

Do not install system packages ad hoc; add them to `flake.nix`.

## Workflow for a new model

1. Scaffold: `npm run new -- <slug>` (lowercase letters, digits, dashes).
2. Edit `projects/<slug>/model.sculta`. Use `units("mm")`, keep the result
   watertight, and put the base at `z = 0` for printing.
3. Update `projects/<slug>/project.json` with a real title, subtitle, and
   dimensions. Set `printer.bed`; for multi-part models use `print.plates` (or
   `print.parts` for one plate), with optional `rot` and `at` (see README).
4. Build: `npm run build -- <slug>` (exports the whole scene automatically).
   Read the per-plate fit result in the console or `dist/print-manifest.json`.
5. For printed parts: `npm run print -- <slug>` and fix any STL check failures.
6. Ask how the user wants to view it (see below), then report the URL.

## Hosting decision — always ask

After a build, **ask the user before exposing anything**. Use the question tool
with these options unless the user already stated a preference:

1. **Local/LAN only** — recommended when the user is at the machine or another
   machine is on the same network. Run `npm run view` if needed and give
   `http://localhost:8123/viewer/?project=<slug>`, or the host's LAN address for
   a second machine (for example `http://192.168.1.228:8123/...`).
2. **Public via trycloudflare** — only when the user is outside the LAN or
   cannot reach localhost. Run `npm run tunnel` and give the printed
   `https://<random>.trycloudflare.com/viewer/?project=<slug>` URL.

Never start `npm run tunnel` silently. Mention that a Quick Tunnel is public,
temporary, unauthenticated, and gets a new hostname on each restart. Do not
expose `.env` files, credentials, or anything outside this workspace. The server
root is the repository, so keep secrets out of it.

If unsure whether the user is local or remote, ask rather than guessing.

## Commands

```bash
npm run new -- <slug>       # scaffold a project
npm run build -- <slug>     # GLB, per-plate STL/3MF, manifest, PNG, thumb, SVG
npm run build               # all projects
npm run print -- <slug>     # build + watertight/printability check
npm run check:stl -- <slug> # check an existing STL
npm run view                # project index + viewer on :8123
npm run tunnel              # public trycloudflare URL (ask first)
npm run mcp                 # Sculta MCP server (stdio)
npm run spec                # Sculta-Pipe language reference
```

## Modeling conventions

- Units are millimetres: `units("mm")`.
- Prefer semantic Sculta selectors (`top_rim`, `vertical`, …) over indices.
- Exports use `--strict`; a failed invariant check must be fixed, not bypassed.
- Keep sources small and declarative; use `_name` for intermediate meshes.
- Give exported parts meaningful variable names (`body`, `lid`); they become
  GLB node names and viewer part labels.
- Multi-part STL/3MF exports use `print.plates` or `print.parts` in
  `project.json`. Rotate lids upside down when that avoids supports, and place
  parts apart on `z = 0` so slicers do not see stacked objects.
- The build checks every plate against `printer.bed` (centred XY, Z from 0) and
  records `fits`/overflow in `dist/print-manifest.json`. It does not auto-pack
  or auto-split; split into more plates when the report says `fits: false`.
- No AMS: give each colour its own plate (for example `body-oak`, `lid-bone`)
  so plates can be printed with different spools. Orca does not split a
  geometry-only 3MF automatically.
- Standard artifact names: `model.glb`, `model.stl`/`model.3mf` (one plate),
  `model.plate-N.stl`/`.3mf` (multiple plates), `print-manifest.json`,
  `preview.png`, `thumb.png`, `blueprint.svg`; layouts are saved as
  `print.sculta` or `print.plate-N.sculta`.

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/):

```text
<type>(<optional scope>): <summary>
```

Allowed types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`,
`build`, `ci`, `chore`, `revert`. Write the summary in the imperative mood,
lowercase, without a trailing period.

Examples:

- `feat(viewer): add 3MF download`
- `fix(build): keep STL coordinates in millimetres`
- `docs: document the hosting decision`

Add `!` after the type/scope and a `BREAKING CHANGE:` footer for incompatible
changes. Do not add tool or agent attribution to commit messages.

## Git rules

- Never commit `node_modules/` or `projects/*/dist/`.
- `projects/round-box/` is a local test; it is gitignored and must stay out of
  the repository.
- Commit model sources and `project.json`; generated artifacts are reproducible.
- Keep the repo public-safe: no tokens, credentials, or private customer data.

## Sculta MCP

The `sculta` MCP server exposes `eval`, `inspect`, `tx`, and `export`. Use it for
quick modeling iterations and the CLI for builds/exports. Both share the same
engine, so behavior is identical.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for `claha/3d`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: root `GLOSSARY.md` + `docs/adr/`. See `docs/agents/domain.md`.
