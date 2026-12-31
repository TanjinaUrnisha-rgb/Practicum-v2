import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createMongoStore } from "../infrastructure/database/mongo-store.js";
import { seedSettings } from "../app/seed.js";
import { base } from "../shared/values.js";
import { passwordService } from "../modules/auth/password.service.js";
if (existsSync(".env")) process.loadEnvFile(".env");
async function main() {
  if (process.env.APP_MODE !== "mongo")
    throw new Error(
      "Set APP_MODE=mongo with a dedicated replica-set database before explicit setup.",
    );
  const store = await createMongoStore(
    process.env.MONGODB_URI ?? "",
    process.env.MONGODB_DATABASE ?? "inventory_management",
    true,
  );
  try {
    await seedSettings(store);
    if (process.argv[2] === "admin") {
      const email = process.env.INVENTORY_ADMIN_EMAIL?.trim().toLowerCase();
      const password = process.env.INVENTORY_ADMIN_PASSWORD;
      if (!email || !password)
        throw new Error(
          "Set INVENTORY_ADMIN_EMAIL and INVENTORY_ADMIN_PASSWORD privately.",
        );
      const hash = await passwordService.hash(password);
      await store.transaction(async (tx) => {
        if ((await tx.list("users")).some((u) => u.email === email))
          throw new Error(
            "Account exists; use the staff interface to change it.",
          );
        await tx.put("users", {
          ...base(),
          name: process.env.INVENTORY_ADMIN_NAME ?? "Administrator",
          email,
          role: "admin",
          status: "active",
          passwordHash: hash,
          credentialVersion: randomUUID(),
        });
      });
      console.info("Administrator provisioned.");
    } else
      console.info(
        "Inventory collections/indexes and business settings initialized.",
      );
  } finally {
    await store.close();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
