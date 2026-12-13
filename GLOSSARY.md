# 3D Workspace

A workspace where each project defines a parametric model in Sculta and ships it as a viewer scene plus print-ready files.

## Workspace

**Project**:
A self-contained unit under `projects/<slug>/` — one model plus the metadata that describes and ships it.
_Avoid_: Model, design, job

**Slug**:
The project's directory name: lowercase letters, digits, and dashes.
_Avoid_: Id, key

**Model**:
The geometry a project produces — the Sculta source and the mesh it exports.
_Avoid_: Project, asset, object

**Sculta**:
The declarative modeling language and engine that turn a model source into meshes and artifacts.
_Avoid_: Sculta-Pipe (except when naming the language dialect)

## Geometry

**Part**:
A named mesh in a model's scene. Parts become GLB nodes and viewer labels, and a part need not be printed to be one.
_Avoid_: Component, object, piece, node

**Scene**:
All of a model's parts in their assembled positions.
_Avoid_: Assembly, document

## Printing

**Plate**:
A print-layout grouping: the parts placed together on one bed and exported as one print file. Plates exist to fit a bed and to separate colours.
_Avoid_: Build plate, tray, job

**Bed**:
The printer's printable volume in millimetres, which a plate's parts must fit inside.
_Avoid_: Plate, build plate, bed size

**Print layout**:
The arrangement of parts on plates — their rotation and position on the bed — as opposed to the assembled scene.
_Avoid_: Layout (unqualified), placement

**Viewer layout**:
The viewer's Assembled/Separated toggle for inspecting a scene. Unrelated to the print layout.
_Avoid_: Layout (unqualified)

**Fit**:
Whether a plate's parts lie entirely within the bed.
_Avoid_: Valid, OK, pass

**Overflow**:
The amount by which a plate's parts exceed the bed.
_Avoid_: Oversize, spill

**Watertight**:
A mesh whose every edge is shared by exactly two triangles — closed, with no holes.
_Avoid_: Solid, manifold, closed mesh

**Printability check**:
The STL validation a print build runs: watertight, positive volume, millimetres, no degenerate triangles, flat base at `z = 0`.
_Avoid_: Validation, QA, lint

**Strict export**:
An export that fails when a modelling invariant breaks, rather than writing a flawed file.
_Avoid_: Safe mode, pedantic

## Artifacts

**Build**:
The step that turns a model into its artifacts: viewer scene, print files, images, and manifest.
_Avoid_: Compile, generate

**Manifest**:
The record of a build's plates, their files, and whether each fits the bed, which the viewer reads.
_Avoid_: Index, metadata

**Preview**:
The four-view studio render of a scene.
_Avoid_: Render, image, screenshot

**Thumbnail**:
The isometric card image for the project index, distinct from the preview.
_Avoid_: Thumb, icon, preview

**Blueprint**:
The dimensioned vector drawing of a scene.
_Avoid_: Schematic, diagram
