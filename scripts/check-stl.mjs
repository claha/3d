#!/usr/bin/env node
// Quick binary-STL sanity check for 3D printing.
// Verifies: triangle count, real-world size, outward-facing normals
// (positive volume), no degenerate triangles, and a closed 2-manifold surface.
//
//   node scripts/check-stl.mjs dist/round-box.stl

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
let file = process.argv[2];
if (!file) {
  console.error("Usage: node scripts/check-stl.mjs <file.stl | project-name>");
  console.error("Example: npm run check:stl -- round-box");
  process.exit(2);
}

if (!existsSync(file)) {
  const candidate = join(root, "projects", file, "dist", "model.stl");
  if (existsSync(candidate)) file = candidate;
}

if (!existsSync(file)) {
  console.error(`STL not found: ${file}`);
  console.error("Build the project first: npm run build -- <project>");
  process.exit(1);
}

const buf = readFileSync(file);
if (buf.length < 84) {
  console.error("Not a binary STL (too short).");
  process.exit(1);
}

const triangles = buf.readUInt32LE(80);
const expected = 84 + triangles * 50;
if (buf.length !== expected) {
  console.error(
    `Not a binary STL: header says ${triangles} triangles (${expected} bytes), file is ${buf.length} bytes.`
  );
  process.exit(1);
}

const min = [Infinity, Infinity, Infinity];
const max = [-Infinity, -Infinity, -Infinity];
const points = new Map();
const vertexIndex = (x, y, z) => {
  const key = `${Math.round(x * 1e6)},${Math.round(y * 1e6)},${Math.round(z * 1e6)}`;
  let index = points.get(key);
  if (index === undefined) {
    index = points.size;
    points.set(key, index);
  }
  return index;
};

const edges = new Map();
const directedEdges = new Map();
let volume = 0;
let area = 0;
let degenerate = 0;
let nonFinite = 0;

const addEdge = (a, b) => {
  const key = a < b ? `${a}:${b}` : `${b}:${a}`;
  edges.set(key, (edges.get(key) ?? 0) + 1);
  const directed = `${a}>${b}`;
  directedEdges.set(directed, (directedEdges.get(directed) ?? 0) + 1);
};

for (let t = 0; t < triangles; t += 1) {
  const base = 84 + t * 50;
  const v = [];
  for (let i = 0; i < 3; i += 1) {
    const o = base + 12 + i * 12;
    const p = [buf.readFloatLE(o), buf.readFloatLE(o + 4), buf.readFloatLE(o + 8)];
    if (!p.every(Number.isFinite)) nonFinite += 1;
    v.push(p);
    for (let axis = 0; axis < 3; axis += 1) {
      min[axis] = Math.min(min[axis], p[axis]);
      max[axis] = Math.max(max[axis], p[axis]);
    }
  }

  const [a, b, c] = v;
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const cross = [
    ab[1] * ac[2] - ab[2] * ac[1],
    ab[2] * ac[0] - ab[0] * ac[2],
    ab[0] * ac[1] - ab[1] * ac[0],
  ];
  const triArea = Math.hypot(...cross) / 2;
  if (triArea < 1e-9) degenerate += 1;
  area += triArea;

  volume +=
    (a[0] * (b[1] * c[2] - b[2] * c[1]) -
      a[1] * (b[0] * c[2] - b[2] * c[0]) +
      a[2] * (b[0] * c[1] - b[1] * c[0])) /
    6;

  addEdge(vertexIndex(...a), vertexIndex(...b));
  addEdge(vertexIndex(...b), vertexIndex(...c));
  addEdge(vertexIndex(...c), vertexIndex(...a));
}

const size = max.map((value, i) => value - min[i]);
const boundaryEdges = [...edges.values()].filter((n) => n !== 2).length;
const duplicateDirected = [...directedEdges.values()].filter((n) => n !== 1).length;

const format = (n) => n.toFixed(3);
console.log(`File:        ${file}`);
console.log(`Triangles:   ${triangles.toLocaleString()}`);
console.log(`Vertices:    ${points.size.toLocaleString()}`);
console.log(`Size (mm):   ${size.map(format).join(" × ")}`);
console.log(`Bounds (mm): [${min.map(format).join(", ")}] .. [${max.map(format).join(", ")}]`);
console.log(`Volume:      ${(volume / 1000).toFixed(2)} cm³  (signed; positive = outward normals)`);
console.log(`Area:        ${(area / 100).toFixed(2)} cm²`);
console.log(`Degenerate:  ${degenerate}`);
console.log(`Non-finite:  ${nonFinite}`);
console.log(`Edges:       ${edges.size.toLocaleString()} total, ${boundaryEdges} not shared by exactly 2 triangles`);
console.log(`Orientation: ${duplicateDirected} directed edges duplicated`);

const problems = [];
if (triangles === 0) problems.push("no triangles");
if (min[2] !== 0) problems.push(`base is not at z=0 (min z=${format(min[2])})`);
if (volume <= 0) problems.push("non-positive volume (inverted normals?)");
if (degenerate) problems.push(`${degenerate} degenerate triangles`);
if (nonFinite) problems.push(`${nonFinite} non-finite coordinates`);
if (boundaryEdges) problems.push(`${boundaryEdges} open/non-manifold edges`);
if (duplicateDirected) problems.push(`${duplicateDirected} inconsistently oriented edges`);

if (problems.length) {
  console.error(`\nFAIL: ${problems.join("; ")}`);
  process.exit(1);
}

console.log("\nPASS: watertight, consistently oriented, sits flat on z=0.");
