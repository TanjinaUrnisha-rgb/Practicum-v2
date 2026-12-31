import { useState } from "react";
import { useApp } from "../../app/workspace-provider";
import {
  ConfirmationDialog,
  FocusedDialog,
} from "../../shared/ui/focused-dialog";
import {
  Badge,
  date,
  Field,
  Icon,
  money,
  Table,
} from "../../shared/ui/primitives";
import { kindLabels } from "./document-labels";
const actionDetails = {
  confirm: {
    label: "Confirm",
    button: "Confirm",
    className: "btn primary",
    destructive: false,
    outcome: "confirm completed",
  },
  issue: {
    label: "Issue",
    button: "Issue sale",
    className: "btn primary",
    destructive: false,
    outcome: "sale issued",
  },
  post: {
    label: "Post",
    button: "Post document",
    className: "btn primary",
    destructive: false,
    outcome: "document posted",
  },
  cancel: {
    label: "Cancel",
    button: "Cancel",
    className: "btn danger",
    destructive: true,
    outcome: "cancel completed",
  },
  close: {
    label: "Close",
    button: "Close",
    className: "btn",
    destructive: false,
    outcome: "close completed",
  },
  submit: {
    label: "Submit",
    button: "Submit",
    className: "btn",
    destructive: false,
    outcome: "submit completed",
  },
  reverse: {
    label: "Reverse",
    button: "Reverse",
    className: "btn danger",
    destructive: true,
    outcome: "reverse completed",
  },
};
function availableActions(document, manager) {
  const { kind, status, reversedBy, reversalOf } = document;
  if (status === "posted" && manager && !reversedBy && !reversalOf) {
    return ["reverse"];
  }
  switch (kind) {
    case "purchase-order":
      if (status === "draft") return ["confirm", "cancel"];
      if (status === "confirmed") return ["cancel", "close"];
      if (status === "partially_received") return ["close"];
      return [];
    case "sales-order":
      if (status === "draft") return ["confirm", "issue", "cancel"];
      if (status === "confirmed") return ["issue", "cancel"];
      return [];
    case "stock-count":
      if (status === "draft") return ["submit", "post", "cancel"];
      if (status === "submitted") return ["post"];
      return [];
    default:
      return status === "draft" ? ["post", "cancel"] : [];
  }
}
export function DocumentDetail({ id, onClose, onEdit, onNew, onOpen }) {
  const { data, manager, mutate, notify } = useApp();
  const document = data.documents.find((entry) => entry.id === id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(null);
  const [closeReason, setCloseReason] = useState("");
  if (!document) return null;
  const { number, revision } = document;
  const invoice = data.invoices.find((entry) => entry.saleId === id);
  const balance = data.balances.find((entry) => entry.id === id);
  const source = data.documents.find((entry) => entry.id === document.sourceId);
  const actions = availableActions(document, manager);
  const commitsPosting = pending === "post" || pending === "issue";
  async function runAction(name) {
    setBusy(true);
    setError("");
    try {
      const reason = closeReason.trim();
      await mutate(`/documents/${id}/${name}`, "POST", {
        revision,
        ...(name === "close" && reason ? { reason } : {}),
      });
      const outcome = actionDetails[name].outcome;
      notify(`${number}: ${outcome}.`);
    } catch (error) {
      setError(error.message);
    } finally {
      setPending(null);
      setBusy(false);
    }
  }
  function closePurchase(event) {
    event.preventDefault();
    void runAction("close");
  }
  return (
    <>
      <FocusedDialog
        title={document.number}
        description={kindLabels[document.kind]}
        busy={busy}
        onClose={onClose}
      >
        {error && (
          <div className="notice danger" role="alert">
            {error}
          </div>
        )}
        <div className="detail-top">
          <Badge value={document.status} />
          <span>{date(document.createdAt)}</span>
        </div>
        <div className="detail-meta">
          <div>
            <span>Counterparty</span>
            <strong>{document.partyName}</strong>
          </div>
          <div>
            <span>Created by</span>
            <strong>{document.actorName}</strong>
          </div>
          {source && (
            <div>
              <span>Source</span>
              <button className="link" onClick={() => onOpen(source.id)}>
                {source.number}
              </button>
            </div>
          )}
          {document.expectedDate && (
            <div>
              <span>Expected delivery</span>
              <strong>{document.expectedDate}</strong>
            </div>
          )}
          {document.disposition && (
            <div>
              <span>Disposition</span>
              <strong>{document.disposition}</strong>
            </div>
          )}
          {document.adjustmentType && (
            <div>
              <span>Adjustment</span>
              <strong>{document.adjustmentType}</strong>
            </div>
          )}
        </div>
        {document.lines.length > 0 && (
          <Table
            label="Document product lines"
            rows={document.lines}
            columns={[
              {
                title: "Product",
                render: (l) => (
                  <>
                    <strong>{l.name}</strong>
                    <small className="block muted mono">{l.sku}</small>
                  </>
                ),
              },
              {
                title: document.kind === "stock-count" ? "Counted" : "Quantity",
                render: (l) => l.quantity,
              },
              { title: "Unit amount", render: (l) => money(l.unitPriceMinor) },
              { title: "Line total", render: (l) => money(l.totalMinor) },
              ...(manager
                ? [
                    {
                      title: "Allocated cost",
                      render: (l) =>
                        ["draft", "confirmed"].includes(document.status)
                          ? "—"
                          : money(l.costMinor),
                    },
                  ]
                : []),
              ...(document.kind === "goods-receipt"
                ? [
                    {
                      title: "Rejected",
                      render: (l) => l.rejectedQuantity ?? 0,
                    },
                  ]
                : []),
            ]}
          />
        )}
        {document.notes && (
          <div className="document-notes">
            <span className="eyebrow">Notes</span>
            <p>{document.notes}</p>
          </div>
        )}
        {document.kind === "settlement" ? (
          <div className="totals">
            <span>
              {document.direction} · {document.method}{" "}
              {document.paymentReference && "· " + document.paymentReference}
            </span>
            <strong>{money(document.amountMinor)}</strong>
          </div>
        ) : (
          [
            "sales-order",
            "purchase-order",
            "goods-receipt",
            "customer-return",
            "supplier-return",
          ].includes(document.kind) && (
            <div className="totals">
              <span>Total including tax</span>
              <strong>{money(document.totalMinor)}</strong>
            </div>
          )
        )}
        {balance && (
          <div className="balance-strip">
            <div>
              Credits<strong>{money(balance.creditMinor)}</strong>
            </div>
            <div>
              Net settled<strong>{money(balance.settledMinor)}</strong>
            </div>
            <div>
              {balance.balanceMinor < 0 ? "Refund obligation" : "Outstanding"}
              <strong>{money(Math.abs(balance.balanceMinor))}</strong>
            </div>
          </div>
        )}
        {(document.reversedBy || document.reversalOf) && (
          <p className="notice">
            This settlement has a linked reversal and is excluded from active
            payment allocations.
          </p>
        )}
        <div className="detail-actions">
          {document.status === "draft" && (
            <button
              className="btn"
              disabled={busy}
              onClick={() => onEdit(document)}
            >
              Edit draft
            </button>
          )}
          {actions.map((action) => (
            <button
              key={action}
              disabled={busy}
              className={actionDetails[action].className}
              onClick={() => setPending(action)}
            >
              {actionDetails[action].button}
            </button>
          ))}
          {manager &&
            document.kind === "purchase-order" &&
            ["confirmed", "partially_received"].includes(document.status) && (
              <button
                className="btn primary"
                onClick={() => onNew("goods-receipt", document)}
              >
                Receive delivery
                <Icon name="arrow" size={16} />
              </button>
            )}
          {manager &&
            document.kind === "sales-order" &&
            document.status === "issued" && (
              <button
                className="btn"
                onClick={() => onNew("customer-return", document)}
              >
                Create return
              </button>
            )}
          {manager &&
            document.kind === "goods-receipt" &&
            document.status === "posted" && (
              <button
                className="btn"
                onClick={() => onNew("supplier-return", document)}
              >
                Return to supplier
              </button>
            )}
          {balance && balance.balanceMinor !== 0 && (
            <button
              className="btn"
              onClick={() => onNew("settlement", document)}
            >
              {balance.balanceMinor < 0 ? "Record refund" : "Record payment"}
            </button>
          )}
          <button
            className="btn"
            onClick={() =>
              window.open(
                "/print/" + (invoice?.id ?? document.id),
                "_blank",
                "noopener,noreferrer",
              )
            }
          >
            <Icon name="file" size={16} />
            {invoice ? "Print invoice" : "Print document"}
          </button>
        </div>
      </FocusedDialog>
      {pending === "close" && (
        <FocusedDialog
          title={`Close ${document.number}?`}
          description="Close the remaining unreceived commitment. Existing receipts stay in history."
          onClose={() => setPending(null)}
          busy={busy}
        >
          <form onSubmit={closePurchase}>
            <Field label="Reason for closing">
              <textarea
                value={closeReason}
                onChange={(e) => setCloseReason(e.target.value)}
                required
                maxLength={200}
              />
            </Field>
            <div className="form-actions">
              <button
                type="button"
                className="btn"
                onClick={() => setPending(null)}
              >
                Cancel
              </button>
              <button className="btn primary" disabled={busy}>
                Close purchase order
              </button>
            </div>
          </form>
        </FocusedDialog>
      )}
      {pending && pending !== "close" && (
        <ConfirmationDialog
          title={`${actionDetails[pending].label} ${document.number}?`}
          description={
            commitsPosting
              ? "This commits the document and any stock or money effects. Posted records are preserved; corrections require a linked business document."
              : "Review the document before continuing. This action will be recorded in history."
          }
          confirmText={actionDetails[pending].label}
          intent={actionDetails[pending].destructive ? "danger" : "primary"}
          busy={busy}
          onCancel={() => setPending(null)}
          onConfirm={() => runAction(pending)}
        />
      )}
    </>
  );
}
