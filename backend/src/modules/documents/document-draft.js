import {
  base,
  changed,
  fail,
  get,
  lineAmounts,
  nextNumber,
  sum,
} from "../../shared/values.js";
const documentNumberPrefixes = {
  "purchase-order": "PO",
  "goods-receipt": "GR",
  "sales-order": "SO",
  "customer-return": "CR",
  "supplier-return": "SR",
  adjustment: "ADJ",
  "stock-count": "COUNT",
  settlement: "PAY",
};
export async function buildDocumentDraft(tx, actor, input, before) {
  const settings = await get(tx, "settings", "business0000000000000000");
  const party = input.partyId ? await get(tx, "parties", input.partyId) : null;
  if (party && party.status !== "active") fail("Selected party is inactive.");
  if (input.kind === "purchase-order" && (!party || party.kind !== "supplier"))
    fail("Select an active supplier.");
  if (input.kind === "sales-order" && party && party.kind !== "customer")
    fail("Select a customer or walk-in.");
  if (
    new Set(input.lines.map((line) => line.productId)).size !==
    input.lines.length
  )
    fail("Use one line per SKU.", "VALIDATION_ERROR", 400);
  const source = await loadDraftSource(tx, actor, input.kind, input.sourceId);
  const lines = await buildDraftLines(tx, input, {
    actor,
    source,
    before,
    defaultTaxBps: settings.defaultTaxBps,
  });
  const record = {
    ...(before ? changed(before) : base()),
    ...input,
    number:
      before?.number ??
      (await nextNumber(tx, documentNumberPrefixes[input.kind])),
    status: "draft",
    partyId: source?.partyId ?? party?.id ?? null,
    partyName: source?.partyName ?? party?.name ?? "Walk-in customer",
    lines,
    totalMinor: sum(lines.map((line) => line.totalMinor)),
    actorId: before?.actorId ?? actor.id,
    actorName: before?.actorName ?? actor.name,
    postedAt: null,
  };
  if (input.kind === "stock-count") {
    record.snapshots = before?.snapshots ?? {};
    for (const line of lines) {
      if (record.snapshots[line.productId]) continue;
      const product = await get(tx, "products", line.productId);
      record.snapshots[line.productId] = {
        quantity: product.stockQuantity,
        revision: product.stockRevision,
      };
    }
  }
  return record;
}
async function loadDraftSource(tx, actor, kind, sourceId) {
  const requiresSource = [
    "goods-receipt",
    "customer-return",
    "supplier-return",
    "settlement",
  ].includes(kind);
  if (!requiresSource) return null;
  if (!sourceId) {
    fail("Select the original source document.", "VALIDATION_ERROR", 400);
  }
  const source = await get(tx, "documents", sourceId);
  if (kind === "goods-receipt" && source.kind !== "purchase-order") {
    fail("Select a purchase order.");
  }
  if (kind === "customer-return" && source.kind !== "sales-order") {
    fail("Select an issued sale.");
  }
  if (kind === "supplier-return" && source.kind !== "goods-receipt") {
    fail("Select a posted receipt.");
  }
  if (
    kind === "settlement" &&
    !["sales-order", "goods-receipt"].includes(source.kind)
  ) {
    fail("Payments must reference a sale or goods receipt.");
  }
  if (
    actor.role === "clerk" &&
    (source.kind !== "sales-order" || source.actorId !== actor.id)
  ) {
    fail("Only your sales can be settled.", "FORBIDDEN", 403);
  }
  return source;
}
async function buildDraftLines(
  tx,
  input,
  { actor, source, before, defaultTaxBps },
) {
  const isReturn =
    input.kind === "customer-return" || input.kind === "supplier-return";
  const isSalesOrder = input.kind === "sales-order";
  const isPurchaseOrder = input.kind === "purchase-order";
  const isReceipt = input.kind === "goods-receipt";
  const lines = [];
  for (const item of input.lines) {
    const rejectedQuantity =
      "rejectedQuantity" in item ? item.rejectedQuantity : undefined;
    const product = await get(tx, "products", item.productId);
    const origin = source?.lines.find((line) => line.productId === product.id);
    if (isReceipt && !origin) fail("Product is not on this purchase order.");
    if (isReturn && (!origin || origin.id !== input.sourceLineId))
      fail("Product must match the original return line.");
    if ((isSalesOrder || isPurchaseOrder || isReturn) && item.quantity === 0)
      fail("Enter a positive quantity.");
    if (isReceipt && item.quantity + (rejectedQuantity ?? 0) === 0)
      fail("Record an accepted or rejected quantity.");
    let unitPriceMinor = isReturn
      ? origin.unitPriceMinor
      : (item.unitPriceMinor ??
        origin?.unitPriceMinor ??
        product.salePriceMinor);
    if (isSalesOrder && actor.role === "clerk") {
      if (
        item.unitPriceMinor !== undefined &&
        item.unitPriceMinor !== product.salePriceMinor
      )
        fail("Price override requires a manager.", "FORBIDDEN", 403);
      if (item.discountMinor)
        fail("Discount requires a manager.", "FORBIDDEN", 403);
      unitPriceMinor = product.salePriceMinor;
    }
    if (
      isSalesOrder &&
      actor.role !== "clerk" &&
      (unitPriceMinor !== product.salePriceMinor || item.discountMinor > 0) &&
      !input.notes.trim()
    )
      fail("Explain price overrides or discounts in the sale notes.");
    if (
      ["adjustment", "stock-count", "purchase-order"].includes(input.kind) &&
      item.unitPriceMinor === undefined &&
      ((input.kind === "adjustment" && input.adjustmentType === "opening") ||
        isPurchaseOrder ||
        product.stockQuantity === 0)
    )
      fail("Enter the unit cost explicitly.", "VALIDATION_ERROR", 400);
    const taxBps =
      item.taxBps ??
      origin?.taxBps ??
      (isSalesOrder || isPurchaseOrder || isReceipt ? defaultTaxBps : 0);
    if (actor.role === "clerk" && isSalesOrder && taxBps !== defaultTaxBps)
      fail("Tax override requires a manager.", "FORBIDDEN", 403);
    lines.push({
      id:
        before?.lines.find((line) => line.productId === product.id)?.id ??
        base().id,
      productId: product.id,
      sku: product.sku,
      name: product.name,
      quantity: item.quantity,
      unitPriceMinor,
      discountMinor: item.discountMinor,
      taxBps,
      ...lineAmounts(unitPriceMinor, item.quantity, item.discountMinor, taxBps),
      costMinor: 0,
      ...(rejectedQuantity !== undefined ? { rejectedQuantity } : {}),
    });
  }
  return lines;
}
