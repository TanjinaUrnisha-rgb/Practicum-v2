import { withoutDocumentCosts } from "./workspace-snapshot.js";
export function createResourceLists(store) {
  return async function listResource(actor, resource) {
    return store.transaction(async (tx) => {
      const isClerk = actor.role === "clerk";
      switch (resource) {
        case "products": {
          const products = await tx.list("products");
          return isClerk
            ? products.map(({ stockValueMinor, ...product }) => product)
            : products;
        }
        case "categories":
          return tx.list("categories");
        case "parties":
          return tx.list("parties", isClerk ? { kind: "customer" } : {});
        case "documents": {
          const documents = await tx.list(
            "documents",
            isClerk ? { actorId: actor.id } : {},
          );
          return isClerk
            ? documents
                .filter(
                  (document) =>
                    document.kind === "sales-order" ||
                    document.kind === "settlement",
                )
                .map(withoutDocumentCosts)
            : documents;
        }
        case "movements": {
          const movements = await tx.list("movements");
          const visible = isClerk
            ? movements.map(
                ({ valueDeltaMinor, valueAfterMinor, ...movement }) => movement,
              )
            : movements;
          return visible.sort((first, second) =>
            second.createdAt.localeCompare(first.createdAt),
          );
        }
        case "invoices": {
          const sales = await tx.list("documents", {
            kind: "sales-order",
            ...(isClerk ? { actorId: actor.id } : {}),
          });
          const saleIds = new Set(sales.map((sale) => sale.id));
          const invoices = (await tx.list("invoices")).filter((invoice) =>
            saleIds.has(invoice.saleId),
          );
          return isClerk
            ? invoices.map((invoice) => ({
                ...invoice,
                lines: invoice.lines.map(({ costMinor, ...line }) => line),
              }))
            : invoices;
        }
        case "staff":
          return actor.role === "admin"
            ? (await tx.list("users")).map(({ passwordHash, ...user }) => user)
            : [];
      }
    });
  };
}
