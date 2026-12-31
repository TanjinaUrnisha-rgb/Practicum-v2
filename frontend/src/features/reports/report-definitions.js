const documentColumns = ["number", "date", "party", "status", "totalMinor"];
const stockColumns = [
  "sku",
  "name",
  "unit",
  "quantity",
  "reserved",
  "valueMinor",
];
// Each report declares its visible fields and supported filters in one place.
export const reports = {
  stock: {
    label: "Stock on hand",
    columns: stockColumns,
    filters: ["date", "product"],
  },
  valuation: {
    label: "Inventory valuation",
    columns: stockColumns,
    filters: ["date", "product"],
  },
  movements: {
    label: "Stock movements",
    columns: [
      "sku",
      "productName",
      "sequence",
      "sourceNumber",
      "type",
      "actorName",
      "reason",
      "quantityDelta",
      "quantityAfter",
      "valueDeltaMinor",
      "valueAfterMinor",
      "postedAt",
    ],
    filters: ["date", "product"],
  },
  reorder: {
    label: "Replenishment",
    columns: [
      "sku",
      "name",
      "available",
      "reorderPoint",
      "targetStock",
      "openPurchaseQuantity",
      "suggestedQuantity",
    ],
    filters: ["product"],
  },
  purchases: {
    label: "Purchase receipts",
    columns: [...documentColumns, "costMinor", "reversed"],
    filters: ["date", "product", "party"],
  },
  sales: {
    label: "Sales, returns & margin",
    columns: [
      "number",
      "date",
      "party",
      "totalMinor",
      "creditMinor",
      "netRevenueMinor",
      "issuedCostMinor",
      "restoredCostMinor",
      "netCostMinor",
      "netMarginMinor",
    ],
    filters: ["date", "product", "party"],
  },
  returns: {
    label: "Returns & dispositions",
    columns: [
      ...documentColumns,
      "costMinor",
      "disposition",
      "valuationVarianceMinor",
    ],
    filters: ["date", "product", "party"],
  },
  counts: {
    label: "Stock counts",
    columns: [
      ...documentColumns,
      "costMinor",
      "valuationVarianceMinor",
      "reversed",
    ],
    filters: ["date", "product"],
  },
  balances: {
    label: "Customer & supplier balances",
    columns: [
      "number",
      "kind",
      "partyName",
      "totalMinor",
      "creditMinor",
      "settledMinor",
      "balanceMinor",
      "normalDirection",
    ],
    filters: ["party"],
  },
  payments: {
    label: "Payments & refunds",
    columns: [...documentColumns, "direction", "method", "reversed"],
    filters: ["date", "party"],
  },
  reconciliation: {
    label: "Inventory reconciliation",
    columns: [
      "sku",
      "quantityDifference",
      "valueDifferenceMinor",
      "reservationDifference",
    ],
    filters: ["product"],
  },
  audit: {
    label: "Audit trail",
    columns: ["createdAt", "actorName", "action", "entityId", "detail"],
    filters: ["date"],
  },
};
