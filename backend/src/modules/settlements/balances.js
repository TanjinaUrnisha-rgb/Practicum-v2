export async function documentBalance(tx, source) {
  return calculateDocumentBalance(
    await tx.list("documents", { sourceId: source.id }),
    source,
  );
}
export function documentBalances(visibleDocuments, allDocuments) {
  const credits = new Map();
  const cash = new Map();
  for (const document of allDocuments) {
    if (!document.sourceId || document.status !== "posted") continue;
    if (
      document.kind === "customer-return" ||
      document.kind === "supplier-return"
    ) {
      credits.set(
        document.sourceId,
        (credits.get(document.sourceId) ?? 0) + document.totalMinor,
      );
    }
    if (
      document.kind === "settlement" &&
      !document.reversedBy &&
      !document.reversalOf
    ) {
      const sign = document.direction === "incoming" ? 1 : -1;
      cash.set(
        document.sourceId,
        (cash.get(document.sourceId) ?? 0) + sign * (document.amountMinor ?? 0),
      );
    }
  }
  return visibleDocuments
    .filter(
      (document) =>
        (document.kind === "sales-order" && document.status === "issued") ||
        (document.kind === "goods-receipt" && document.status === "posted"),
    )
    .map((document) => {
      const normalDirection =
        document.kind === "sales-order" ? "incoming" : "outgoing";
      const creditMinor = credits.get(document.id) ?? 0;
      const settledMinor =
        (cash.get(document.id) ?? 0) *
        (normalDirection === "incoming" ? 1 : -1);
      return {
        id: document.id,
        number: document.number,
        kind: document.kind,
        partyName: document.partyName,
        totalMinor: document.totalMinor,
        creditMinor,
        settledMinor,
        normalDirection,
        balanceMinor: document.totalMinor - creditMinor - settledMinor,
      };
    });
}
function calculateDocumentBalance(documents, source) {
  const creditMinor = documents
    .filter(
      (document) =>
        document.sourceId === source.id &&
        (document.kind === "customer-return" ||
          document.kind === "supplier-return") &&
        document.status === "posted",
    )
    .reduce((total, document) => total + document.totalMinor, 0);
  const normalDirection =
    source.kind === "sales-order" ? "incoming" : "outgoing";
  const settledMinor = documents
    .filter(
      (document) =>
        document.kind === "settlement" &&
        document.sourceId === source.id &&
        document.status === "posted" &&
        !document.reversedBy &&
        !document.reversalOf,
    )
    .reduce((total, document) => {
      const sign = document.direction === normalDirection ? 1 : -1;
      return total + sign * (document.amountMinor ?? 0);
    }, 0);
  return {
    totalMinor: source.totalMinor,
    creditMinor,
    settledMinor,
    balanceMinor: source.totalMinor - creditMinor - settledMinor,
    normalDirection,
  };
}
