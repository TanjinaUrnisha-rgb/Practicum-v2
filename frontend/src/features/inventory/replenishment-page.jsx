import { useState } from "react";
import { useApp } from "../../app/workspace-provider";
import { Empty, ProductArt, Table } from "../../shared/ui/primitives";
import { DocumentEditor } from "../documents/document-editor";
export function ReplenishmentPage() {
  const { data, manager, mutate, notify } = useApp();
  const [draft, setDraft] = useState();
  const [busy, setBusy] = useState(false);
  async function draftOrder(suggestion) {
    if (!suggestion.supplierId) {
      notify(
        "Set a preferred supplier on the product before creating a replenishment order.",
      );
      return;
    }
    setBusy(true);
    try {
      const product = data.products.find(
        (entry) => entry.id === suggestion.productId,
      );
      if (!product) throw new Error("The product is no longer available.");
      const unitPriceMinor =
        product.stockQuantity > 0
          ? Math.round((product.stockValueMinor ?? 0) / product.stockQuantity)
          : 0;
      const order = await mutate("/documents", "POST", {
        data: {
          kind: "purchase-order",
          partyId: suggestion.supplierId,
          notes:
            "Draft from replenishment suggestion. Review supplier price before confirmation.",
          lines: [
            {
              productId: product.id,
              quantity: suggestion.suggestedQuantity,
              unitPriceMinor,
            },
          ],
        },
      });
      setDraft(order);
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">A step ahead of empty shelves</div>
          <h1>Replenishment</h1>
          <p>
            Suggestions use target − available − outstanding confirmed
            purchases.
          </p>
        </div>
        <span className="count-pill">
          {data.reorder.length} products need attention
        </span>
      </div>
      <section className="panel">
        <Table
          label="Reorder suggestions"
          rows={data.reorder}
          columns={[
            {
              title: "Product",
              render: (r) => (
                <div className="product-cell">
                  <ProductArt sku={r.sku} />
                  <div>
                    <strong>{r.name}</strong>
                    <small>{r.sku}</small>
                  </div>
                </div>
              ),
            },
            {
              title: "Available",
              className: "numeric",
              render: (r) => (
                <strong
                  className={r.available === 0 ? "danger-text" : "amber-text"}
                >
                  {r.available}
                </strong>
              ),
            },
            {
              title: "Reorder at",
              className: "numeric",
              render: (r) => r.reorderPoint,
            },
            {
              title: "Target",
              className: "numeric",
              render: (r) => r.targetStock,
            },
            {
              title: "On order",
              className: "numeric",
              render: (r) => r.openPurchaseQuantity,
            },
            {
              title: "Suggested",
              className: "numeric",
              render: (r) => <strong>{r.suggestedQuantity}</strong>,
            },
            {
              title: "",
              render: (r) =>
                manager && (
                  <button
                    className="btn small"
                    disabled={busy || r.suggestedQuantity === 0}
                    onClick={() => draftOrder(r)}
                  >
                    Draft purchase
                  </button>
                ),
            },
          ]}
          empty={
            <Empty
              title="Everything is above its reorder point"
              description="Low-stock products will appear here when they need attention."
            />
          }
        />
      </section>
      <p className="page-footnote">
        Suggestions create editable drafts. Nothing is purchased automatically.
        Review prices with your supplier.
      </p>
      {draft && (
        <DocumentEditor
          kind="purchase-order"
          record={draft}
          onClose={() => setDraft(undefined)}
        />
      )}
    </>
  );
}
