import {
  base,
  changed,
  fail,
  get,
  nextNumber,
  requireManager,
} from "../../shared/values.js";
import { moveStock } from "../inventory/stock-posting.js";
/** Conservative correction: reverse only an isolated posting, before later stock/financial activity. */
export async function reversePosting(tx, actor, document) {
  requireManager(actor);
  if (
    document.status !== "posted" ||
    document.reversalOf ||
    document.reversedBy ||
    ![
      "goods-receipt",
      "adjustment",
      "stock-count",
      "customer-return",
      "supplier-return",
    ].includes(document.kind)
  )
    fail(
      "This posting cannot be reversed directly. Use a return or reviewed correction.",
    );
  const docs = await tx.list("documents");
  if (
    docs.some(
      (d) =>
        d.id !== document.id &&
        d.sourceId === document.id &&
        !d.reversedBy &&
        !d.reversalOf &&
        ["posted", "issued"].includes(d.status),
    )
  )
    fail(
      "Resolve linked returns or settlements before reversing this posting.",
    );
  if (
    document.kind.endsWith("return") &&
    docs.some(
      (d) =>
        d.kind === "settlement" &&
        d.sourceId === document.sourceId &&
        d.status === "posted" &&
        !d.reversedBy &&
        !d.reversalOf &&
        (d.postedAt ?? "") >= (document.postedAt ?? ""),
    )
  )
    fail("Resolve later payments or refunds before reversing the return.");
  const movements = await tx.list("movements", { sourceId: document.id });
  for (const movement of movements) {
    const product = await get(tx, "products", movement.productId);
    if (product.stockRevision !== movement.sequence)
      fail(
        "Later stock activity prevents direct reversal. Use a reviewed stock correction.",
      );
  }
  const reversal = {
    ...structuredClone(document),
    ...base(),
    kind: "adjustment",
    adjustmentType: "correction",
    number: await nextNumber(tx, "REV"),
    sourceId: document.id,
    reversalOf: document.id,
    status: "posted",
    notes: "Correction: reversal of " + document.number,
    actorId: actor.id,
    actorName: actor.name,
    postedAt: new Date().toISOString(),
    totalMinor: 0,
  };
  delete reversal.reversedBy;
  delete reversal.invoiceId;
  delete reversal.snapshots;
  for (const movement of movements) {
    const line = reversal.lines.find((l) => l.id === movement.sourceLineId);
    await moveStock(
      tx,
      actor,
      reversal,
      line,
      -movement.quantityDelta,
      -movement.valueDeltaMinor,
    );
  }
  if (document.kind === "goods-receipt") {
    const po = await get(tx, "documents", document.sourceId);
    if (!["received", "partially_received", "confirmed"].includes(po.status))
      fail(
        "The source purchase order must be open before reversing a receipt.",
      );
    const received = { ...po.actualReceived };
    for (const line of document.lines) {
      const origin = po.lines.find((l) => l.productId === line.productId);
      received[origin.id] = (received[origin.id] ?? 0) - line.quantity;
      if (received[origin.id] < 0)
        fail("Purchase receiving balance is inconsistent.");
    }
    await tx.put(
      "documents",
      changed({
        ...po,
        actualReceived: received,
        status: Object.values(received).some((q) => q > 0)
          ? "partially_received"
          : "confirmed",
      }),
    );
  }
  await tx.put("documents", reversal);
  document.status = "reversed";
  document.reversedBy = reversal.id;
}
