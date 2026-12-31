import { useParams } from "react-router-dom";
import { useApp } from "../../app/workspace-provider";
import { date, money } from "../../shared/ui/primitives";
import { kindLabels } from "./document-labels";
export function PrintDocumentPage() {
  const { id } = useParams();
  const { data } = useApp();
  const invoice = data.invoices.find((i) => i.id === id);
  const doc = data.documents.find((d) => d.id === id);
  const settings = invoice?.business ?? data.settings;
  if (!invoice && !doc)
    return (
      <main className="print-view">
        <h1>Document unavailable</h1>
        <p>The document is missing or your account does not have access.</p>
      </main>
    );
  const lines = invoice?.lines ?? doc.lines;
  return (
    <main className="print-view">
      <div className="print-controls">
        <button className="btn primary" onClick={() => window.print()}>
          Print / save PDF
        </button>
        <button className="btn" onClick={() => window.close()}>
          Close
        </button>
      </div>
      <div className="print-brand">
        <div>
          <span className="eyebrow">{settings.name}</span>
          <h1>{invoice ? "Invoice" : kindLabels[doc.kind]}</h1>
        </div>
        <div>
          <strong>{invoice?.number ?? doc.number}</strong>
          <p>{date(invoice?.issuedAt ?? doc.createdAt)}</p>
        </div>
      </div>
      <div className="print-parties">
        <div>
          <small>FROM</small>
          <strong>{settings.name}</strong>
          <p>{settings.address}</p>
          <p>
            {settings.email} {settings.phone}
          </p>
        </div>
        <div>
          <small>{invoice ? "BILL TO" : "COUNTERPARTY"}</small>
          <strong>{invoice?.customerName ?? doc.partyName}</strong>
          <p>
            {invoice
              ? "Sale " + invoice.saleNumber
              : doc.status.replaceAll("_", " ")}
          </p>
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th>Item / SKU</th>
            <th>Quantity</th>
            <th>Unit amount</th>
            <th>Discount</th>
            <th>Tax</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.id}>
              <td>
                <strong>{l.name}</strong>
                <small className="block mono">{l.sku}</small>
              </td>
              <td>{l.quantity}</td>
              <td>{money(l.unitPriceMinor)}</td>
              <td>{money(l.discountMinor)}</td>
              <td>{money(l.taxMinor)}</td>
              <td>{money(l.totalMinor)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="print-total">
        <span>
          {doc?.kind === "settlement" ? "Payment amount" : "Total (BDT)"}
        </span>
        <strong>
          {money(invoice?.totalMinor ?? doc.amountMinor ?? doc.totalMinor)}
        </strong>
      </div>
      {doc?.notes && (
        <div className="document-notes">
          <strong>Notes</strong>
          <p>{doc.notes}</p>
        </div>
      )}
      <div className="print-footer">
        <p>
          {invoice
            ? "Issuance records the sale. Payment is tracked separately."
            : "This document preserves its recorded business history."}
        </p>
        <small>Stockroom · All amounts in BDT · Display time Asia/Dhaka</small>
      </div>
    </main>
  );
}
