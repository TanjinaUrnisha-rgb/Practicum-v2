import { documentBalances } from "../settlements/balances.js";
import {
  getReorderSuggestions,
  getStockReconciliation,
  isConfirmedSale,
  isOpenPurchase,
} from "./inventory-reports.js";
export async function buildWorkspaceSnapshot(tx, actor) {
  const settings = (await tx.list("settings"))[0];
  const products = await tx.list("products");
  const categories = await tx.list("categories");
  const parties = await tx.list("parties");
  const documents = await tx.list("documents");
  const movements = await tx.list("movements");
  const invoices = await tx.list("invoices");
  const isClerk = actor.role === "clerk";
  const visibleDocuments = isClerk
    ? documents.filter(
        (document) =>
          (document.kind === "sales-order" || document.kind === "settlement") &&
          document.actorId === actor.id,
      )
    : documents;
  const visibleDocumentIds = new Set(
    visibleDocuments.map((document) => document.id),
  );
  const visibleInvoices = invoices.filter((invoice) =>
    visibleDocumentIds.has(invoice.saleId),
  );
  const reorder = getReorderSuggestions(products, documents);
  const reconciliation = isClerk
    ? []
    : getStockReconciliation(products, documents, movements);
  const physical = products.reduce(
    (total, product) => total + product.stockQuantity,
    0,
  );
  const reserved = products.reduce(
    (total, product) => total + product.reservedQuantity,
    0,
  );
  const stats = {
    products: products.length,
    physical,
    reserved,
    available: products.reduce(
      (total, product) =>
        total + product.stockQuantity - product.reservedQuantity,
      0,
    ),
    lowStock: reorder.length,
    openPurchases: documents.filter(isOpenPurchase).length,
    openSales: visibleDocuments.filter(isConfirmedSale).length,
    ...(isClerk
      ? {}
      : {
          valueMinor: products.reduce(
            (total, product) => total + product.stockValueMinor,
            0,
          ),
        }),
  };
  return {
    settings,
    products: isClerk
      ? products.map(({ stockValueMinor, ...product }) => product)
      : products,
    categories,
    parties: isClerk
      ? parties.filter((party) => party.kind === "customer")
      : parties,
    documents: isClerk
      ? visibleDocuments.map(withoutDocumentCosts)
      : visibleDocuments,
    invoices: isClerk
      ? visibleInvoices.map((invoice) => ({
          ...invoice,
          lines: invoice.lines.map(withoutLineCost),
        }))
      : visibleInvoices,
    movements: (isClerk
      ? movements.map(
          ({ valueDeltaMinor, valueAfterMinor, ...movement }) => movement,
        )
      : movements
    ).sort((first, second) => second.createdAt.localeCompare(first.createdAt)),
    reorder,
    balances: documentBalances(visibleDocuments, documents),
    stats,
    reconciliation,
    staff:
      actor.role === "admin"
        ? (await tx.list("users")).map(({ passwordHash, ...user }) => user)
        : [],
    audit: isClerk ? [] : await listRecentAudit(tx),
  };
}
export async function listRecentAudit(tx) {
  const entries = await tx.list("audit");
  return entries.sort((first, second) =>
    second.createdAt.localeCompare(first.createdAt),
  );
}
export function withoutDocumentCosts(document) {
  const { valuationVarianceMinor, refundedCostMinor, ...visible } = document;
  return { ...visible, lines: document.lines.map(withoutLineCost) };
}
function withoutLineCost(line) {
  const { costMinor, ...visible } = line;
  return visible;
}
