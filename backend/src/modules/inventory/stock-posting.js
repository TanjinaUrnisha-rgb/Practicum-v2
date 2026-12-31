import { allocate, base, changed, fail, get } from "../../shared/values.js";
import { calculateInventoryChange } from "./stock-rules.js";
export function carryingCost(product, units) {
  if (units > product.stockQuantity) fail("Insufficient physical stock.");
  return units === product.stockQuantity
    ? product.stockValueMinor
    : allocate(product.stockValueMinor, units, product.stockQuantity);
}
export async function moveStock(
  tx,
  actor,
  document,
  line,
  quantityDelta,
  valueDeltaMinor,
) {
  const product = await get(tx, "products", line.productId);
  // A physical change must leave enough stock for existing reservations.
  const quantityAfter = calculateInventoryChange(
    product.stockQuantity,
    product.reservedQuantity,
    quantityDelta,
  );
  const valueAfterMinor = product.stockValueMinor + valueDeltaMinor;
  if (
    !Number.isSafeInteger(valueAfterMinor) ||
    valueAfterMinor < 0 ||
    (quantityAfter === 0 && valueAfterMinor !== 0)
  )
    fail("Inventory value would be inconsistent.", "VALUE_CONFLICT");
  const updated = changed({
    ...product,
    stockQuantity: quantityAfter,
    stockValueMinor: valueAfterMinor,
    stockRevision: product.stockRevision + 1,
  });
  await tx.put("products", updated);
  await tx.put("movements", {
    ...base(),
    productId: product.id,
    sku: product.sku,
    productName: product.name,
    sequence: updated.stockRevision,
    sourceId: document.id,
    sourceNumber: document.number,
    sourceLineId: line.id,
    type: document.kind,
    actorId: actor.id,
    actorName: actor.name,
    reason: document.notes || document.reason || document.kind,
    quantityDelta,
    quantityAfter: updated.stockQuantity,
    valueDeltaMinor,
    valueAfterMinor,
    postedAt: new Date().toISOString(),
  });
}
export async function reserveStock(tx, lines, direction) {
  for (const line of lines) {
    const product = await get(tx, "products", line.productId);
    const reservedQuantity =
      product.reservedQuantity + line.quantity * direction;
    if (product.status !== "active" && direction === 1)
      fail(`${product.name} is inactive.`);
    if (reservedQuantity < 0 || reservedQuantity > product.stockQuantity)
      fail(`Insufficient available stock for ${product.name}.`, "OUT_OF_STOCK");
    await tx.put(
      "products",
      changed({
        ...product,
        reservedQuantity,
        stockRevision: product.stockRevision + 1,
      }),
    );
  }
}
