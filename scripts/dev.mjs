import { spawn } from "node:child_process";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const children = [];
const apiPort = Number(process.env.PORT ?? 4100);
const frontendPort = Number(process.env.FRONTEND_PORT ?? 5174);
let stopping = false;

function stopServers() {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (!child.pid || child.exitCode !== null || child.signalCode !== null)
      continue;
    // Watch mode owns a backend child process as well as the watcher itself.
    if (process.platform === "win32") {
      spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true,
      });
    } else child.kill();
  }
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, stopServers);
}

function startServer(args, folder, env) {
  const child = spawn(process.execPath, args, {
    cwd: join(root, folder),
    stdio: "inherit",
    env: { ...process.env, ...env },
    windowsHide: true,
  });
  children.push(child);
  child.on("error", (error) => {
    console.error(`Could not start ${folder}: ${error.message}`);
    process.exitCode = 1;
    stopServers();
  });
  child.on("exit", (code) => {
    if (stopping) return;
    process.exitCode = code ?? 1;
    stopServers();
  });
  return child;
}

async function waitForApi(api) {
  const healthUrl = `http://127.0.0.1:${apiPort}/health`;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (stopping || api.exitCode !== null) return false;
    try {
      const health = await fetch(healthUrl, {
        signal: AbortSignal.timeout(500),
      });
      if (health.ok) return true;
    } catch {
      // Retry while the backend is starting.
    }
    await delay(100);
  }
  return false;
}

const api = startServer(["--watch", "src/server.js"], "backend", {
  APP_ORIGIN: process.env.APP_ORIGIN ?? `http://127.0.0.1:${frontendPort}`,
  ...(process.argv.includes("--demo") ? { APP_MODE: "demo" } : {}),
});
if (await waitForApi(api)) {
  startServer(["node_modules/vite/bin/vite.js"], "frontend", {
    API_INTERNAL_ORIGIN:
      process.env.API_INTERNAL_ORIGIN ?? `http://127.0.0.1:${apiPort}`,
  });
} else if (!stopping) {
  console.error("The API did not start. Check its startup message.");
  stopServers();
  process.exitCode = 1;
}
