import { beforeAll, afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { randomBytes, randomUUID } from "node:crypto";
import { createApp } from "../src/app/create-app.js";
import { seedDemo } from "../src/app/seed.js";
import { createMemoryStore } from "../src/infrastructure/database/memory-store.js";
import {
  createBackup,
  restoreBackup,
} from "../src/infrastructure/database/backup.js";
import {
  passwordService,
  PasswordBusyError,
} from "../src/modules/auth/password.service.js";
import { createResourceLists } from "../src/modules/reports/resource-lists.js";
import { calculateInventoryChange } from "../src/modules/inventory/stock-rules.js";
import { fixture } from "./helpers.js";
describe("simplified service contracts", () => {
  const store = createMemoryStore();
  const app = createApp(store, randomBytes(32));
  beforeAll(() => seedDemo(store));
  afterEach(() => vi.restoreAllMocks());
  it("renews a valid session more than 50 times without consuming the login limit", async () => {
    const agent = request.agent(app);
    const signed = await agent
      .post("/api/v1/auth/login")
      .send({ email: "admin@stockroom.demo", password: "Stockroom2026!" });
    expect(signed.status).toBe(200);
    for (let count = 0; count < 55; count++) {
      expect((await agent.post("/api/v1/auth/refresh")).status).toBe(200);
    }
    const token = (await agent.post("/api/v1/auth/refresh")).body.data
      .accessToken;
    expect(
      (await agent.get("/api/v1/products").auth(token, { type: "bearer" }))
        .status,
    ).toBe(200);
  });
  it("still limits repeated sign-in attempts", async () => {
    const isolatedApp = createApp(store, randomBytes(32));
    for (let count = 0; count < 50; count++) {
      expect(
        (
          await request(isolatedApp)
            .post("/api/v1/auth/login")
            .send({ email: "admin@stockroom.demo", password: "wrong" })
        ).status,
      ).toBe(401);
    }
    expect(
      (
        await request(isolatedApp)
          .post("/api/v1/auth/login")
          .send({ email: "admin@stockroom.demo", password: "wrong" })
      ).status,
    ).toBe(429);
  });
  it("reports an unavailable password service as 503", async () => {
    vi.spyOn(passwordService, "verify").mockRejectedValueOnce(
      new PasswordBusyError(),
    );
    const result = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "admin@stockroom.demo", password: "Stockroom2026!" });
    expect(result.status).toBe(503);
    expect(result.body.error.code).toBe("PASSWORD_SERVICE_BUSY");
  });
  it("reads the products resource without loading other collections", async () => {
    const f = await fixture();
    const listed = [];
    const observed = {
      ...f.store,
      transaction: (work) =>
        f.store.transaction((tx) =>
          work(
            new Proxy(tx, {
              get(target, property) {
                if (property === "list")
                  return (table, filter) => {
                    listed.push(table);
                    return target.list(table, filter);
                  };
                return Reflect.get(target, property);
              },
            }),
          ),
        ),
    };
    const products = await createResourceLists(observed)(f.clerk, "products");
    expect(listed).toEqual(["products"]);
    expect(products).toHaveLength(1);
    expect(products[0]).not.toHaveProperty("stockValueMinor");
  });
  it("uses the same product rules for preview and commit", async () => {
    const f = await fixture();
    const invalidRows = [
      { name: "A".repeat(181), sku: "LONG", salePriceMinor: 100 },
      {
        name: "Missing supplier",
        sku: "MISSING",
        salePriceMinor: 100,
        preferredSupplierId: "123456789012345678901234",
      },
    ];
    const preview = await f.masters.previewImport(invalidRows);
    expect(preview.every((row) => row.errors.length > 0)).toBe(true);
    for (const row of invalidRows) {
      await expect(async () =>
        f.masters.importProducts(f.admin, randomUUID(), [row]),
      ).rejects.toThrow();
    }
    const duplicate = { name: "Same", sku: "SAME", salePriceMinor: 100 };
    const repeated = await f.masters.previewImport([duplicate, duplicate]);
    expect(repeated[1].errors).toContain("SKU is repeated in this file");
    await expect(
      f.masters.importProducts(f.admin, randomUUID(), [duplicate, duplicate]),
    ).rejects.toThrow();
    expect(
      await f.store.transaction((tx) =>
        tx.findOne("products", { sku: "SAME" }),
      ),
    ).toBeNull();
  });
  it("rejects fields from an unrelated document workflow", async () => {
    const f = await fixture();
    expect(() =>
      f.save({
        kind: "sales-order",
        amountMinor: 200,
        adjustmentType: "opening",
        lines: [{ productId: f.product.id, quantity: 1 }],
      }),
    ).toThrow();
    expect(
      await f.store.transaction((tx) => tx.list("documents")),
    ).toHaveLength(0);
  });
  it("keeps whole-unit and reserved-stock guards after simplifying signed stock changes", () => {
    expect(calculateInventoryChange(5, 2, -3)).toBe(2);
    expect(() => calculateInventoryChange(5, 2, -4)).toThrow();
    expect(() =>
      calculateInventoryChange(Number.MAX_SAFE_INTEGER, 0, 0.5),
    ).toThrow();
  });
  it("rejects missing record fields, malformed documents, and broken backup links atomically", async () => {
    const f = await fixture();
    await f.open();
    const backup = await createBackup(f.store);
    for (const corrupt of [
      (records) => {
        delete records.users[0].role;
      },
      (records) => {
        records.documents[0].lines = "invalid";
      },
      (records) => {
        records.products[0].categoryId = "missing";
      },
    ]) {
      const tampered = structuredClone(backup);
      corrupt(tampered.records);
      const target = createMemoryStore();
      await expect(restoreBackup(target, tampered)).rejects.toThrow();
      expect(await target.transaction((tx) => tx.list("users"))).toHaveLength(
        0,
      );
    }
  });
});
