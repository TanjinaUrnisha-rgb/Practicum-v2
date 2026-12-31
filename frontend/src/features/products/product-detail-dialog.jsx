import { useState } from "react";
import { useApp } from "../../app/workspace-provider";
import { FocusedDialog } from "../../shared/ui/focused-dialog";
import {
  Badge,
  date,
  money,
  Pager,
  ProductArt,
  Table,
} from "../../shared/ui/primitives";
export function ProductDetailDialog({ id, onClose, onEdit }) {
  const { data, manager, mutate } = useApp();
  const p = data.products.find((p) => p.id === id);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const rows = data.movements.filter((m) => m.productId === p.id);
  async function upload(file) {
    setBusy(true);
    setError("");
    try {
      await mutate(`/products/${id}/images`, "POST", file);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function editImage(imageId, action) {
    setBusy(true);
    setError("");
    try {
      await mutate(`/products/${id}/images/${imageId}`, "PATCH", { action });
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <FocusedDialog
      title={p.name}
      description={p.sku}
      onClose={onClose}
      busy={busy}
    >
      {error && <div className="notice danger">{error}</div>}
      <div className="product-detail-hero">
        <ProductArt sku={p.sku} imageId={p.imageIds[0]} />
        <div>
          <Badge value={p.status} />
          <p>{p.description || "No description added."}</p>
          <small>
            {p.baseUnit} · {p.barcode ?? "No barcode"}
          </small>
        </div>
      </div>
      <div className="mini-stats">
        <div>
          Physical<strong>{p.stockQuantity}</strong>
        </div>
        <div>
          Reserved<strong>{p.reservedQuantity}</strong>
        </div>
        <div>
          Available<strong>{p.stockQuantity - p.reservedQuantity}</strong>
        </div>
        {manager && (
          <div>
            Stock value<strong>{money(p.stockValueMinor)}</strong>
          </div>
        )}
      </div>
      <div className="detail-meta">
        <div>
          <span>Sale price</span>
          <strong>{money(p.salePriceMinor)}</strong>
        </div>
        <div>
          <span>Reorder point / target</span>
          <strong>
            {p.reorderPoint} / {p.targetStock}
          </strong>
        </div>
        <div>
          <span>Category</span>
          <strong>
            {data.categories.find((c) => c.id === p.categoryId)?.name ??
              "Uncategorized"}
          </strong>
        </div>
        <div>
          <span>Preferred supplier</span>
          <strong>
            {data.parties.find((s) => s.id === p.preferredSupplierId)?.name ??
              "—"}
          </strong>
        </div>
      </div>
      {manager && (
        <>
          <div className="section-heading">
            <h3>Product images</h3>
            <label className="btn small">
              {busy ? "Uploading…" : "Add image"}
              <input
                className="sr-only"
                aria-label="Upload product image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={busy}
                onChange={(e) => {
                  if (e.target.files?.[0]) upload(e.target.files[0]);
                }}
              />
            </label>
          </div>
          <div className="image-gallery">
            {p.imageIds.map((imageId, index) => (
              <div key={imageId}>
                <ProductArt sku={p.sku} imageId={imageId} />
                <small>
                  {index === 0 ? "Primary" : "Image " + (index + 1)}
                </small>
                <button
                  className="link"
                  disabled={busy}
                  onClick={() => editImage(imageId, "primary")}
                >
                  Set primary
                </button>
                <button
                  className="link danger-text"
                  disabled={busy}
                  onClick={() => editImage(imageId, "remove")}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="section-heading">
        <h3>Movement history</h3>
        <span className="muted">{rows.length} records</span>
      </div>
      <Table
        label="Product movement history"
        rows={rows.slice((page - 1) * 8, page * 8)}
        columns={[
          { title: "Date", render: (m) => date(m.postedAt) },
          {
            title: "Document",
            render: (m) => <span className="mono">{m.sourceNumber}</span>,
          },
          {
            title: "Change",
            render: (m) => (
              <span
                className={m.quantityDelta > 0 ? "positive" : "danger-text"}
              >
                {m.quantityDelta > 0 ? "+" : ""}
                {m.quantityDelta}
              </span>
            ),
          },
          { title: "After", render: (m) => m.quantityAfter },
          {
            title: "Actor / reason",
            render: (m) => (
              <>
                {m.actorName}
                <small className="block muted">{m.reason}</small>
              </>
            ),
          },
        ]}
      />
      <Pager page={page} total={rows.length} pageSize={8} onPage={setPage} />
      {manager && (
        <div className="form-actions">
          <button className="btn primary" onClick={() => onEdit(p)}>
            Edit product
          </button>
        </div>
      )}
    </FocusedDialog>
  );
}
