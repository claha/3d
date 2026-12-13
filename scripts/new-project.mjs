#!/usr/bin/env node
// Scaffold a new project under projects/<slug>/.
//
//   npm run new -- pencil-cup

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const slug = process.argv[2];

if (!slug) {
  console.error("Usage: npm run new -- <project-name>");
  console.error("Example: npm run new -- pencil-cup");
  process.exit(2);
}

if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) {
  console.error("Project names must be lowercase letters, digits and dashes (e.g. pencil-cup).");
  process.exit(2);
}

const dir = join(root, "projects", slug);
if (existsSync(dir)) {
  console.error(`projects/${slug} already exists.`);
  process.exit(1);
}

mkdirSync(dir, { recursive: true });

const title = slug
  .split("-")
  .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
  .join(" ");

const meta = {
  name: slug,
  title,
  subtitle: "describe this part",
  source: "model.sculta",
  model: "dist/model.glb",
  printer: { name: "Bambu Lab A1 Mini", bed: [180, 180, 180] },
  dimensions: [],
  downloads: [
    { label: "3MF", path: "dist/model.3mf", title: "3MF — millimetres included, preferred by modern slicers" },
    { label: "STL", path: "dist/model.stl", title: "Binary STL — print-ready, coordinates in millimetres" },
    { label: "GLB", path: "dist/model.glb", title: "glTF binary — for Blender and web viewers" },
    { label: "PNG", path: "dist/preview.png", title: "Sculta 4-view studio render" },
    { label: "SVG", path: "dist/blueprint.svg", title: "Dimensioned vector blueprint" },
  ],
};

const model = `# ${title}
#
# Units are millimetres. Keep the part watertight and sitting on z = 0.

units("mm")

part = box(40, 40, 20, z0=0)
  | mat("default", color=(0.79, 0.82, 0.86), metallic=0.05, roughness=0.45)
`;

writeFileSync(join(dir, "project.json"), JSON.stringify(meta, null, 2) + "\n");
writeFileSync(join(dir, "model.sculta"), model);

console.log(`Created projects/${slug}/`);
console.log(`  projects/${slug}/project.json`);
console.log(`  projects/${slug}/model.sculta`);
console.log("\nNext:");
console.log(`  npm run build -- ${slug}`);
console.log(`  npm run view`);
