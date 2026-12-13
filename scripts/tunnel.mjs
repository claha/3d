#!/usr/bin/env node
// Starts the workspace server if needed, then exposes it with a Cloudflare
// Quick Tunnel (trycloudflare.com). No account, DNS record, or firewall change.
//
//   npm run tunnel            # -> https://<random>.trycloudflare.com/
//   PORT=9000 npm run tunnel

import { spawn } from "node:child_process";

const port = Number(process.env.PORT ?? 8123);
const target = `http://localhost:${port}`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isUp = async () => {
  try {
    const res = await fetch(`${target}/api/projects`, {
      signal: AbortSignal.timeout(1500),
    });
    return res.ok;
  } catch {
    return false;
  }
};

const firstProject = async () => {
  try {
    const projects = await fetch(`${target}/api/projects`, {
      signal: AbortSignal.timeout(2000),
    }).then((res) => res.json());
    return Array.isArray(projects) && projects.length ? projects[0].name : null;
  } catch {
    return null;
  }
};

let server = null;
let cloudflared = null;
let shuttingDown = false;

const shutdown = async (code = 0) => {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of [cloudflared, server]) {
    if (child && child.exitCode === null) child.kill("SIGTERM");
  }
  await sleep(150);
  process.exit(code);
};

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

if (await isUp()) {
  console.log(`Workspace already running at ${target}/`);
} else {
  console.log(`Starting workspace server on port ${port}…`);
  server = spawn(process.execPath, ["scripts/serve.mjs"], {
    cwd: new URL("..", import.meta.url),
    env: { ...process.env, PORT: String(port) },
    stdio: ["ignore", "inherit", "inherit"],
  });

  for (let i = 0; i < 40; i += 1) {
    await sleep(250);
    if (await isUp()) break;
    if (server.exitCode !== null) {
      console.error("Server failed to start. Is the port already in use? Try PORT=9000 npm run tunnel");
      process.exit(1);
    }
  }

  if (!(await isUp())) {
    console.error("Workspace server did not come up in time.");
    await shutdown(1);
  }
  console.log(`Workspace ready at ${target}/`);
}

const project = await firstProject();

console.log("Opening Cloudflare Quick Tunnel (no account needed)…\n");

cloudflared = spawn(
  "cloudflared",
  ["tunnel", "--url", target, "--no-autoupdate"],
  { stdio: ["ignore", "pipe", "pipe"] }
);

let announced = false;

const handleLine = (line) => {
  const match = line.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
  if (match && !announced) {
    announced = true;
    const url = match[0];
    console.log("\n" + "=".repeat(64));
    console.log("  Public URL:   " + url + "/");
    if (project) {
      console.log("  Viewer:       " + url + "/viewer/?project=" + encodeURIComponent(project));
    }
    console.log("=".repeat(64) + "\n");
    console.log("Keep this process running. Press Ctrl+C to close the tunnel.\n");
    console.log("This URL is public and temporary — anyone with the link can open it.\n");
  }
};

const relay = (stream, output) => {
  let buffer = "";
  stream.on("data", (chunk) => {
    output.write(chunk);
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";
    for (const line of lines) handleLine(line);
  });
};

relay(cloudflared.stderr, process.stderr);
relay(cloudflared.stdout, process.stdout);

cloudflared.on("error", (err) => {
  console.error(`Could not launch cloudflared: ${err.message}`);
  console.error('Run "nix develop" first (or "nix run .#tunnel"), so cloudflared is on PATH.');
  shutdown(1);
});

cloudflared.on("exit", (code) => {
  console.error(`\ncloudflared exited (code ${code ?? "signal"}).`);
  shutdown(code ?? 1);
});
