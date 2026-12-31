import { allocate, fail, get, multiply } from "../../shared/values.js";
import { carryingCost, moveStock } from "../inventory/stock-posting.js";
export async function postReturn(tx, actor, document) {
  const source = await get(tx, "documents", document.sourceId);
  const isCustomerReturn = document.kind === "customer-return";
  if (
    source.kind !== (isCustomerReturn ? "sales-order" : "goods-receipt") ||
    source.status !== (isCustomerReturn ? "issued" : "posted")
  )
    fail("Return requires an issued sale or posted receipt.");
  const original = source.lines.find(
    (line) => line.id === document.sourceLineId,
  );
  if (!original) fail("Original line not found.");
  const previousReturns = (await tx.list("documents")).filter(
    (entry) =>
      entry.kind === document.kind &&
      entry.sourceId === source.id &&
      entry.sourceLineId === original.id &&
      entry.status === "posted",
  );
  const alreadyReturned = previousReturns.reduce(
    (totals, entry) => {
      const previousLine = entry.lines[0];
      totals.quantity += previousLine.quantity;
      totals.totalMinor += entry.totalMinor;
      totals.costMinor += previousLine.costMinor;
      totals.netMinor += previousLine.netMinor;
      return totals;
    },
    { quantity: 0, totalMinor: 0, costMinor: 0, netMinor: 0 },
  );
  const line = document.lines[0];
  const remainingQuantity = original.quantity - alreadyReturned.quantity;
  if (
    line.productId !== original.productId ||
    line.quantity > remainingQuantity
  )
    fail("Return exceeds remaining returnable quantity.");
  line.totalMinor = allocate(
    original.totalMinor - alreadyReturned.totalMinor,
    line.quantity,
    remainingQuantity,
  );
  line.costMinor = allocate(
    original.costMinor - alreadyReturned.costMinor,
    line.quantity,
    remainingQuantity,
  );
  line.netMinor = allocate(
    original.netMinor - alreadyReturned.netMinor,
    line.quantity,
    remainingQuantity,
  );
  line.taxMinor = line.totalMinor - line.netMinor;
  line.discountMinor =
    multiply(original.unitPriceMinor, line.quantity) - line.netMinor;
  line.taxBps = original.taxBps;
  document.totalMinor = line.totalMinor;
  if (isCustomerReturn) {
    if (document.disposition === "restock")
      await moveStock(tx, actor, document, line, line.quantity, line.costMinor);
    return;
  }
  const product = await get(tx, "products", line.productId);
  const availableQuantity = product.stockQuantity - product.reservedQuantity;
  if (availableQuantity < line.quantity)
    fail("Insufficient available stock for supplier return.");
  const removedCostMinor = carryingCost(product, line.quantity);
  await moveStock(tx, actor, document, line, -line.quantity, -removedCostMinor);
  document.valuationVarianceMinor = line.netMinor - removedCostMinor;
}
