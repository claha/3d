#!/usr/bin/env node
// Build one project (or all projects) into projects/<name>/dist/.
//
//   npm run build -- round-box
//   npm run build                 # every project
//   npm run print -- round-box    # build + STL printability check

import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const projectsDir = join(root, "projects");
const sculta = join(root, "node_modules", ".bin", "sculta");
const args = process.argv.slice(2);
const flags = new Set(args.filter((arg) => arg.startsWith("--")));
const requested = args.find((arg) => !arg.startsWith("--"));

const listProjects = () => {
  if (!existsSync(projectsDir)) return [];
  return readdirSync(projectsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => existsSync(join(projectsDir, name, "project.json")))
    .sort();
};

const loadProject = (name) => {
  const dir = join(projectsDir, name);
  const metaPath = join(dir, "project.json");
  if (!existsSync(metaPath)) {
    const available = listProjects();
    console.error(`Unknown project "${name}".`);
    console.error(
      available.length
        ? `Available: ${available.join(", ")}`
        : "No projects yet. Create one with: npm run new -- my-part"
    );
    process.exit(2);
  }
  return {
    name,
    dir,
    meta: JSON.parse(readFileSync(metaPath, "utf8")),
  };
};

const numberList = (value, length, label) => {
  if (!Array.isArray(value) || value.length < length || !value.every(Number.isFinite)) {
    throw new Error(`${label} must be an array of ${length} numbers`);
  }
  return value.slice(0, length);
};

const validateParts = (parts, label) => {
  if (!Array.isArray(parts) || !parts.length) {
    throw new Error(`${label} must be a non-empty array`);
  }

  const seen = new Set();
  return parts.map((entry, index) => {
    const name = entry.part ?? entry.name;
    if (typeof name !== "string" || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
      throw new Error(`${label}[${index}] has an invalid part name: ${JSON.stringify(name)}`);
    }
    if (seen.has(name)) {
      throw new Error(`${label} lists "${name}" more than once`);
    }
    seen.add(name);
    return {
      name,
      rot: numberList(entry.rot ?? [0, 0, 0], 3, `${label}[${index}].rot`),
      at: numberList(entry.at ?? [0, 0], 2, `${label}[${index}].at`),
    };
  });
};

// Printable layout: `print.plates` is an array of plates. `print.parts` is a
// shorthand for one plate. Every part in a plate is rotated, centred at its own
// XY position and dropped onto z = 0; parts not on that plate are deleted from
// the print export.
const parsePlates = (meta) => {
  const print = meta.print;
  if (!print) return null;

  if (print.plates !== undefined && print.parts !== undefined) {
    throw new Error("Use print.plates or print.parts, not both");
  }

  if (Array.isArray(print.plates)) {
    if (!print.plates.length) throw new Error("print.plates must be a non-empty array");
    return print.plates.map((plate, index) => ({
      name: plate.name ?? `plate-${index + 1}`,
      parts: validateParts(plate.parts, `print.plates[${index}].parts`),
    }));
  }

  if (Array.isArray(print.parts)) {
    return [
      {
        name: print.name ?? "plate-1",
        parts: validateParts(print.parts, "print.parts"),
      },
    ];
  }

  throw new Error("print must contain a non-empty parts or plates array");
};

const buildPrintScript = (sourceText, plate, allParts) => {
  const lines = [
    sourceText.trimEnd(),
    "",
    `# --- generated print layout: ${plate.name} (separate objects on z = 0) ---`,
  ];

  for (const part of plate.parts) {
    lines.push(
      `${part.name} = ${part.name}`,
      `  | rot(${part.rot.join(", ")})`,
      `  | align(x, center, ${part.at[0]})`,
      `  | align(y, center, ${part.at[1]})`,
      `  | align_z0(0)`,
      ""
    );
  }

  const listed = new Set(plate.parts.map((part) => part.name));
  for (const name of allParts) {
    if (!listed.has(name)) lines.push(`del("${name}")`);
  }

  return lines.join("\n");
};

