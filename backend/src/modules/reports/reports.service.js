import { fail, requireManager } from "../../shared/values.js";
import { documentBalances } from "../settlements/balances.js";
import {
  getReorderSuggestions,
  getStockReconciliation,
  getStockRows,
} from "./inventory-reports.js";
import {
  buildWorkspaceSnapshot,
  listRecentAudit,
} from "./workspace-snapshot.js";
const documentKinds = {
  purchases: "goods-receipt",
  sales: "sales-order",
  counts: "stock-count",
  payments: "settlement",
};
export function createReports(store) {
  return {
    workspace(actor) {
      return store.transaction((tx) => buildWorkspaceSnapshot(tx, actor));
    },
    async report(actor, name, filters = {}) {
      requireManager(actor);
      return store.transaction(async (tx) => {
        const start = filters.from
          ? new Date(filters.from + "T00:00:00+06:00").toISOString()
          : null;
        const end = filters.to
          ? new Date(filters.to + "T23:59:59.999+06:00").toISOString()
          : null;
        const includesDate = (date) =>
          (!start || date >= start) && (!end || date <= end);
        if (name === "audit") {
          return (await listRecentAudit(tx)).filter((entry) =>
            includesDate(entry.createdAt),
          );
        }
        const allProducts = await tx.list("products");
        const products = allProducts.filter(
          (product) =>
            (!filters.productId || product.id === filters.productId) &&
            (!filters.categoryId || product.categoryId === filters.categoryId),
        );
        const productIds = new Set(products.map((product) => product.id));
        switch (name) {
          case "stock":
          case "valuation":
            return getStockRows(
              products,
              end ? await tx.list("movements") : [],
              end,
            );
          case "movements":
            return (await tx.list("movements")).filter(
              (movement) =>
                productIds.has(movement.productId) &&
                includesDate(movement.postedAt),
            );
          case "reorder":
            return getReorderSuggestions(products, await tx.list("documents"));
          case "reconciliation": {
            const documents = await tx.list("documents");
            const movements = await tx.list("movements");
            const skus = new Set(products.map((product) => product.sku));
            return getStockReconciliation(
              allProducts,
              documents,
              movements,
            ).filter((row) => skus.has(row.sku));
          }
        }
        const filtersByProduct = Boolean(
          filters.productId || filters.categoryId,
        );
        const allDocuments = await tx.list("documents");
        const matchingDocuments = allDocuments.filter(
          (document) =>
            (!filters.partyId || document.partyId === filters.partyId) &&
            includesDate(document.postedAt ?? document.createdAt) &&
            (!filtersByProduct ||
              document.lines.some((line) => productIds.has(line.productId))),
        );
        switch (name) {
          case "balances":
            return documentBalances(
              filters.partyId ? matchingDocuments : allDocuments,
              allDocuments,
            );
          case "purchases":
          case "sales":
          case "returns":
          case "counts":
          case "payments":
            return buildDocumentRows(name, matchingDocuments, {
              allDocuments,
              productIds,
              filtersByProduct,
              end,
            });
          default:
            return fail("Report not found.", "NOT_FOUND", 404);
        }
      });
    },
  };
}
function buildDocumentRows(
  name,
  documents,
  { allDocuments, productIds, filtersByProduct, end },
) {
  return documents
    .filter(
      (document) =>
        (document.status === "posted" || document.status === "issued") &&
        (name === "returns"
          ? document.kind === "customer-return" ||
            document.kind === "supplier-return"
          : document.kind === documentKinds[name]),
    )
    .map((document) => {
      const lines = document.lines.filter((line) =>
        productIds.has(line.productId),
      );
      const totalMinor = filtersByProduct
        ? lines.reduce((total, line) => total + line.totalMinor, 0)
        : document.totalMinor;
      const costMinor = lines.reduce(
        (total, line) => total + line.costMinor,
        0,
      );
      const identification = {
        number: document.number,
        date: document.postedAt,
        party: document.partyName,
      };
      if (name === "sales") {
        const returnedLines = allDocuments
          .filter(
            (returned) =>
              returned.kind === "customer-return" &&
              returned.sourceId === document.id &&
              returned.status === "posted" &&
              (!end || (returned.postedAt ?? "") <= end),
          )
          .flatMap((returned) =>
            returned.lines
              .filter((line) => productIds.has(line.productId))
              .map((line) => ({ ...line, disposition: returned.disposition })),
          );
        return {
          ...identification,
          totalMinor,
          ...salesAmounts(lines, returnedLines, costMinor),
        };
      }
      const common = { ...identification, status: document.status, totalMinor };
      switch (name) {
        case "purchases":
          return {
            ...common,
            costMinor,
            reversed: Boolean(document.reversedBy || document.reversalOf),
          };
        case "returns":
          return {
            ...common,
            costMinor,
            disposition: document.disposition ?? "",
            valuationVarianceMinor: document.valuationVarianceMinor ?? 0,
          };
        case "counts":
          return {
            ...common,
            costMinor,
            valuationVarianceMinor: document.valuationVarianceMinor ?? 0,
            reversed: Boolean(document.reversedBy || document.reversalOf),
          };
        case "payments":
          return {
            ...common,
            totalMinor:
              (document.direction === "incoming" ? 1 : -1) * totalMinor,
            direction: document.direction,
            method: document.method,
            reversed: Boolean(document.reversedBy || document.reversalOf),
          };
      }
    });
}
function salesAmounts(issuedLines, returnedLines, issuedCostMinor) {
  const creditMinor = returnedLines.reduce(
    (total, line) => total + line.totalMinor,
    0,
  );
  const netRevenueMinor =
    issuedLines.reduce((total, line) => total + line.netMinor, 0) -
    returnedLines.reduce((total, line) => total + line.netMinor, 0);
  const restoredCostMinor = returnedLines
    .filter((line) => line.disposition === "restock")
    .reduce((total, line) => total + (line.costMinor ?? 0), 0);
  return {
    creditMinor,
    netRevenueMinor,
    issuedCostMinor,
    restoredCostMinor,
    netCostMinor: issuedCostMinor - restoredCostMinor,
    netMarginMinor: netRevenueMinor - issuedCostMinor + restoredCostMinor,
  };
}
