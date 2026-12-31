import { useState } from "react";
import { useApp } from "../../app/workspace-provider";
import { kindLabels } from "./document-labels";
import { FocusedDialog } from "../../shared/ui/focused-dialog";
import { Field, Icon, money } from "../../shared/ui/primitives";
import {
  buildDocumentDraft,
  copyDraftLine,
  createDraftLine,
  getEligibleSources,
  getReceiptDraftLines,
} from "./document-draft";
import { DocumentLines } from "./document-lines";
import { ReturnEditor } from "./return-editor";
import { PaymentEditor } from "./payment-editor";
export function DocumentEditor(props) {
  if (props.kind === "settlement") {
    return (
      <PaymentEditor
        onClose={props.onClose}
        source={props.source}
        record={props.record}
      />
    );
  }
  if (props.kind === "customer-return" || props.kind === "supplier-return") {
    return <ReturnEditor {...props} kind={props.kind} />;
  }
  return <StockDocumentEditor {...props} />;
}
function StockDocumentEditor({
  kind,
  onClose,
  source: initialSource,
  record,
  initialProductId,
}) {
  const { data, manager, mutate } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sourceId, setSourceId] = useState(
    record?.sourceId ?? initialSource?.id ?? "",
  );
  const [partyId, setPartyId] = useState(
    record?.partyId ?? initialSource?.partyId ?? "",
  );
  const [adjustmentType, setAdjustmentType] = useState(
    record?.adjustmentType ?? "opening",
  );
  const [lines, setLines] = useState(() => {
    if (record) return record.lines.map(copyDraftLine);
    if (initialSource && kind === "goods-receipt") {
      return getReceiptDraftLines(initialSource);
    }
    return [makeLine(initialProductId)];
  });
  const isReceipt = kind === "goods-receipt";
  const isPurchaseOrder = kind === "purchase-order";
  const isSalesOrder = kind === "sales-order";
  const notesRequired = kind === "adjustment" || kind === "stock-count";
  const showsTotal = isSalesOrder || isPurchaseOrder || isReceipt;
  const eligibleSources = getEligibleSources(kind, data.documents);
  const eligibleParties = data.parties.filter(
    (party) =>
      party.kind === (isPurchaseOrder ? "supplier" : "customer") &&
      party.status === "active",
  );
  const netTotal = lines.reduce(
    (total, line) =>
      total +
      Number(line.quantity) * Number(line.price) -
      Number(line.discount),
    0,
  );
  function makeLine(productId = "") {
    const product = data.products.find((entry) => entry.id === productId);
    return createDraftLine(
      kind,
      data.settings.defaultTaxBps,
      productId,
      product,
    );
  }
  function selectSource(documentId) {
    setSourceId(documentId);
    const source = data.documents.find(
      (document) => document.id === documentId,
    );
    if (!source) return;
    setPartyId(source.partyId ?? "");
    if (isReceipt) setLines(getReceiptDraftLines(source));
  }
  function updateLine(index, field, value) {
    setLines((currentLines) =>
      currentLines.map((line, lineIndex) => {
        if (lineIndex !== index) return line;
        if (field === "productId") {
          return { ...makeLine(value), quantity: line.quantity };
        }
        return { ...line, [field]: value };
      }),
    );
  }
  function addLine() {
    setLines((currentLines) => [...currentLines, makeLine()]);
  }
  function removeLine(index) {
    setLines((currentLines) =>
      currentLines.filter((_, lineIndex) => lineIndex !== index),
    );
  }
  function scanProduct(event) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const input = event.currentTarget;
    const code = input.value.trim();
    const sku = code.toLowerCase();
    const product = data.products.find(
      (entry) => entry.barcode === code || entry.sku.toLowerCase() === sku,
    );
    if (!product) {
      setError("No product matches that barcode or SKU.");
      return;
    }
    setError("");
    setLines((currentLines) => {
      const existingLine = currentLines.find(
        (line) => line.productId === product.id,
      );
      if (!existingLine) {
        return [
          ...currentLines.filter((line) => line.productId),
          makeLine(product.id),
        ];
      }
      return currentLines.map((line) =>
        line === existingLine
          ? { ...line, quantity: String(Number(line.quantity) + 1) }
          : line,
      );
    });
    input.value = "";
  }
  async function saveDraft(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const draft = buildDocumentDraft(new FormData(event.currentTarget), {
        kind,
        partyId,
        sourceId,
        adjustmentType,
        lines,
      });
      const path = record ? `/documents/${record.id}` : "/documents";
      const method = record ? "PUT" : "POST";
      await mutate(path, method, {
        data: draft,
        revision: record?.revision ?? 0,
      });
      onClose();
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <FocusedDialog
      title={`${record ? "Edit" : "New"} ${kindLabels[kind].toLowerCase()}`}
      description="Saved as a draft. Review it before confirming or posting."
      onClose={onClose}
      busy={busy}
    >
      <form onSubmit={saveDraft}>
        {error && (
          <div className="notice danger" role="alert">
            {error}
          </div>
        )}
        <div className="form-grid">
          {isReceipt && (
            <div className="span-2">
              <Field label="Source document">
                <select
                  value={sourceId}
                  onChange={(e) => selectSource(e.target.value)}
                  required
                >
                  <option value="">Select an eligible document</option>
                  {eligibleSources.map((document) => (
                    <option key={document.id} value={document.id}>
                      {document.number} · {document.partyName}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          )}
          {(isPurchaseOrder || isSalesOrder) && (
            <Field label={isPurchaseOrder ? "Supplier" : "Customer"}>
              <select
                value={partyId}
                onChange={(e) => setPartyId(e.target.value)}
                required={isPurchaseOrder}
              >
                <option value="">
                  {isSalesOrder ? "Walk-in customer" : "Select supplier"}
                </option>
                {eligibleParties.map((party) => (
                  <option key={party.id} value={party.id}>
                    {party.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {isPurchaseOrder && (
            <Field label="Expected delivery">
              <input
                name="expectedDate"
                type="date"
                defaultValue={record?.expectedDate ?? ""}
              />
            </Field>
          )}
          {kind === "adjustment" && (
            <div className="span-2">
              <Field
                label="Adjustment type"
                hint="Opening is for new SKUs only. Count correction sets usable physical quantity."
              >
                <select
                  value={adjustmentType}
                  onChange={(e) => setAdjustmentType(e.target.value)}
                >
                  <option value="opening">Opening stock</option>
                  <option value="loss">Damage or loss</option>
                  <option value="correction">Set counted stock</option>
                </select>
              </Field>
            </div>
          )}
        </div>
        <section className="line-editor">
          <div className="section-heading">
            <h3>
              {kind === "stock-count"
                ? "Counted usable stock"
                : "Product lines"}
            </h3>
            {!isReceipt && (
              <button type="button" className="text-btn" onClick={addLine}>
                <Icon name="plus" size={15} />
                Add line
              </button>
            )}
          </div>
          <DocumentLines
            lines={lines}
            products={data.products}
            kind={kind}
            adjustmentType={adjustmentType}
            manager={manager}
            onUpdate={updateLine}
            onRemove={removeLine}
          />
          {isSalesOrder && (
            <div className="scan-field">
              <Field
                label="Scan barcode or enter SKU"
                hint="Scan and press Enter. Manual selection is always available."
              >
                <input placeholder="Scan a product…" onKeyDown={scanProduct} />
              </Field>
            </div>
          )}
          {showsTotal && (
            <div className="draft-total">
              Net before tax{" "}
              <strong>{money(Math.round(netTotal * 100))}</strong>
            </div>
          )}
        </section>
        <Field label={notesRequired ? "Reason / notes (required)" : "Notes"}>
          <textarea
            name="notes"
            rows={2}
            defaultValue={record?.notes ?? ""}
            required={notesRequired}
            placeholder="Reference, delivery details, or reason for this change"
          />
        </Field>
        <div className="form-actions">
          <button
            type="button"
            className="btn"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? "Saving…" : "Save draft"}
          </button>
        </div>
      </form>
    </FocusedDialog>
  );
}
