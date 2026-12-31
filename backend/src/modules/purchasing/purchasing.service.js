import { fail, get, changed } from "../../shared/values.js";
import { moveStock } from "../inventory/stock-posting.js";
export async function postReceipt(tx, actor, receipt) {
  const po = await get(tx, "documents", receipt.sourceId);
  if (
    po.kind !== "purchase-order" ||
    !["confirmed", "partially_received"].includes(po.status)
  )
    fail("Purchase order is not open for receiving.");
  const received = { ...po.actualReceived };
  for (const line of receipt.lines) {
    const ordered = po.lines.find((l) => l.productId === line.productId);
    if (!ordered) fail("Receipt product is absent from purchase order.");
    const product = await get(tx, "products", line.productId);
    if (product.status !== "active")
      fail("Cannot receive an inactive product.");
    if ((received[ordered.id] ?? 0) + line.quantity > ordered.quantity)
      fail("Accepted receipt exceeds outstanding purchase quantity.");
    if (line.unitPriceMinor !== ordered.unitPriceMinor && !receipt.notes.trim())
      fail("Explain changed receipt cost in notes.");
    received[ordered.id] = (received[ordered.id] ?? 0) + line.quantity;
    line.costMinor = line.netMinor;
    if (line.quantity > 0)
      await moveStock(tx, actor, receipt, line, line.quantity, line.costMinor);
  }
  const complete = po.lines.every((l) => (received[l.id] ?? 0) === l.quantity);
  await tx.put(
    "documents",
    changed({
      ...po,
      actualReceived: received,
      status: complete ? "received" : "partially_received",
    }),
  );
}
export async function transitionPurchase(tx, document, action) {
  if (action === "confirm" && document.status === "draft") {
    for (const line of document.lines) {
      const p = await get(tx, "products", line.productId);
      if (p.status !== "active")
        fail("Activate products before confirming a purchase.");
    }
    document.status = "confirmed";
    return;
  }
  const hasReceipt = Object.values(document.actualReceived ?? {}).some(
    (q) => q > 0,
  );
  if (
    action === "cancel" &&
    ["draft", "confirmed"].includes(document.status) &&
    !hasReceipt
  ) {
    document.status = "cancelled";
    return;
  }
  if (
    action === "close" &&
    ["confirmed", "partially_received"].includes(document.status)
  ) {
    if (!(document.reason ?? document.notes).trim())
      fail("Enter a reason in the purchase order notes before closing.");
    document.status = "closed";
    return;
  }
  fail("Purchase order transition is not allowed.");
}
