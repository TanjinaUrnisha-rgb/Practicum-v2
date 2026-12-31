import { Field } from "../../shared/ui/primitives";
export function DocumentLines({
  lines,
  products,
  kind,
  adjustmentType,
  manager,
  onUpdate,
  onRemove,
}) {
  const isSalesOrder = kind === "sales-order";
  const isReceipt = kind === "goods-receipt";
  const isCount = kind === "stock-count";
  const isAdjustment = kind === "adjustment";
  const productLocked = isReceipt;
  const countsStock =
    isCount || (isAdjustment && adjustmentType === "correction");
  const minimumQuantity = isCount || isAdjustment || isReceipt ? 0 : 1;
  const canEditDiscountAndTax =
    manager && (isSalesOrder || kind === "purchase-order" || isReceipt);
  const canRemoveLine = lines.length > 1;
  return (
    <>
      {lines.map((line, index) => (
        <div className="document-line" key={index}>
          <Field label="Product">
            <select
              value={line.productId}
              onChange={(event) =>
                onUpdate(index, "productId", event.target.value)
              }
              required
              disabled={productLocked}
            >
              <option value="">Select product</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.sku} · {product.name} (
                  {product.stockQuantity - product.reservedQuantity} available)
                </option>
              ))}
            </select>
          </Field>
          <Field label={countsStock ? "Counted qty" : "Quantity"}>
            <input
              type="number"
              min={minimumQuantity}
              step="1"
              value={line.quantity}
              onChange={(event) =>
                onUpdate(index, "quantity", event.target.value)
              }
              required
            />
          </Field>
          <Field label={isSalesOrder ? "Unit price (BDT)" : "Unit cost (BDT)"}>
            <input
              type="number"
              min="0"
              step="0.01"
              value={line.price}
              readOnly={!manager && isSalesOrder}
              onChange={(event) => onUpdate(index, "price", event.target.value)}
              required
            />
          </Field>

          {canEditDiscountAndTax && (
            <>
              <Field label="Line discount">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={line.discount}
                  onChange={(event) =>
                    onUpdate(index, "discount", event.target.value)
                  }
                />
              </Field>
              <Field label="Tax %">
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={line.tax}
                  onChange={(event) =>
                    onUpdate(index, "tax", event.target.value)
                  }
                />
              </Field>
            </>
          )}
          {isReceipt && (
            <Field label="Rejected qty">
              <input
                type="number"
                min="0"
                step="1"
                value={line.rejected}
                onChange={(event) =>
                  onUpdate(index, "rejected", event.target.value)
                }
              />
            </Field>
          )}
          {canRemoveLine && (
            <button
              type="button"
              className="icon-btn remove-line"
              aria-label={`Remove line ${index + 1}`}
              onClick={() => onRemove(index)}
            >
              ×
            </button>
          )}
        </div>
      ))}
    </>
  );
}
