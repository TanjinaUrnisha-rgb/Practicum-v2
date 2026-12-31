import { useState } from "react";
import { useApp } from "../../app/workspace-provider";
import { priceToMinor } from "../../shared/lib/price-display";
import { FocusedDialog } from "../../shared/ui/focused-dialog";
import { Field, money } from "../../shared/ui/primitives";
import { getEligibleSources } from "./document-draft";
export function PaymentEditor({ onClose, source, record }) {
  const { data, manager, mutate } = useApp();
  const [sourceId, setSourceId] = useState(
    record?.sourceId ?? source?.id ?? "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sources = getEligibleSources("settlement", data.documents);
  const selected = data.documents.find((document) => document.id === sourceId);
  const balance = data.balances.find((entry) => entry.id === sourceId);
  const amountMinor =
    record?.amountMinor || (balance ? Math.abs(balance.balanceMinor) : null);
  let direction = balance?.normalDirection ?? "incoming";
  if (balance && balance.balanceMinor < 0) {
    direction = direction === "incoming" ? "outgoing" : "incoming";
  }
  direction = record?.direction ?? direction;
  async function savePayment(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const form = new FormData(event.currentTarget);
      const amountMinor = priceToMinor(String(form.get("amount") ?? ""));
      if (amountMinor === null || amountMinor <= 0) {
        throw new Error("Enter a positive payment amount.");
      }
      await mutate(
        record ? `/documents/${record.id}` : "/documents",
        record ? "PUT" : "POST",
        {
          revision: record?.revision ?? 0,
          data: {
            kind: "settlement",
            sourceId,
            partyId: selected?.partyId ?? record?.partyId ?? null,
            amountMinor,
            direction: form.get("direction"),
            method: form.get("method"),
            paymentReference: form.get("paymentReference"),
            notes: form.get("notes"),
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
      title={record ? "Edit payment" : "New payment"}
      description="Saved as a draft. Review it before confirming or posting."
      onClose={onClose}
      busy={busy}
    >
      <form onSubmit={savePayment}>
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
                onChange={(event) => setSourceId(event.target.value)}
                required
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
          <div className="span-2 notice">
            {balance
              ? `Outstanding: ${money(balance.balanceMinor)}${balance.balanceMinor < 0 ? " — refund obligation" : ""}`
              : "Select the sale or receipt being settled."}
          </div>
          <Field label="Amount (BDT)">
            <input
              key={sourceId}
              name="amount"
              type="number"
              min="0.01"
              step="0.01"
              defaultValue={amountMinor === null ? "" : amountMinor / 100}
              required
            />
          </Field>
          <Field label="Direction">
            <select key={sourceId} name="direction" defaultValue={direction}>
              <option value="incoming">Incoming</option>
              {manager && <option value="outgoing">Outgoing</option>}
            </select>
          </Field>
          <Field label="Method">
            <select name="method" defaultValue={record?.method ?? "cash"}>
              <option value="cash">Cash</option>
              <option value="bank">Bank</option>
              <option value="reference">Payment reference</option>
            </select>
          </Field>
          <Field label="Reference">
            <input
              name="paymentReference"
              defaultValue={record?.paymentReference ?? ""}
            />
          </Field>
        </div>
        <Field label="Notes">
          <textarea
            name="notes"
            rows={2}
            defaultValue={record?.notes ?? ""}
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
