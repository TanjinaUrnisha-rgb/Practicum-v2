import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(
  new URL("../backend/package.json", import.meta.url),
);
const { MongoClient } = require("mongodb");
const port = 27130;
const host = `127.0.0.1:${port}`;
const folder = join(root, ".local-mongodb");
async function connect() {
  const client = new MongoClient(`mongodb://${host}/?directConnection=true`, {
    serverSelectionTimeoutMS: 500,
  });
  try {
    await client.connect();
    return client;
  } catch {
    await client.close();
    return null;
  }
}
let client = await connect();
if (process.argv.includes("--stop")) {
  if (!client) {
    console.log("The dedicated inventory database is not running.");
    process.exit(0);
  }
  try {
    const hello = await client.db("admin").command({ hello: 1 });
    if (hello.setName !== "inventory")
      throw new Error("Refusing to stop an unrecognized MongoDB instance.");
    try {
      await client.db("admin").command({ shutdown: 1, force: false });
    } catch (error) {
      if (
        error.codeName !== "ShutdownInProgress" &&
        !String(error.message).includes("closed")
      )
        throw error;
    }
    console.log("Dedicated inventory MongoDB stopped.");
  } finally {
    await client.close();
  }
} else {
  if (client) {
    const hello = await client.db("admin").command({ hello: 1 });
    await client.close();
    if (hello.setName !== "inventory")
      throw new Error(
        "Port 27130 belongs to another MongoDB instance. No changes were made.",
      );
    console.log("Dedicated inventory replica set is already running.");
    process.exit(0);
  }
  const executable =
    process.env.MONGOD_PATH ??
    join(
      process.env.LOCALAPPDATA ?? "",
      "InventoryTools",
      "mongodb-8.0.10",
      "mongod.exe",
    );
  if (!existsSync(executable))
    throw new Error("Set MONGOD_PATH to your installed mongod executable.");
  await mkdir(folder, { recursive: true });
  const child = spawn(
    executable,
    [
      "--dbpath",
      folder,
      "--port",
      String(port),
      "--bind_ip",
      "127.0.0.1",
      "--replSet",
      "inventory",
      "--wiredTigerCacheSizeGB",
      "0.25",
      "--logpath",
      join(folder, "mongod.log"),
      "--setParameter",
      "diagnosticDataCollectionEnabled=false",
    ],
    { detached: true, stdio: "ignore", windowsHide: true },
  );
  child.unref();
  for (let i = 0; i < 100; i++) {
    client = await connect();
    if (client) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  if (!client)
    throw new Error("Database did not start. Read .local-mongodb/mongod.log.");
  try {
    try {
      await client.db("admin").command({
        replSetInitiate: { _id: "inventory", members: [{ _id: 0, host }] },
      });
    } catch (error) {
      if (error.codeName !== "AlreadyInitialized") throw error;
    }
    let ready = false;
    for (let i = 0; i < 100; i++) {
      const hello = await client.db("admin").command({ hello: 1 });
      if (hello.isWritablePrimary && hello.setName === "inventory") {
        ready = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    if (!ready) throw new Error("Replica set did not become primary.");
    await writeFile(
      join(folder, "runtime.json"),
      JSON.stringify({
        pid: child.pid,
        port,
        replicaSet: "inventory",
        dataDirectory: folder,
      }),
    );
    console.log(
      "Dedicated local inventory replica set ready on 127.0.0.1:27130. Existing services and source databases are unchanged.",
    );
  } finally {
    await client.close();
  }
}
