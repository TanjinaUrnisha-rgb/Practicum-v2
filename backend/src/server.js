import { existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { createApp } from "./app/create-app.js";
import { createMemoryStore } from "./infrastructure/database/memory-store.js";
import { createMongoStore } from "./infrastructure/database/mongo-store.js";
import { seedDemo } from "./app/seed.js";
if (existsSync(".env")) process.loadEnvFile(".env");
async function main() {
  const mode = process.env.APP_MODE ?? "deferred";
  if (!["deferred", "demo", "mongo"].includes(mode))
    throw new Error("APP_MODE must be deferred, demo or mongo.");
  let store;
  let key = randomBytes(32);
  if (mode === "demo") {
    store = createMemoryStore();
    await seedDemo(store);
    console.info(
      "LABELLED SAMPLE DEMO: temporary memory data resets when the API restarts.",
    );
  }
  if (mode === "mongo") {
    key = Buffer.from(process.env.AUTH_JWT_SECRET_KEY ?? "", "base64url");
    if (key.length !== 32)
      throw new Error("Configure a 32-byte AUTH_JWT_SECRET_KEY.");
    store = await createMongoStore(
      process.env.MONGODB_URI ?? "",
      process.env.MONGODB_DATABASE ?? "inventory_management",
    );
  }
  const host = process.env.HOST ?? "127.0.0.1";
  const port = Number(process.env.PORT ?? 4100);
  const server = createApp(
    store,
    key,
    process.env.APP_ORIGIN ?? "http://127.0.0.1:5174",
  ).listen(port, host, () =>
    console.info(`Stockroom API http://${host}:${port} (${mode})`),
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () => {
      server.close(() => {
        store?.close().finally(() => process.exit(0));
        if (!store) process.exit(0);
      });
      setTimeout(() => process.exit(1), 10000).unref();
    });
}
main().catch((e) => {
  console.error("Startup failed:", e.message);
  process.exitCode = 1;
});
