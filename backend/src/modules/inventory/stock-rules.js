function isNonnegativeSafeInteger(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
export class InventoryConflictError extends Error {
  constructor() {
    super("Inventory stock cannot be changed to the requested quantity");
    this.name = "InventoryConflictError";
  }
}
export function calculateInventoryChange(
  stockQuantity,
  reservedQuantity,
  quantityDelta,
) {
  if (
    !isNonnegativeSafeInteger(stockQuantity) ||
    !isNonnegativeSafeInteger(reservedQuantity) ||
    !Number.isSafeInteger(quantityDelta) ||
    reservedQuantity > stockQuantity
  ) {
    throw new InventoryConflictError();
  }
  const quantityAfter = stockQuantity + quantityDelta;
  if (
    !Number.isSafeInteger(quantityAfter) ||
    quantityAfter < reservedQuantity ||
    quantityAfter < 0
  ) {
    throw new InventoryConflictError();
  }
  return quantityAfter;
}
