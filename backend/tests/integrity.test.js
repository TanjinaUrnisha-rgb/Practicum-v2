import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { fixture } from "./helpers.js";
import {
  createBackup,
  restoreBackup,
} from "../src/infrastructure/database/backup.js";
import { createMemoryStore } from "../src/infrastructure/database/memory-store.js";
describe("receiving, correction, valuation and recovery integrity", () => {
  it("closes a confirmed purchase with a newly recorded reason", async () => {
    const f = await fixture();
    let po = await f.save({
      kind: "purchase-order",
      partyId: f.supplier.id,
      lines: [{ productId: f.product.id, quantity: 3, unitPriceMinor: 100 }],
    });
    po = await f.action(po, "confirm");
    const closed = await f.documents.action(
      f.admin,
      randomUUID(),
      po.id,
      "close",
      po.revision,
      "Supplier discontinued the item",
    );
    expect(closed.status).toBe("closed");
    expect(closed.reason).toBe("Supplier discontinued the item");
    expect((await f.stock())?.stockQuantity).toBe(0);
  });
  it("rolls back the first reservation when a later line is unavailable", async () => {
    const f = await fixture();
    await f.open(5);
    const other = await f.masters.product(f.admin, randomUUID(), {
      name: "Unavailable",
      sku: "EMPTY",
      salePriceMinor: 100,
    });
    const sale = await f.save({
      kind: "sales-order",
      lines: [
        { productId: f.product.id, quantity: 2 },
        { productId: other.id, quantity: 1 },
      ],
    });
    await expect(f.action(sale, "issue")).rejects.toThrow(/Insufficient/);
    expect((await f.stock())?.stockQuantity).toBe(5);
    expect((await f.stock())?.reservedQuantity).toBe(0);
    expect(await f.store.transaction((tx) => tx.list("invoices"))).toHaveLength(
      0,
    );
  });
  it("reports net return-adjusted margin and signed cash movements", async () => {
    const f = await fixture();
    await f.open(5, 100);
    let sale = await f.save({
      kind: "sales-order",
      lines: [{ productId: f.product.id, quantity: 2 }],
    });
    sale = await f.action(sale, "issue");
    const payment = await f.save({
      kind: "settlement",
      sourceId: sale.id,
      amountMinor: 400,
      direction: "incoming",
      method: "cash",
    });
    await f.action(payment, "post");
    for (const disposition of ["restock", "discard"]) {
      const ret = await f.save({
        kind: "customer-return",
        sourceId: sale.id,
        sourceLineId: sale.lines[0].id,
        notes: "Return",
        disposition,
        lines: [{ productId: f.product.id, quantity: 1 }],
      });
      await f.action(ret, "post");
    }
    const report = await f.reports.report(f.admin, "sales");
    expect(report[0]).toMatchObject({
      totalMinor: 400,
      creditMinor: 400,
      netRevenueMinor: 0,
      netCostMinor: 100,
      netMarginMinor: -100,
    });
    const refund = await f.save({
      kind: "settlement",
      sourceId: sale.id,
      amountMinor: 400,
      direction: "outgoing",
      method: "cash",
    });
    await f.action(refund, "post");
    const payments = await f.reports.report(f.admin, "payments");
    expect(payments.reduce((s, r) => s + Number(r.totalMinor), 0)).toBe(0);
  });
  it("blocks competing receipts from receiving more than ordered", async () => {
    const f = await fixture();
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
    const results = await Promise.allSettled([
      f.action(a, "post"),
      f.action(b, "post"),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await f.stock())?.stockQuantity).toBe(4);
  });
  it("apportions all original cost across partial returns without a rounding remainder", async () => {
    const f = await fixture();
    await f.open(3, 101);
    let sale = await f.save({
      kind: "sales-order",
      lines: [{ productId: f.product.id, quantity: 3 }],
    });
    sale = await f.action(sale, "issue");
    for (let i = 0; i < 3; i++) {
      const r = await f.save({
        kind: "customer-return",
        sourceId: sale.id,
        sourceLineId: sale.lines[0].id,
        notes: "Partial return",
        disposition: "restock",
        lines: [{ productId: f.product.id, quantity: 1 }],
      });
      await f.action(r, "post");
    }
    expect((await f.stock())?.stockValueMinor).toBe(303);
  });
  it("reverses an isolated receipt with linked compensation and reopens its purchase quantity", async () => {
    const f = await fixture();
    let po = await f.save({
      kind: "purchase-order",
      partyId: f.supplier.id,
      lines: [{ productId: f.product.id, quantity: 3, unitPriceMinor: 100 }],
    });
    po = await f.action(po, "confirm");
    let receipt = await f.save({
      kind: "goods-receipt",
      sourceId: po.id,
      lines: [{ productId: f.product.id, quantity: 3 }],
    });
    receipt = await f.action(receipt, "post");
    const reversed = await f.action(receipt, "reverse");
    expect(reversed.status).toBe("reversed");
    expect((await f.stock())?.stockQuantity).toBe(0);
    const source = await f.store.transaction((tx) =>
      tx.get("documents", po.id),
    );
    expect(source?.status).toBe("confirmed");
    const ws = await f.reports.workspace(f.admin);
    expect(ws.reconciliation[0].quantityDifference).toBe(0);
    expect(ws.reconciliation[0].valueDifferenceMinor).toBe(0);
  });
  it("prevents reversal of a posting followed by a later stock movement", async () => {
    const f = await fixture();
    const opening = await f.open(5);
    let sale = await f.save({
      kind: "sales-order",
      lines: [{ productId: f.product.id, quantity: 1 }],
    });
    await f.action(sale, "issue");
    await expect(f.action(opening, "reverse")).rejects.toThrow(
      /Later stock activity/,
    );
  });
  it("imports opening stock atomically once and identifies duplicate/unknown SKUs in preview", async () => {
    const f = await fixture();
    const rows = [{ sku: f.product.sku, quantity: 7, unitCostMinor: 115 }],
      key = randomUUID();
    const a = await f.openingImport.importOpening(f.admin, key, rows),
      b = await f.openingImport.importOpening(f.admin, key, rows);
    expect(a.id).toBe(b.id);
    expect((await f.stock())?.stockValueMinor).toBe(805);
    const preview = await f.openingImport.previewOpening([
      { sku: "UNKNOWN", quantity: 1, unitCostMinor: 10 },
      ...rows,
    ]);
    expect(preview[0].errors).toContain("SKU not found");
    expect(preview[1].errors).toContain("SKU already has stock activity");
  });
  it("restores a consistent backup into an empty store and refuses a populated target", async () => {
    const f = await fixture();
    await f.open(8);
    const backup = await createBackup(f.store),
      target = createMemoryStore();
    const result = await restoreBackup(target, backup);
    expect(result.restored).toBe(true);
    expect(
      (await target.transaction((tx) => tx.get("products", f.product.id)))
        ?.stockQuantity,
    ).toBe(8);
    expect(
      (await target.transaction((tx) => tx.get("users", f.admin.id)))
        ?.credentialVersion,
    ).not.toBe(f.admin.credentialVersion);
    await expect(restoreBackup(target, backup)).rejects.toThrow(/empty/);
  });
  it("rejects a tampered backup with a ledger mismatch", async () => {
    const f = await fixture();
    await f.open(4);
    const backup = await createBackup(f.store);
    backup.records.products[0].stockQuantity = 1000;
    await expect(restoreBackup(createMemoryStore(), backup)).rejects.toThrow(
      /reconcile/,
    );
  });
  it("uses local business-day boundaries for movement reports", async () => {
    const f = await fixture();
    await f.open(4);
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Dhaka",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const rows = await f.reports.report(f.admin, "movements", {
      from: today,
      to: today,
    });
    expect(rows).toHaveLength(1);
  });
  it("values only the selected product through the end of the local reporting date", async () => {
    const f = await fixture();
    await f.masters.product(f.admin, randomUUID(), {
      name: "Another product",
      sku: "SKU-2",
      salePriceMinor: 100,
    });
    await f.open(4, 100);
    const sale = await f.save({
      kind: "sales-order",
      lines: [{ productId: f.product.id, quantity: 1 }],
    });
    await f.action(sale, "issue");
    await f.store.transaction(async (tx) => {
      for (const movement of await tx.list("movements")) {
        const postedAt =
          movement.sourceId === sale.id
            ? "2026-03-01T18:00:00.000Z"
            : "2026-03-01T17:59:59.999Z";
        await tx.put("movements", { ...movement, postedAt });
      }
    });
    const asOf = await f.reports.report(f.admin, "valuation", {
      from: "2026-03-02",
      to: "2026-03-01",
      productId: f.product.id,
    });
    const current = await f.reports.report(f.admin, "stock", {
      productId: f.product.id,
    });
    expect(asOf).toMatchObject([
      { sku: f.product.sku, quantity: 4, reserved: null, valueMinor: 400 },
    ]);
    expect(current).toMatchObject([
      { sku: f.product.sku, quantity: 3, reserved: 0, valueMinor: 300 },
    ]);
  });
});