const run = (command, argsList) => {
  const result = spawnSync(command, argsList, {
    cwd: root,
    stdio: "inherit",
    env: process.env,
  });
  if (result.error) {
    console.error(`Could not run ${command}: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
};

const runJson = (argsList, label) => {
  const result = spawnSync(sculta, argsList, {
    cwd: root,
    encoding: "utf8",
    env: process.env,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) {
    console.error(`${label}: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    if (result.stdout?.trim()) console.error(result.stdout.trim());
    if (result.stderr?.trim()) console.error(result.stderr.trim());
    console.error(`${label} failed.`);
    process.exit(result.status ?? 1);
  }
  try {
    return JSON.parse(result.stdout);
  } catch {
    console.error(`${label} did not return JSON.`);
    if (result.stdout?.trim()) console.error(result.stdout.trim().slice(0, 1000));
    process.exit(1);
  }
};

const formatSize = (size) => size.map((value) => value.toFixed(1)).join(" × ");

const checkFit = (observation, printer) => {
  const bed = printer?.bed ? numberList(printer.bed, 3, "printer.bed") : null;
  if (bed?.some((value) => value <= 0)) {
    throw new Error("printer.bed values must be positive");
  }

  const entries = Object.entries(observation.parts ?? {});
  if (!entries.length) throw new Error("Print plate has no parts");

  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const overflow = [];

  for (const [name, part] of entries) {
    const partMin = part.bbox_min;
    const partMax = part.bbox_max;
    if (!Array.isArray(partMin) || !Array.isArray(partMax)) {
      throw new Error(`Part "${name}" has no bounding box`);
    }
    for (let axis = 0; axis < 3; axis += 1) {
      min[axis] = Math.min(min[axis], partMin[axis]);
      max[axis] = Math.max(max[axis], partMax[axis]);
    }

    if (!bed) continue;
    const halfX = bed[0] / 2;
    const halfY = bed[1] / 2;
    const height = bed[2];
    const checks = [
      [partMin[0] < -halfX, `${name} is ${(-halfX - partMin[0]).toFixed(2)} mm past -X`],
      [partMax[0] > halfX, `${name} is ${(partMax[0] - halfX).toFixed(2)} mm past +X`],
      [partMin[1] < -halfY, `${name} is ${(-halfY - partMin[1]).toFixed(2)} mm past -Y`],
      [partMax[1] > halfY, `${name} is ${(partMax[1] - halfY).toFixed(2)} mm past +Y`],
      [partMin[2] < 0, `${name} is ${(-partMin[2]).toFixed(2)} mm below the bed`],
      [partMax[2] > height, `${name} is ${(partMax[2] - height).toFixed(2)} mm above the bed`],
    ];
    for (const [failed, message] of checks) {
      if (failed) overflow.push(message);
    }
  }

  return {
    fits: bed ? overflow.length === 0 : null,
    overflow,
    bbox: {
      min,
      max,
      size: max.map((value, axis) => value - min[axis]),
    },
  };
};

const buildProject = ({ name, dir, meta }) => {
  const source = meta.source ?? "model.sculta";
  const sourcePath = join(dir, source);
  if (!existsSync(sourcePath)) {
    console.error(`Missing source file: ${sourcePath}`);
    process.exit(1);
  }

  const dist = join(dir, "dist");
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(dist, { recursive: true });

  if (!existsSync(sculta)) {
    console.error("Sculta is not installed. Run: npm install");
    process.exit(1);
  }

  const sourceText = readFileSync(sourcePath, "utf8");
  const evalBase = ["eval", "--strict"];
  console.log(`\nBuilding ${name}…`);

  run(sculta, [
    ...evalBase,
    "--scene",
    "--critique",
    "--out",
    join(dist, "model.glb"),
    "--render",
    join(dist, "preview.png"),
    "--draw",
    join(dist, "blueprint.svg"),
    sourcePath,
  ]);

  // Named parts drive the print layout and the viewer part controls. Read them
  // from the same strict scene that was just exported.
  const assembled = runJson(
    ["eval", "--strict", "--json", "--scene", sourcePath],
    `${name} part discovery`
  );
  const allParts = Object.keys(assembled.parts ?? {});
  if (!allParts.length) {
    console.error(`No parts found in ${sourcePath}.`);
    process.exit(1);
  }

  const plates = parsePlates(meta);
  const printFiles = [];
  let manifest = null;

  if (plates) {
    const printer = meta.printer
      ? { ...meta.printer, bed: numberList(meta.printer.bed, 3, "printer.bed") }
      : null;
    manifest = { printer, plates: [] };

    for (const [index, plate] of plates.entries()) {
      for (const part of plate.parts) {
        if (!allParts.includes(part.name)) {
          throw new Error(
            `print plate "${plate.name}" references unknown part "${part.name}". ` +
              `Available: ${allParts.join(", ")}`
          );
        }
      }

      const base = plates.length === 1 ? "model" : `model.plate-${index + 1}`;
      const scriptPath = join(
        dist,
        plates.length === 1 ? "print.sculta" : `print.plate-${index + 1}.sculta`
      );
      writeFileSync(scriptPath, buildPrintScript(sourceText, plate, allParts));
      console.log(`  print layout: projects/${name}/dist/${basename(scriptPath)}`);

      const observation = runJson(
        [
          ...evalBase,
          "--json",
          "--scene",
          "--out",
          join(dist, `${base}.3mf`),
          scriptPath,
        ],
        `${name} / ${plate.name} 3MF`
      );
      run(sculta, [
        ...evalBase,
        "--scene",
        "--out",
        join(dist, `${base}.stl`),
        scriptPath,
      ]);

      const fit = checkFit(observation, printer);
      manifest.plates.push({
        name: plate.name,
        files: { "3mf": `${base}.3mf`, "stl": `${base}.stl` },
        parts: plate.parts.map((part) => part.name),
        fits: fit.fits,
        bbox: fit.bbox,
        overflow: fit.overflow,
      });
      printFiles.push(`${base}.3mf`, `${base}.stl`);

      const fitText =
        fit.fits === null
          ? "no printer.bed configured"
          : fit.fits
            ? `fits ${printer?.name ?? "the bed"}`
            : "DOES NOT FIT";
      console.log(
        `  plate ${index + 1} (${plate.name}): ${formatSize(fit.bbox.size)} mm — ${fitText}`
      );
      for (const message of fit.overflow) console.log(`    WARNING: ${message}`);
    }

    writeFileSync(
      join(dist, "print-manifest.json"),
      JSON.stringify(manifest, null, 2) + "\n"
    );
  } else {
    run(sculta, [...evalBase, "--scene", "--out", join(dist, "model.stl"), sourcePath]);
    run(sculta, [...evalBase, "--scene", "--out", join(dist, "model.3mf"), sourcePath]);
    printFiles.push("model.stl", "model.3mf");
  }

  run(sculta, [
    "render",
    "--scene",
    "--size",
    "512",
    "--view",
    "iso",
    "--out",
    join(dist, "thumb.png"),
    sourcePath,
  ]);

  if (flags.has("--print")) {
    for (const file of printFiles.filter((entry) => entry.endsWith(".stl"))) {
      console.log(`\nChecking printability of ${file}…`);
      run(process.execPath, [join(root, "scripts", "check-stl.mjs"), join(dist, file)]);
    }
  }

  const ready = [
    "model.glb",
    ...printFiles,
    "preview.png",
    "thumb.png",
    "blueprint.svg",
  ];
  if (manifest) ready.push("print-manifest.json");

  console.log(`\n${name} ready:`);
  for (const file of ready) console.log(`  projects/${name}/dist/${file}`);
  console.log(`  View: http://localhost:${process.env.PORT ?? 8123}/viewer/?project=${name}`);
};

const names = requested ? [requested] : listProjects();
if (!names.length) {
  console.log("No projects yet.");
  console.log("Create one with: npm run new -- my-part");
  process.exit(0);
}

try {
  for (const name of names) buildProject(loadProject(name));
} catch (error) {
  console.error(`\nBuild failed: ${error.message}`);
  process.exit(1);
}
