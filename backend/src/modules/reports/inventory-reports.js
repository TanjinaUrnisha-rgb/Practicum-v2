export function isOpenPurchase(document) {
  return (
    document.kind === "purchase-order" &&
    (document.status === "confirmed" ||
      document.status === "partially_received")
  );
}
export function isConfirmedSale(document) {
  return document.kind === "sales-order" && document.status === "confirmed";
}
export function getReorderSuggestions(products, documents) {
  const openPurchaseQuantities = new Map();
  for (const purchase of documents.filter(isOpenPurchase)) {
    for (const line of purchase.lines) {
      const remaining =
        line.quantity - (purchase.actualReceived?.[line.id] ?? 0);
      const previous = openPurchaseQuantities.get(line.productId) ?? 0;
      openPurchaseQuantities.set(line.productId, previous + remaining);
    }
  }
  return products
    .filter(
      (product) =>
        product.status === "active" &&
        product.stockQuantity - product.reservedQuantity <=
          product.reorderPoint,
    )
    .map((product) => {
      const available = product.stockQuantity - product.reservedQuantity;
      const openPurchaseQuantity = openPurchaseQuantities.get(product.id) ?? 0;
      return {
        productId: product.id,
        sku: product.sku,
        name: product.name,
        available,
        reorderPoint: product.reorderPoint,
        targetStock: product.targetStock,
        openPurchaseQuantity,
        suggestedQuantity: Math.max(
          0,
          product.targetStock - available - openPurchaseQuantity,
        ),
        supplierId: product.preferredSupplierId,
      };
    });
}
export function getStockReconciliation(products, documents, movements) {
  const ledger = sumMovementsByProduct(movements);
  const reservations = new Map();
  for (const sale of documents.filter(isConfirmedSale)) {
    for (const line of sale.lines) {
      const previous = reservations.get(line.productId) ?? 0;
      reservations.set(line.productId, previous + line.quantity);
    }
  }
  return products.map((product) => {
    const balance = ledger.get(product.id);
    return {
      sku: product.sku,
      quantityDifference: product.stockQuantity - (balance?.quantity ?? 0),
      valueDifferenceMinor:
        product.stockValueMinor - (balance?.valueMinor ?? 0),
      reservationDifference:
        product.reservedQuantity - (reservations.get(product.id) ?? 0),
    };
  });
}
export function getStockRows(products, movements, asOf) {
  const ledger = asOf
    ? sumMovementsByProduct(
        movements.filter((movement) => movement.postedAt <= asOf),
      )
    : null;
  return products.map((product) => {
    const balance = ledger?.get(product.id);
    return {
      sku: product.sku,
      name: product.name,
      unit: product.baseUnit,
      quantity: ledger ? (balance?.quantity ?? 0) : product.stockQuantity,
      reserved: ledger ? null : product.reservedQuantity,
      valueMinor: ledger ? (balance?.valueMinor ?? 0) : product.stockValueMinor,
    };
  });
}
function sumMovementsByProduct(movements) {
  const ledger = new Map();
  for (const movement of movements) {
    const balance = ledger.get(movement.productId) ?? {
      quantity: 0,
      valueMinor: 0,
    };
    balance.quantity += movement.quantityDelta;
    balance.valueMinor += movement.valueDeltaMinor;
    ledger.set(movement.productId, balance);
  }
  return ledger;
}
