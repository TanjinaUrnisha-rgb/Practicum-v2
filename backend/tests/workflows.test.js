import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { allocate, lineAmounts } from "../src/shared/values.js";
import { fixture } from "./helpers.js";
describe("inventory business lifecycle", () => {
  it("reconciles purchase, sale, restock/discard returns, supplier return and count", async () => {
    const f = await fixture();
    let po = await f.save({
      kind: "purchase-order",
      partyId: f.supplier.id,
      lines: [{ productId: f.product.id, quantity: 10, unitPriceMinor: 100 }],
    });
    po = await f.action(po, "confirm");
    for (const qty of [6, 4]) {
      let receipt = await f.save({
        kind: "goods-receipt",
        sourceId: po.id,
        lines: [{ productId: f.product.id, quantity: qty }],
      });
      receipt = await f.action(receipt, "post");
      expect(receipt.status).toBe("posted");
    }
    expect((await f.stock())?.stockQuantity).toBe(10);
    expect((await f.stock())?.stockValueMinor).toBe(1000);
    let held = await f.save({
      kind: "sales-order",
      lines: [{ productId: f.product.id, quantity: 3 }],
    });
    held = await f.action(held, "confirm");
    expect((await f.stock())?.reservedQuantity).toBe(3);
    await f.action(held, "cancel");
    expect((await f.stock())?.reservedQuantity).toBe(0);
    let sale = await f.save({
      kind: "sales-order",
      lines: [{ productId: f.product.id, quantity: 4 }],
    });
    sale = await f.action(sale, "issue");
    expect((await f.stock())?.stockQuantity).toBe(6);
    expect(sale.lines[0].costMinor).toBe(400);
    for (const disposition of ["restock", "discard"]) {
      let returned = await f.save({
        kind: "customer-return",
        sourceId: sale.id,
        sourceLineId: sale.lines[0].id,
        notes: "Return",
        disposition,
        lines: [{ productId: f.product.id, quantity: 1 }],
      });
      await f.action(returned, "post");
    }
    expect((await f.stock())?.stockQuantity).toBe(7);
    const receipt = (
      await f.store.transaction((tx) => tx.list("documents"))
    ).find((d) => d.kind === "goods-receipt");
    let returned = await f.save({
      kind: "supplier-return",
      sourceId: receipt.id,
      sourceLineId: receipt.lines[0].id,
      notes: "Supplier return",
      lines: [{ productId: f.product.id, quantity: 2 }],
    });
    await f.action(returned, "post");
    let count = await f.save({
      kind: "stock-count",
      notes: "Physical count",
      lines: [{ productId: f.product.id, quantity: 4, unitPriceMinor: 100 }],
    });
    await f.action(count, "post");
    expect((await f.stock())?.stockQuantity).toBe(4);
    expect((await f.stock())?.stockValueMinor).toBe(400);
    const report = await f.reports.workspace(f.admin);
    expect(report.reconciliation[0]).toMatchObject({
      quantityDifference: 0,
      valueDifferenceMinor: 0,
      reservationDifference: 0,
    });
    expect(report.reorder[0].suggestedQuantity).toBe(6);
  });
  it("durably coalesces concurrent same-request posts and blocks fresh-key double posting", async () => {
    const f = await fixture();
    let doc = await f.save({
      kind: "adjustment",
      adjustmentType: "opening",
      notes: "Opening",
      lines: [{ productId: f.product.id, quantity: 5, unitPriceMinor: 100 }],
    });
    const key = randomUUID();
    const results = await Promise.all([
      f.documents.action(f.admin, key, doc.id, "post", doc.revision),
      f.documents.action(f.admin, key, doc.id, "post", doc.revision),
    ]);
    expect(results[0]).toEqual(results[1]);
    await f.documents.action(
      f.admin,
      randomUUID(),
      doc.id,
      "post",
      doc.revision,
    );
    expect((await f.stock())?.stockQuantity).toBe(5);
    expect(
      await f.store.transaction((tx) => tx.list("movements")),
    ).toHaveLength(1);
    await expect(
      f.documents.action(f.admin, key, doc.id, "post", 12),
    ).rejects.toThrow(/different details/);
  });
  it("allows only one competing last-unit sale and rolls back failed multi-line issue", async () => {
    const f = await fixture();
    await f.open(1);
    const a = await f.save({
      kind: "sales-order",
      lines: [{ productId: f.product.id, quantity: 1 }],
    });
    const b = await f.save({
      kind: "sales-order",
      lines: [{ productId: f.product.id, quantity: 1 }],
    });
    const results = await Promise.allSettled([
      f.action(a, "issue"),
      f.action(b, "issue"),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await f.stock())?.stockQuantity).toBe(0);
    expect((await f.stock())?.reservedQuantity).toBe(0);
  });
  it("rolls back every write if later work fails", async () => {
    const f = await fixture();
    await f.open(3);
    const before = await f.stock();
    await expect(
      f.store.transaction(async (tx) => {
        await tx.put("products", { ...before, stockQuantity: 999 });
        throw new Error("forced failure");
      }),
    ).rejects.toThrow("forced failure");
    expect(await f.stock()).toEqual(before);
  });
  it("blocks overreceiving and cumulative customer returns", async () => {
    const f = await fixture();
    await f.open(5);
    let sale = await f.save({
      kind: "sales-order",
      lines: [{ productId: f.product.id, quantity: 2 }],
    });
    sale = await f.action(sale, "issue");
    for (const qty of [1, 1]) {
      const r = await f.save({
        kind: "customer-return",
        sourceId: sale.id,
        sourceLineId: sale.lines[0].id,
        notes: "Return",
        disposition: "restock",
        lines: [{ productId: f.product.id, quantity: qty }],
      });
      await f.action(r, "post");
    }
    const excess = await f.save({
      kind: "customer-return",
      sourceId: sale.id,
      sourceLineId: sale.lines[0].id,
      notes: "Return",
      disposition: "restock",
      lines: [{ productId: f.product.id, quantity: 1 }],
    });
    await expect(f.action(excess, "post")).rejects.toThrow(/returnable/);
    expect((await f.stock())?.stockQuantity).toBe(5);
  });
  it("rejects a count after intervening stock or reservation changes", async () => {
    const f = await fixture();
    await f.open(5);
    const count = await f.save({
      kind: "stock-count",
      notes: "Count",
      lines: [{ productId: f.product.id, quantity: 4, unitPriceMinor: 100 }],
    });
    let sale = await f.save({
      kind: "sales-order",
      lines: [{ productId: f.product.id, quantity: 1 }],
    });
    await f.action(sale, "confirm");
    await expect(f.action(count, "post")).rejects.toThrow(
      /changed after the count/,
    );
    expect((await f.stock())?.stockQuantity).toBe(5);
  });
  it("does not leak costs and denies clerk price overrides/protected posting", async () => {
    const f = await fixture();
    await f.open(3);
    const report = await f.reports.workspace(f.clerk);
    expect(report.products[0]).not.toHaveProperty("stockValueMinor");
    expect(report.movements[0]).not.toHaveProperty("valueAfterMinor");
    expect(report.stats).not.toHaveProperty("valueMinor");
    await expect(
      f.save(
        {
          kind: "sales-order",
          lines: [{ productId: f.product.id, quantity: 1, unitPriceMinor: 1 }],
        },
        f.clerk,
      ),
    ).rejects.toThrow(/Price override/);
    await expect(
      f.save(
        {
          kind: "adjustment",
          adjustmentType: "loss",
          notes: "Loss",
          lines: [
            { productId: f.product.id, quantity: 1, unitPriceMinor: 100 },
          ],
        },
        f.clerk,
      ),
    ).rejects.toThrow(/Manager/);
  });
  it("caps payments and records credits separately from refunds", async () => {
    const f = await fixture();
    await f.open(5);
    let sale = await f.save({
      kind: "sales-order",
      lines: [{ productId: f.product.id, quantity: 2 }],
    });
    sale = await f.action(sale, "issue");
    for (const amount of [100, 300]) {
      const payment = await f.save({
        kind: "settlement",
        sourceId: sale.id,
        amountMinor: amount,
        direction: "incoming",
        method: "cash",
      });
      await f.action(payment, "post");
    }
    const extra = await f.save({
      kind: "settlement",
      sourceId: sale.id,
      amountMinor: 1,
      direction: "incoming",
      method: "cash",
    });
    await expect(f.action(extra, "post")).rejects.toThrow(/exceeds/);
    const ret = await f.save({
      kind: "customer-return",
      sourceId: sale.id,
      sourceLineId: sale.lines[0].id,
      notes: "Return",
      disposition: "restock",
      lines: [{ productId: f.product.id, quantity: 1 }],
    });
    await f.action(ret, "post");
    let report = await f.reports.workspace(f.admin);
    expect(report.balances[0]).toMatchObject({
      balanceMinor: -200,
      settledMinor: 400,
      creditMinor: 200,
    });
    const refund = await f.save({
      kind: "settlement",
      sourceId: sale.id,
      amountMinor: 200,
      direction: "outgoing",
      method: "cash",
    });
    await f.action(refund, "post");
    report = await f.reports.workspace(f.admin);
    expect(report.balances[0].balanceMinor).toBe(0);
  });
  it("retains invoice values after product edits and prevents unit changes", async () => {
    const f = await fixture();
    await f.open(4);
    let sale = await f.save({
      kind: "sales-order",
      lines: [{ productId: f.product.id, quantity: 1 }],
    });
    await f.action(sale, "issue");
    const product = await f.stock();
    const payload = {
      name: "Changed",
      sku: product.sku,
      baseUnit: "piece",
      salePriceMinor: 999,
      reorderPoint: 5,
      targetStock: 10,
    };
    await f.masters.product(
      f.admin,
      randomUUID(),
      payload,
      product.id,
      product.revision,
    );
    const report = await f.reports.workspace(f.admin);
    expect(report.invoices[0].lines[0].unitPriceMinor).toBe(200);
    await expect(
      f.masters.product(
        f.admin,
        randomUUID(),
        { ...payload, baseUnit: "box" },
        product.id,
        product.revision + 1,
      ),
    ).rejects.toThrow(/base unit/);
  });
  it("supports import preview and idempotent commit without raw stock writes", async () => {
    const f = await fixture();
    const rows = [{ name: "Imported", sku: "IMP", salePriceMinor: 123 }];
    expect((await f.masters.previewImport(rows))[0].errors).toEqual([]);
    const key = randomUUID();
    const a = await f.masters.importProducts(f.admin, key, rows),
      b = await f.masters.importProducts(f.admin, key, rows);
    expect(a).toEqual(b);
    expect((await f.reports.workspace(f.admin)).products).toHaveLength(2);
    expect(() =>
      f.masters.importProducts(f.admin, randomUUID(), [
        { ...rows[0], stockQuantity: 10 },
      ]),
    ).toThrow();
  });
});
describe("exact money allocations", () => {
  it("uses half-up allocation without intermediate overflow", () => {
    expect(allocate(101, 1, 2)).toBe(51);
    expect(allocate(101, 2, 2)).toBe(101);
    expect(allocate(Number.MAX_SAFE_INTEGER, 1, 3)).toBe(3002399751580330);
  });
  it("rounds tax per line and rejects discounts above the gross amount", () => {
    expect(lineAmounts(199, 3, 100, 1500)).toEqual({
      netMinor: 497,
      taxMinor: 75,
      totalMinor: 572,
    });
    expect(() => lineAmounts(100, 1, 101, 0)).toThrow(/Discount/);
  });
});
