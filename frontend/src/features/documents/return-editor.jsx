import { useState } from "react";
import { useApp } from "../../app/workspace-provider";
import { kindLabels } from "./document-labels";
import { FocusedDialog } from "../../shared/ui/focused-dialog";
import { Field } from "../../shared/ui/primitives";
import { getEligibleSources } from "./document-draft";
export function ReturnEditor({ kind, source, record, onClose }) {
  const { data, mutate } = useApp();
  const [sourceId, setSourceId] = useState(
    record?.sourceId ?? source?.id ?? "",
  );
  const [sourceLineId, setSourceLineId] = useState(record?.sourceLineId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sources = getEligibleSources(kind, data.documents);
  const selected = data.documents.find((document) => document.id === sourceId);
  const originalLine = selected?.lines.find((line) => line.id === sourceLineId);
  async function saveReturn(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (!originalLine) throw new Error("Select an original line.");
      const form = new FormData(event.currentTarget);
      await mutate(
        record ? `/documents/${record.id}` : "/documents",
        record ? "PUT" : "POST",
        {
          revision: record?.revision ?? 0,
          data: {
            kind,
            sourceId,
            sourceLineId,
            partyId: selected?.partyId ?? null,
            notes: String(form.get("notes") ?? ""),
            ...(kind === "customer-return"
              ? { disposition: form.get("disposition") }
              : {}),
            // The server allocates the credit and cost from this original line.
            lines: [
              {
                productId: originalLine.productId,
                quantity: Number(form.get("quantity")),
                unitPriceMinor: originalLine.unitPriceMinor,
                discountMinor: 0,
                taxBps: originalLine.taxBps,
              },
            ],
          },
        },
      );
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
      <form onSubmit={saveReturn}>
        {error && (
          <div className="notice danger" role="alert">
            {error}
          </div>
        )}
        <div className="form-grid">
          <div className="span-2">
            <Field label="Source document">
              <select
                value={sourceId}
                required
                onChange={(event) => {
                  setSourceId(event.target.value);
                  setSourceLineId("");
                }}
              >
                <option value="">Select an eligible document</option>
                {sources.map((document) => (
                  <option key={document.id} value={document.id}>
                    {document.number} · {document.partyName}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Original line">
            <select
              value={sourceLineId}
              required
              onChange={(event) => setSourceLineId(event.target.value)}
            >
              <option value="">Select a line</option>
              {selected?.lines.map((line) => (
                <option key={line.id} value={line.id}>
                  {line.sku} · {line.name} ({line.quantity} originally)
                </option>
              ))}
            </select>
          </Field>
          <Field label="Quantity">
            <input
              key={sourceLineId}
              name="quantity"
              type="number"
              min="1"
              step="1"
              defaultValue={record?.lines[0]?.quantity ?? 1}
              required
            />
          </Field>
          {kind === "customer-return" && (
            <Field label="Returned item disposition">
              <select
                name="disposition"
                defaultValue={record?.disposition ?? "restock"}
              >
                <option value="restock">Restock — usable item</option>
                <option value="discard">Discard — no stock added</option>
              </select>
            </Field>
          )}
        </div>
        <Field label="Reason / notes (required)">
          <textarea
            name="notes"
            rows={2}
            defaultValue={record?.notes ?? ""}
            required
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
