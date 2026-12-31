import { existsSync } from "node:fs";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { createMongoStore } from "../infrastructure/database/mongo-store.js";
import {
  createBackup,
  restoreBackup,
} from "../infrastructure/database/backup.js";
if (existsSync(".env")) process.loadEnvFile(".env");
async function main() {
  if (process.env.APP_MODE !== "mongo")
    throw new Error(
      "Backup and restore require explicitly configured MongoDB mode.",
    );
  const action = process.argv[2];
  const file = process.argv[3];
  const database = process.env.MONGODB_DATABASE ?? "";
  if (!["backup", "restore"].includes(action))
    throw new Error("Choose backup or restore.");
  if (action === "restore" && !database.endsWith("_restore"))
    throw new Error(
      "Restore only targets an empty database ending in _restore.",
    );
  const store = await createMongoStore(
    process.env.MONGODB_URI ?? "",
    database,
    action === "restore",
  );
  try {
    if (action === "backup") {
      const output = resolve(file ?? `backups/inventory-${Date.now()}.json`);
      if (!output.endsWith(".json"))
        throw new Error("Use a .json backup file.");
      await mkdir(dirname(output), { recursive: true });
      await writeFile(output, JSON.stringify(await createBackup(store)), {
        flag: "wx",
        mode: 0o600,
      });
      console.info("Private backup saved:", output);
    } else {
      if (!file) throw new Error("Supply the backup JSON file path.");
      const result = await restoreBackup(
        store,
        JSON.parse(await readFile(resolve(file), "utf8")),
      );
      console.info("Restore completed:", result.counts);
    }
  } finally {
    await store.close();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
