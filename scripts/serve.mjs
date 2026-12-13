#!/usr/bin/env node
// Workspace server: project index, generic viewer, and static files.
// Zero dependencies — everything is served from this repository.

import { createServer } from "node:http";
import {
  createReadStream,
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
} from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const projectsDir = join(root, "projects");
const port = Number(process.env.PORT ?? 8123);
const host = process.env.HOST ?? "0.0.0.0";

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".stl": "model/stl",
  ".3mf": "model/3mf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
  ".ico": "image/x-icon",
};

const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]
  );

const getProjects = () => {
  if (!existsSync(projectsDir)) return [];
  return readdirSync(projectsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const metaPath = join(projectsDir, entry.name, "project.json");
      if (!existsSync(metaPath)) return null;
      try {
        const meta = JSON.parse(readFileSync(metaPath, "utf8"));
        return {
          name: entry.name,
          title: meta.title ?? entry.name,
          subtitle: meta.subtitle ?? "",
          dimensions: Array.isArray(meta.dimensions) ? meta.dimensions : [],
          preview:
            existsSync(join(projectsDir, entry.name, "dist", "thumb.png")) ||
            existsSync(join(projectsDir, entry.name, "dist", "preview.png")),
        };
      } catch {
        return {
          name: entry.name,
          title: entry.name,
          subtitle: "invalid project.json",
          dimensions: [],
          preview: false,
        };
      }
    })
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name));
};

const landingPage = () => {
  const projects = getProjects();
  const cards = projects
    .map((project) => {
      const dims = project.dimensions
        .map((dim) => `${esc(dim.label)} ${esc(dim.value)}`)
        .join(" · ");
      const image = project.preview
        ? `<img src="/projects/${encodeURIComponent(project.name)}/dist/thumb.png" alt="" loading="lazy" onerror="this.onerror=null;this.src='/projects/${encodeURIComponent(project.name)}/dist/preview.png'" />`
        : `<div class="placeholder">no preview</div>`;
      return `<a class="project" href="/viewer/?project=${encodeURIComponent(project.name)}">
        <div class="thumb">${image}</div>
        <div class="body">
          <h2>${esc(project.title)}</h2>
          <p>${esc(project.subtitle)}</p>
          ${dims ? `<div class="dims">${dims}</div>` : ""}
          <span class="open">Open viewer →</span>
        </div>
      </a>`;
    })
    .join("\n");

  const empty = `<div class="empty">
    <h2>No projects yet</h2>
    <p>Scaffold one with <code>npm run new -- my-part</code>, then build it with
    <code>npm run build -- my-part</code>.</p>
  </div>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>3D Workspace</title>
  <style>
    :root { color-scheme: dark; --ink:#eef1f7; --muted:#9aa3b5; --accent:#7ee0c3; --line:rgba(255,255,255,.09); }
    * { box-sizing:border-box; }
    body {
      margin:0; min-height:100vh; color:var(--ink); font:14px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
      background: radial-gradient(1100px 700px at 15% 0%, #232a3a 0%, transparent 60%),
                  radial-gradient(900px 700px at 100% 100%, #10231f 0%, transparent 55%), #0b0d12;
    }
    main { max-width:1100px; margin:0 auto; padding:clamp(28px,6vw,72px) clamp(18px,4vw,32px) 56px; }
    .eyebrow { color:var(--muted); font-size:11px; letter-spacing:.12em; text-transform:uppercase; }
    .dot { display:inline-block; width:7px; height:7px; border-radius:50%; background:var(--accent); box-shadow:0 0 10px var(--accent); margin-right:8px; vertical-align:1px; }
    h1 { margin:10px 0 8px; font-size:clamp(30px,5vw,46px); letter-spacing:-.03em; font-weight:600; }
    .lede { max-width:640px; margin:0; color:var(--muted); font-size:15px; }
    .lede code, footer code, .empty code { color:var(--ink); background:rgba(255,255,255,.05); border:1px solid var(--line); border-radius:5px; padding:1px 6px; font-size:12px; }
    .grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(290px,1fr)); gap:16px; margin-top:34px; }
    .project {
      display:flex; flex-direction:column; text-decoration:none; color:inherit;
      background:rgba(14,17,24,.72); border:1px solid var(--line); border-radius:16px; overflow:hidden;
      backdrop-filter:blur(14px); transition:border-color .15s, transform .15s, box-shadow .15s;
    }
    .project:hover { border-color:rgba(126,224,195,.5); transform:translateY(-2px); box-shadow:0 18px 50px rgba(0,0,0,.35); }
    .thumb { aspect-ratio:16/9; background:radial-gradient(circle at 50% 40%, #1c222e, #0e1118); display:flex; align-items:center; justify-content:center; overflow:hidden; border-bottom:1px solid var(--line); }
    .thumb img { width:100%; height:100%; object-fit:contain; }
    .placeholder { color:var(--muted); font-size:11px; text-transform:uppercase; letter-spacing:.1em; }
    .body { padding:16px 18px 18px; }
    h2 { margin:0 0 4px; font-size:17px; font-weight:600; letter-spacing:-.01em; }
    .body p { margin:0; color:var(--muted); font-size:13px; }
    .dims { margin-top:12px; color:var(--muted); font-size:11px; letter-spacing:.03em; }
    .open { display:inline-block; margin-top:14px; color:var(--accent); font-size:12px; font-weight:500; }
    .empty { margin-top:34px; padding:34px; border:1px dashed var(--line); border-radius:16px; text-align:center; }
    .empty h2 { font-size:18px; }
    .empty p { color:var(--muted); margin:8px auto 0; max-width:540px; }
    footer { margin-top:44px; padding-top:18px; border-top:1px solid var(--line); color:var(--muted); font-size:12px; display:flex; flex-wrap:wrap; gap:8px 22px; }
    footer span { white-space:nowrap; }
  </style>
</head>
<body>
  <main>
    <header>
      <div class="eyebrow"><span class="dot"></span>Sculta · Nix · OpenCode</div>
      <h1>3D Workspace</h1>
      <p class="lede">Agent-friendly 3D modeling projects. Each project lives in
      <code>projects/&lt;name&gt;/</code> with its source, metadata, exports, and preview.</p>
    </header>
    <section class="grid">
      ${projects.length ? cards : empty}
    </section>
    <footer>
      <span>New project: <code>npm run new -- my-part</code></span>
      <span>Build: <code>npm run build -- my-part</code></span>
      <span>Print check: <code>npm run print -- my-part</code></span>
      <span>Host: <code>npm run tunnel</code></span>
    </footer>
  </main>
</body>
</html>`;
};

