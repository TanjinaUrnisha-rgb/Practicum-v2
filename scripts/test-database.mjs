import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import {
  copyFile,
  mkdir,
  mkdtemp,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import { createServer } from "node:net";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(
  new URL("../backend/package.json", import.meta.url),
);
const { MongoClient } = require("mongodb");
const address = "127.0.0.1";
const port = 27129;
const host = `${address}:${port}`;
const executable =
  process.env.MONGOD_PATH ??
  join(
    process.env.LOCALAPPDATA ?? "",
    "InventoryTools",
    "mongodb-8.0.10",
    "mongod.exe",
  );
const failureDir = join(root, "artifacts", "mongo-test-failure");
const prefix = "stockroom-mongo-test-";

async function checkPort() {
  const probe = createServer();
  await new Promise((resolve, reject) => {
    probe.once("error", () =>
      reject(
        new Error(
          `Stockroom database test port ${port} is already in use or unavailable.`,
        ),
      ),
    );
    probe.listen(port, address, () => probe.close(resolve));
  });
}

function launch(command, args, options) {
  const child = spawn(command, args, options);
  const exited = new Promise((resolve) => {
    child.once("error", (error) => resolve({ error }));
    child.once("exit", (code, signal) => resolve({ code, signal }));
  });
  return { child, exited };
}

async function connectToOwnedDaemon(pid, isRunning) {
  for (let attempt = 0; attempt < 100 && isRunning(); attempt++) {
    const candidate = new MongoClient(
      `mongodb://${host}/?directConnection=true`,
      {
        serverSelectionTimeoutMS: 300,
      },
    );
    try {
      const status = await candidate.db("admin").command({ serverStatus: 1 });
      if (status.pid === pid) return candidate;
    } catch {
      // The daemon may still be starting.
    }
    await candidate.close();
    await delay(250);
  }
  return null;
}

async function waitForPrimary(client, replica, isRunning) {
  for (let attempt = 0; attempt < 100 && isRunning(); attempt++) {
    const hello = await client.db("admin").command({ hello: 1 });
    if (hello.isWritablePrimary && hello.setName === replica) return true;
    await delay(250);
  }
  return false;
}

async function main() {
  let folder;
  let log;
  let temporaryRoot;
  let daemon;
  let tests;
  let client;
  let failure;
  let daemonExit;
  const replica = "stockroom_" + randomBytes(8).toString("hex");
  const daemonIsRunning = () => !daemonExit && !failure;
  const shutdown = () => {
    failure ??= new Error("Database acceptance interrupted.");
    tests?.child.kill();
    daemon?.child.kill();
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
  try {
    if (!existsSync(executable))
      throw new Error("Set MONGOD_PATH to a local mongod executable.");
    await checkPort();
    temporaryRoot = await realpath(tmpdir());
    folder = await mkdtemp(join(temporaryRoot, prefix));
    log = join(folder, "mongod.log");
    daemon = launch(
      executable,
      [
        "--dbpath",
        folder,
        "--port",
        String(port),
        "--bind_ip",
        address,
        "--replSet",
        replica,
        "--wiredTigerCacheSizeGB",
        "0.25",
        "--logpath",
        log,
        "--setParameter",
        "diagnosticDataCollectionEnabled=false",
      ],
      { stdio: "ignore", windowsHide: true },
    );
    daemon.exited.then((result) => {
      daemonExit = result;
    });

    // Confirm the admin connection belongs to the process opened for this run.
    client = await connectToOwnedDaemon(daemon.child.pid, daemonIsRunning);
    if (!client)
      throw (
        daemonExit?.error ??
        failure ??
        new Error("The owned test mongod did not become available.")
      );
    await client.db("admin").command({
      replSetInitiate: { _id: replica, members: [{ _id: 0, host }] },
    });
    const primary = await waitForPrimary(client, replica, daemonIsRunning);
    if (!primary)
      throw (
        failure ?? new Error("The test replica set did not elect a primary.")
      );
    console.log("Disposable MongoDB replica set ready.");
    tests = launch(
      process.execPath,
      [
        "node_modules/vitest/vitest.mjs",
        "run",
        "--config",
        "vitest.mongo.config.js",
      ],
      {
        cwd: join(root, "backend"),
        stdio: "inherit",
        windowsHide: true,
        env: {
          ...process.env,
          TEST_MONGODB_URI: "mongodb://" + host + "/?replicaSet=" + replica,
          AUTH_JWT_SECRET_KEY: randomBytes(32).toString("base64url"),
        },
      },
    );
    const result = await tests.exited;
    if (result.code !== 0)
      throw (
        result.error ??
        new Error(
          "MongoDB acceptance failed (" + (result.code ?? result.signal) + ").",
        )
      );
  } catch (error) {
    failure ??= error;
  } finally {
    if (client)
      await client.close().catch((error) => {
        failure ??= error;
      });
    if (daemon) {
      if (!daemonExit) daemon.child.kill();
      await daemon.exited;
    }
    try {
      if (failure) {
        await mkdir(failureDir, { recursive: true });
        const latestLog = join(failureDir, "mongod.log");
        if (log && existsSync(log)) await copyFile(log, latestLog);
        else await rm(latestLog, { force: true });
        await writeFile(
          join(failureDir, "summary.txt"),
          failure.message + "\n",
        );
      }
    } finally {
      if (folder) {
        const resolved = await realpath(folder);
        if (
          dirname(resolved) !== temporaryRoot ||
          !basename(resolved).startsWith(prefix)
        ) {
          throw new Error(
            "Refusing to remove an unexpected database test path.",
          );
        }
        await rm(resolved, {
          recursive: true,
          force: true,
          maxRetries: 5,
          retryDelay: 200,
        });
      }
      process.removeListener("SIGINT", shutdown);
      process.removeListener("SIGTERM", shutdown);
    }
  }
  if (failure) throw failure;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
