import { priceToMinor } from "../../shared/lib/price-display";
export function getEligibleSources(kind, documents) {
  switch (kind) {
    case "goods-receipt":
      return documents.filter(
        (document) =>
          document.kind === "purchase-order" &&
          ["confirmed", "partially_received"].includes(document.status),
      );
    case "customer-return":
      return documents.filter(
        (document) =>
          document.kind === "sales-order" &&
          ["issued", "posted"].includes(document.status),
      );
    case "supplier-return":
      return documents.filter(
        (document) =>
          document.kind === "goods-receipt" &&
          ["issued", "posted"].includes(document.status),
      );
    case "settlement":
      return documents.filter(
        (document) =>
          (document.kind === "sales-order" && document.status === "issued") ||
          (document.kind === "goods-receipt" && document.status === "posted"),
      );
    default:
      return [];
  }
}
export function createDraftLine(kind, defaultTaxBps, productId, product) {
  let price = "";
  if (kind === "sales-order") {
    price = String((product?.salePriceMinor ?? 0) / 100);
  } else if (
    (kind === "stock-count" || kind === "adjustment") &&
    product &&
    product.stockQuantity > 0
  ) {
    const averageCostMinor = Math.round(
      (product.stockValueMinor ?? 0) / product.stockQuantity,
    );
    price = String(averageCostMinor / 100);
  }
  return {
    productId,
    quantity: "1",
    price,
    discount: "0",
    tax: String(defaultTaxBps / 100),
    rejected: "0",
  };
}
export function copyDraftLine(line) {
  return {
    productId: line.productId,
    quantity: String(line.quantity),
    price: String(line.unitPriceMinor / 100),
    discount: String(line.discountMinor / 100),
    tax: String(line.taxBps / 100),
    rejected: String(line.rejectedQuantity ?? 0),
  };
}
export function createSourceDraftLine(line, quantity) {
  return {
    ...copyDraftLine(line),
    quantity: String(quantity),
    discount: "0",
    rejected: "0",
  };
}
export function getReceiptDraftLines(order) {
  const receiptLines = [];
  for (const line of order.lines) {
    const receivedQuantity = order.actualReceived?.[line.id] ?? 0;
    const remainingQuantity = line.quantity - receivedQuantity;
    if (remainingQuantity > 0) {
      receiptLines.push(createSourceDraftLine(line, remainingQuantity));
    }
  }
  return receiptLines;
}
export function buildDocumentDraft(
  form,
  { kind, partyId, sourceId, adjustmentType, lines },
) {
  const readField = (name) => String(form.get(name) ?? "");
  const draft = {
    kind,
    partyId: partyId || null,
    sourceId: sourceId || null,
    notes: readField("notes"),
  };
  const draftWithLines = {
    ...draft,
    lines: lines.map((line) => serializeLine(line, kind === "goods-receipt")),
  };
  switch (kind) {
    case "adjustment":
      return { ...draftWithLines, adjustmentType };
    case "purchase-order": {
      const expectedDate = readField("expectedDate");
      return expectedDate
        ? { ...draftWithLines, expectedDate }
        : draftWithLines;
    }
    default:
      return draftWithLines;
  }
}
function serializeLine(line, isGoodsReceipt) {
  const unitPriceMinor = priceToMinor(line.price);
  const discountMinor = priceToMinor(line.discount);
  if (unitPriceMinor === null || discountMinor === null) {
    throw new Error("Enter valid money amounts with up to two decimals.");
  }
  return {
    productId: line.productId,
    quantity: Number(line.quantity),
    unitPriceMinor,
    discountMinor,
    taxBps: Math.round(Number(line.tax) * 100),
    ...(isGoodsReceipt ? { rejectedQuantity: Number(line.rejected) } : {}),
  };
}
