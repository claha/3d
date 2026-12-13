# 3D Workspace

An agent-friendly 3D modeling workspace built around
[Sculta](https://github.com/wrong-nebula/sculta), Nix, and Node. Each model is a
self-contained project under `projects/<slug>/`; the root holds the shared Nix
environment, tooling, viewer, and OpenCode MCP configuration.

## What's included

- **Nix flake** — Node 22, `cloudflared`, and `gh` in one reproducible shell.
- **Sculta** — declarative `Sculta-Pipe` modeling, strict watertight checks,
  GLB/STL/3MF/STEP export, studio renders, and SVG blueprints.
- **Sculta MCP server** — `eval`, `inspect`, `tx`, and `export` tools registered
  for OpenCode in `opencode.jsonc`.
- **Generic viewer** — three.js PBR viewer with orbit/underside inspection,
  part visibility and assembled/separated controls, a **Bottom** preset,
  project index, and 3MF/STL/GLB/PNG/SVG downloads. The floor and grid fade out
  below the plate so undersides stay visible. Sculta's own zero-GPU renderer
  supplies the card thumbnails (`thumb.png`), the 4-view `preview.png`, and the
  dimensioned SVG blueprint; the three.js layer adds interactive orbit/zoom,
  which Sculta does not provide.
- **Project tooling** — scaffold, build, printability check, local server, and
  optional Cloudflare Quick Tunnel hosting.

## Setup

Requires Nix with flakes enabled.

With [direnv](https://direnv.net/) + [nix-direnv](https://github.com/nix-community/nix-direnv),
the dev shell loads automatically from `.envrc`:

```bash
direnv allow        # once per checkout
npm install
```

Or enter the shell manually:

```bash
nix develop
npm install
```

## Create and build a project

```bash
npm run new -- pencil-cup        # scaffold projects/pencil-cup/
# edit projects/pencil-cup/model.sculta
npm run build -- pencil-cup      # GLB + STL + 3MF + PNG + SVG
npm run print -- pencil-cup      # build + STL printability check
npm run view                     # project index at http://localhost:8123/
```

Build every project at once with `npm run build`.

## Hosting: local or public

The agent should always ask how you want to view a result, because the right
answer depends on where the workspace runs:

| Situation | Recommended | Command |
| --- | --- | --- |
| You are on your laptop | Local | `npm run view` → <http://localhost:8123/> |
| Headless/remote machine | Public tunnel | `npm run tunnel` → `https://<random>.trycloudflare.com/` |

Tunnels are started only on request. A Quick Tunnel is **public** (anyone with
the link can open it), temporary, has no uptime guarantee, and gets a new random
hostname each restart. No Cloudflare account or firewall change is needed.

## Project layout

```text
projects/<slug>/
├── project.json          title, subtitle, dimensions, download list
├── model.sculta          Sculta-Pipe source (mm, base at z = 0)
└── dist/                 generated, gitignored
    ├── model.glb         PBR mesh for the viewer / Blender
    ├── model.stl         binary STL in millimetres (single plate)
    ├── model.3mf         3MF with millimetre units (single plate)
    ├── model.plate-N.*   per-plate STL/3MF when print.plates is used
    ├── print-manifest.json  plate names, files, bed fit, overflow
    ├── preview.png       4-view studio render
    ├── thumb.png         isometric card image for the project index
    └── blueprint.svg     dimensioned vector drawing
```

`project.json` drives the viewer card and viewer header:

```json
{
  "name": "pencil-cup",
  "title": "Pencil Cup",
  "subtitle": "hexagonal desk cup",
  "source": "model.sculta",
  "model": "dist/model.glb",
  "printer": { "name": "Bambu Lab A1 Mini", "bed": [180, 180, 180] },
  "dimensions": [
    { "label": "Width", "value": "70 mm" },
    { "label": "Height", "value": "90 mm" }
  ],
  "downloads": [
    { "label": "3MF", "path": "dist/model.3mf" },
    { "label": "STL", "path": "dist/model.stl" },
    { "label": "GLB", "path": "dist/model.glb" },
    { "label": "PNG", "path": "dist/preview.png" },
    { "label": "SVG", "path": "dist/blueprint.svg" }
  ]
}
```

Builds export the **whole scene** (`--scene`), so every named part appears in the
GLB and previews. The viewer shows part visibility checkboxes and an
Assembled/Separated layout toggle when the model has more than one part.

Download names default to `<project>.<extension>` (`pencil-cup.3mf`). Override
per file with `"filename": "pencil-cup-lid.3mf"`, or globally with a top-level
`"filename": "pencil-cup"` base.

### Print layout and plates

STL and 3MF use a print layout while GLB, PNG, thumbnail, and SVG keep the
assembled scene. Add `printer` and one or more plates:

```json
"printer": { "name": "Bambu Lab A1 Mini", "bed": [180, 180, 180] },
"print": {
  "plates": [
    { "name": "body-oak", "parts": [ { "part": "body", "at": [0, 0] } ] },
    { "name": "lid-bone", "parts": [ { "part": "lid", "rot": [180, 0, 0], "at": [0, 0] } ] }
  ]
}
```

Each plate becomes its own print file: `model.plate-1.3mf`, `model.plate-1.stl`,
etc. With one plate, the files stay `model.3mf` and `model.stl`.

- `printer.bed` is `[X, Y, Z]` in mm, centred at XY `(0, 0)` with Z from 0. The
  build checks every part against it and reports `fits` plus exact overflow in
  `dist/print-manifest.json` and on the console. It does not auto-pack or
  auto-split; use `print.plates` to split.
- `print.parts` is shorthand for a single plate.
- `part` must match the mesh variable name in `model.sculta`.
- `rot` is `[rx, ry, rz]` in degrees, applied before placement.
- `at` is `[x, y]` for the part's bounding-box centre on the bed; `z` is always 0.
- List every part across all plates; unlisted parts are deleted from print files.
- Different colours without AMS: put each colour on its own plate (for example
  `body-oak` and `lid-bone`). The viewer reads the manifest and shows
  `P1 3MF`, `P1 STL`, etc.; a `!` marks a plate that does not fit.
- OrcaSlicer loads a geometry-only 3MF as a single plate; it will not create
  multiple plates automatically when parts overflow. Use the per-plate files.
- Generated layouts are saved as `dist/print.sculta` or
  `dist/print.plate-N.sculta` for debugging.

## Nix apps

```bash
nix run .#new -- pencil-cup
nix run .#build -- pencil-cup
nix run .#print -- pencil-cup
nix run .#view
nix run .#tunnel
nix run .#mcp
```

## 3D printing

`npm run print -- <project>` rebuilds the exports and validates every generated
STL. Use `print.plates` for multi-part models; check the console or
`dist/print-manifest.json` for `fits: false` and overflow details.

### Slicers and printer profiles

- **OrcaSlicer 2.3.2 and older** may say “The 3MF file was generated by an old
  OrcaSlicer version, loading geometry data only.” Sculta writes geometry-only
  3MF files, so this is expected; 2.4+ opens them silently. A full slicer
  project (settings, plates, paint) is the only way to avoid it on older Orca.
- **Bambu Lab A1 Mini** (180 × 180 × 180 mm, 0.4 mm nozzle, no AMS): set
  `printer.bed` to `[180, 180, 180]`. Two Ø100 mm parts do not fit side by side
  on a 180 mm row; place them diagonally (offset roughly 70 mm on both X and Y)
  or use separate plates. For a two-tone finish without AMS, put the body and
  lid on separate plates and print them from different spools.
- **Complex SVG blueprints**: Sculta traces every facet edge, so fluted or
  threaded parts produce dense SVGs. Use the 4-view PNG or the interactive
  viewer for visual checks; the SVG remains dimensionally accurate.

The STL check validates:

- binary STL with coordinates in millimetres
- positive signed volume (outward normals)
- no degenerate triangles or non-finite coordinates
- every edge shared by exactly two triangles (watertight and closed)
- flat base at `z = 0`

Prefer the **3MF** in modern slicers: unlike STL, it records the millimetre
unit. STL is unitless; most slicers assume mm, but scale by 25.4 if yours
imports inches.

## Sculta MCP

`opencode.jsonc` registers the local MCP server:

```jsonc
{
  "mcp": {
    "servers": {
      "sculta": {
        "type": "local",
        "command": ["nix", "develop", "--command", "./scripts/mcp.sh"],
        "protocol": "legacy"
      }
    }
  }
}
```

For other MCP clients, use:

```json
{
  "mcpServers": {
    "sculta": {
      "command": "nix",
      "args": ["develop", "--command", "./scripts/mcp.sh"]
    }
  }
}
```

## Repository conventions

- `projects/*/dist/` is generated and never committed.
- `projects/round-box/` is a **local test project** and is explicitly ignored;
  it is not part of the repo history.
- Commit project **sources** (`model.sculta`, `project.json`) so models are
  reproducible.
- Use [Conventional Commits](https://www.conventionalcommits.org/) for commit
  messages (`feat:`, `fix:`, `docs:`, …); see [`AGENTS.md`](AGENTS.md).
- Model in millimetres with `units("mm")`, keep parts watertight, and place the
  base at `z = 0` for printing.
- Agent workflow and hosting rules live in [`AGENTS.md`](AGENTS.md).