const server = createServer((req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    let pathname = decodeURIComponent(url.pathname);

    if (pathname === "/" || pathname === "/index.html") {
      const html = landingPage();
      res.writeHead(200, {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
      });
      res.end(html);
      return;
    }

    if (pathname === "/api/projects") {
      res.writeHead(200, {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "access-control-allow-origin": "*",
      });
      res.end(JSON.stringify(getProjects()));
      return;
    }

    if (pathname.endsWith("/")) pathname += "index.html";

    const filePath = normalize(join(root, pathname));
    if (filePath !== root && !filePath.startsWith(root + sep)) {
      res.writeHead(403).end("Forbidden");
      return;
    }

    if (!existsSync(filePath) || !statSync(filePath).isFile()) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end(`Not found: ${pathname}\n\nRun "npm run build -- <project>" first?`);
      return;
    }

    res.writeHead(200, {
      "content-type": mime[extname(filePath).toLowerCase()] ?? "application/octet-stream",
      "cache-control": "no-store",
      "access-control-allow-origin": "*",
    });
    createReadStream(filePath).pipe(res);
  } catch (err) {
    res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
    res.end(`Server error: ${err?.message ?? err}`);
  }
});

server.listen(port, host, () => {
  const projects = getProjects();
  console.log(`\n  Workspace:  http://localhost:${port}/`);
  console.log(`  Projects:   ${projects.length}`);
  for (const project of projects) {
    console.log(`    ${project.name.padEnd(20)} http://localhost:${port}/viewer/?project=${encodeURIComponent(project.name)}`);
  }
  console.log(`\n  Press Ctrl+C to stop.\n`);
});
