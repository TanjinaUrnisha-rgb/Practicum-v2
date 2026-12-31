import { fail, get, multiply } from "../../shared/values.js";
import { carryingCost, moveStock } from "./stock-posting.js";
export async function postAdjustment(tx, actor, document) {
  for (const line of document.lines) {
    const product = await get(tx, "products", line.productId);
    let delta = 0;
    let value = 0;
    if (document.kind === "stock-count") {
      const snapshot = document.snapshots?.[product.id];
      if (!snapshot || snapshot.revision !== product.stockRevision)
        fail(
          `${product.name} changed after the count began. Recount in a new document.`,
          "STALE_COUNT",
        );
      delta = line.quantity - product.stockQuantity;
    } else if (document.adjustmentType === "opening") {
      if (product.stockRevision > 0)
        fail("Opening balances are only allowed before stock activity.");
      delta = line.quantity;
    } else if (document.adjustmentType === "loss") delta = -line.quantity;
    else delta = line.quantity - product.stockQuantity;
    if (delta < 0) value = -carryingCost(product, -delta);
    else if (delta > 0) {
      if (product.stockQuantity > 0 && document.adjustmentType !== "opening")
        value = Number(
          (BigInt(product.stockValueMinor) * BigInt(delta) * 2n +
            BigInt(product.stockQuantity)) /
            (2n * BigInt(product.stockQuantity)),
        );
      else value = multiply(line.unitPriceMinor, delta);
    }
    if (delta !== 0) await moveStock(tx, actor, document, line, delta, value);
    line.costMinor = Math.abs(value);
  }
}
