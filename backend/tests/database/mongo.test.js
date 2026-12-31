import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { randomBytes, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { createMongoStore } from "../../src/infrastructure/database/mongo-store.js";
import { createDocuments } from "../../src/modules/documents/documents.service.js";
import { createReports } from "../../src/modules/reports/reports.service.js";
import { passwordService } from "../../src/modules/auth/password.service.js";
import {
  createBackup,
  restoreBackup,
} from "../../src/infrastructure/database/backup.js";
import { fixture } from "../helpers.js";
const uri = process.env.TEST_MONGODB_URI;
const database = () =>
  `inventory_acceptance_${randomBytes(8).toString("hex")}_test`;
describe.skipIf(!uri)(
  "dedicated MongoDB transaction and restart acceptance",
  () => {
    let f, store, name;
    const open = [];
    beforeEach(async () => {
      name = database();
      store = await createMongoStore(uri, name, true);
      open.push(store);
      f = await fixture(store);
    });
    afterEach(async () => {
      for (const s of open.splice(0)) await s.close();
    });
    it("persists retry keys and stock movements after closing/reopening the database connection", async () => {
      const doc = await f.save({
        kind: "adjustment",
        adjustmentType: "opening",
        notes: "Opening",
        lines: [{ productId: f.product.id, quantity: 5, unitPriceMinor: 100 }],
      });
      const key = randomUUID();
      const original = await f.documents.action(
        f.admin,
        key,
        doc.id,
        "post",
        doc.revision,
      );
      await store.close();
      const reopened = await createMongoStore(uri, name);
      open.push(reopened);
      const duplicate = await createDocuments(reopened).action(
        f.admin,
        key,
        doc.id,
        "post",
        doc.revision,
      );
      expect(duplicate).toEqual(original);
      expect(
        (await reopened.transaction((tx) => tx.get("products", f.product.id)))
          ?.stockQuantity,
      ).toBe(5);
      expect(
        await reopened.transaction((tx) => tx.list("movements")),
      ).toHaveLength(1);
    });
    it("allows one concurrent last-unit sale and rolls the loser back", async () => {
      await f.open(1);
      const a = await f.save({
          kind: "sales-order",
          lines: [{ productId: f.product.id, quantity: 1 }],
        }),
        b = await f.save({
          kind: "sales-order",
          lines: [{ productId: f.product.id, quantity: 1 }],
        });
      const result = await Promise.allSettled([
        f.action(a, "issue"),
        f.action(b, "issue"),
      ]);
      expect(result.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect((await f.stock())?.stockQuantity).toBe(0);
      expect((await f.stock())?.reservedQuantity).toBe(0);
      expect(await store.transaction((tx) => tx.list("invoices"))).toHaveLength(
        1,
      );
    });
    it("coalesces simultaneous same-key first-time posting", async () => {
      const d = await f.save({
        kind: "adjustment",
        adjustmentType: "opening",
        notes: "Opening",
        lines: [{ productId: f.product.id, quantity: 5, unitPriceMinor: 100 }],
      });
      const key = randomUUID();
      const results = await Promise.all([
        f.documents.action(f.admin, key, d.id, "post", d.revision),
        f.documents.action(f.admin, key, d.id, "post", d.revision),
      ]);
      expect(results[0]).toEqual(results[1]);
      expect((await f.stock())?.stockQuantity).toBe(5);
      expect(
        await store.transaction((tx) => tx.list("movements")),
      ).toHaveLength(1);
    });
    it("rolls stock, reservation, movement, request and invoice effects back on a late write failure", async () => {
      await f.open(5);
      const sale = await f.save({
        kind: "sales-order",
        lines: [{ productId: f.product.id, quantity: 2 }],
      });
      const broken = {
        mode: store.mode,
        requestSecret: store.requestSecret,
        close: () => store.close(),
        transaction: (work) =>
          store.transaction((tx) =>
            work({
              ...tx,
              put: async (table, record) => {
                if (table === "invoices")
                  throw new Error("Injected invoice persistence failure");
                await tx.put(table, record);
              },
            }),
          ),
      };
      await expect(
        createDocuments(broken).action(
          f.admin,
          randomUUID(),
          sale.id,
          "issue",
          sale.revision,
        ),
      ).rejects.toThrow(/Injected/);
      expect((await f.stock())?.stockQuantity).toBe(5);
      expect((await f.stock())?.reservedQuantity).toBe(0);
      expect(await store.transaction((tx) => tx.list("invoices"))).toHaveLength(
        0,
      );
      expect(
        await store.transaction((tx) => tx.list("movements")),
      ).toHaveLength(1);
      expect(
        (await store.transaction((tx) => tx.get("documents", sale.id)))?.status,
      ).toBe("draft");
    });
    it("protects cumulative receipts under concurrent transactions", async () => {
      let po = await f.save({
        kind: "purchase-order",
        partyId: f.supplier.id,
        lines: [{ productId: f.product.id, quantity: 5, unitPriceMinor: 100 }],
      });
      po = await f.action(po, "confirm");
      const a = await f.save({
          kind: "goods-receipt",
          sourceId: po.id,
          lines: [{ productId: f.product.id, quantity: 4 }],
        }),
        b = await f.save({
          kind: "goods-receipt",
          sourceId: po.id,
          lines: [{ productId: f.product.id, quantity: 4 }],
        });
      const result = await Promise.allSettled([
        f.action(a, "post"),
        f.action(b, "post"),
      ]);
      expect(result.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect((await f.stock())?.stockQuantity).toBe(4);
    });
    it("protects return limits and restores original issued cost", async () => {
      await f.open(2, 115);
      let sale = await f.save({
        kind: "sales-order",
        lines: [{ productId: f.product.id, quantity: 2 }],
      });
      sale = await f.action(sale, "issue");
      const make = () =>
        f.save({
          kind: "customer-return",
          sourceId: sale.id,
          sourceLineId: sale.lines[0].id,
          notes: "Return",
          disposition: "restock",
          lines: [{ productId: f.product.id, quantity: 2 }],
        });
      const a = await make(),
        b = await make();
      const result = await Promise.allSettled([
        f.action(a, "post"),
        f.action(b, "post"),
      ]);
      expect(result.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect((await f.stock())?.stockValueMinor).toBe(230);
    });
    it("restores database records and image bytes into a separate empty database", async () => {
      await f.open(7);
      await store.transaction((tx) =>
        tx.put("images", {
          id: randomBytes(12).toString("hex"),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          revision: 0,
          productId: f.product.id,
          mime: "image/webp",
          alt: "Test",
          bytes: Buffer.from("test image fixture").toString("base64"),
        }),
      );
      const backup = await createBackup(store),
        target = await createMongoStore(uri, database(), true);
      open.push(target);
      await restoreBackup(target, backup);
      expect(
        (await target.transaction((tx) => tx.get("products", f.product.id)))
          ?.stockQuantity,
      ).toBe(7);
      expect(
        (await target.transaction((tx) => tx.list("images")))[0].bytes,
      ).toBe(backup.records.images[0].bytes);
      expect(
        (
          await createReports(target).workspace({
            ...f.admin,
            credentialVersion: (
              await target.transaction((tx) => tx.get("users", f.admin.id))
            ).credentialVersion,
          })
        ).reconciliation[0].valueDifferenceMinor,
      ).toBe(0);
    });
    it("reads invoices and authenticated sessions after the API process is stopped and restarted", async () => {
      const password = "PersistedTest2026!",
        passwordHash = await passwordService.hash(password);
      await store.transaction((tx) =>
        tx.put("users", { ...f.admin, passwordHash }),
      );
      await f.open(5);
      let sale = await f.save({
        kind: "sales-order",
        lines: [{ productId: f.product.id, quantity: 2 }],
      });
      sale = await f.action(sale, "issue");
      let child;
      const start = async () => {
        child = spawn(process.execPath, [resolve("src/server.js")], {
          cwd: process.cwd(),
          stdio: "ignore",
          windowsHide: true,
          env: {
            ...process.env,
            APP_MODE: "mongo",
            MONGODB_URI: uri,
            MONGODB_DATABASE: name,
            PORT: "4117",
          },
        });
        for (let i = 0; i < 100; i++) {
          try {
            if ((await fetch("http://127.0.0.1:4117/health")).ok) return;
          } catch {}
          await new Promise((r) => setTimeout(r, 100));
        }
        throw new Error("Acceptance API did not start.");
      };
      const stop = async () => {
        if (!child) return;
        const current = child;
        child = undefined;
        if (current.exitCode !== null || current.signalCode !== null) return;
        await new Promise((resolve) => {
          current.once("exit", () => resolve());
          current.kill();
        });
      };
      try {
        await start();
        const signed = await fetch("http://127.0.0.1:4117/api/v1/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: f.admin.email, password }),
        });
        expect(signed.status).toBe(200);
        const token = (await signed.json()).data.accessToken;
        await stop();
        await start();
        const response = await fetch("http://127.0.0.1:4117/api/v1/workspace", {
          headers: { Authorization: "Bearer " + token },
        });
        expect(response.status).toBe(200);
        const data = (await response.json()).data;
        expect(data.invoices[0].saleId).toBe(sale.id);
        expect(data.products[0].stockQuantity).toBe(3);
      } finally {
        await stop();
      }
    }, 30000);
  },
);
