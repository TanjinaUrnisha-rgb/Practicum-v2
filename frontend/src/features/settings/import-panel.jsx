import { useRef, useState } from "react";
import { useApp } from "../../app/workspace-provider";
import { api } from "../../shared/http/client";
import { parseCSV } from "../../shared/lib/csv";
import { priceToMinor } from "../../shared/lib/price-display";
import { Field, Icon, Table } from "../../shared/ui/primitives";
const csvHeaders = {
  products:
    "name,sku,salePrice,barcode,baseUnit,reorderPoint,targetStock,categoryId,preferredSupplierId",
  opening: "sku,quantity,unitCost",
};
function parseImportRows(text, mode) {
  return parseCSV(text).map((row, index) => {
    const rowNumber = index + 2;
    if (mode === "opening") {
      const unitCostMinor = priceToMinor(row.unitCost ?? "");
      if (unitCostMinor === null) {
        throw new Error(`Row ${rowNumber}: invalid unitCost.`);
      }
      return {
        sku: row.sku,
        quantity: Number(row.quantity),
        unitCostMinor,
      };
    }
    const salePriceMinor = priceToMinor(row.salePrice ?? "");
    if (salePriceMinor === null) {
      throw new Error(`Row ${rowNumber}: invalid salePrice.`);
    }
    return {
      name: row.name,
      sku: row.sku,
      salePriceMinor,
      barcode: row.barcode || undefined,
      baseUnit: row.baseUnit || "piece",
      reorderPoint: Number(row.reorderPoint || 0),
      targetStock: Number(row.targetStock || 0),
      categoryId: row.categoryId || null,
      preferredSupplierId: row.preferredSupplierId || null,
    };
  });
}
export function ImportPanel() {
  const { mutate, notify } = useApp();
  const [mode, setMode] = useState("products");
  const [rows, setRows] = useState([]);
  const [preview, setPreview] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const previewRequest = useRef(0);
  function clearPreview() {
    setRows([]);
    setPreview([]);
  }
  function changeMode(event) {
    previewRequest.current++;
    setPreviewLoading(false);
    const selectedMode = event.target.value;
    setMode(selectedMode === "opening" ? "opening" : "products");
    clearPreview();
    setError("");
  }
  async function selectFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const request = ++previewRequest.current;
    setPreviewLoading(true);
    setError("");
    clearPreview();
    try {
      const importRows = parseImportRows(await file.text(), mode);
      if (request !== previewRequest.current) return;
      setRows(importRows);
      const result = await api(`/imports/${mode}/preview`, "POST", importRows);
      if (request === previewRequest.current) setPreview(result);
    } catch (error) {
      if (request === previewRequest.current) setError(error.message);
    } finally {
      if (request === previewRequest.current) setPreviewLoading(false);
    }
  }
  async function commit() {
    setBusy(true);
    setError("");
    try {
      await mutate(`/imports/${mode}/commit`, "POST", rows);
      notify(`${rows.length} rows imported successfully.`);
      clearPreview();
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel settings-panel">
      <div className="section-heading">
        <div>
          <h2>CSV imports</h2>
          <p>
            Preview every row before committing. Imports never overwrite
            existing stock.
          </p>
        </div>
        <Icon name="file" size={24} />
      </div>
      {error && (
        <div className="notice danger" role="alert">
          {error}
        </div>
      )}
      <div className="form-grid">
        <Field label="Import type">
          <select value={mode} onChange={changeMode} disabled={busy}>
            <option value="products">New product masters</option>
            <option value="opening">Opening stock documents</option>
          </select>
        </Field>
        <Field label="CSV file">
          <input
            key={mode}
            type="file"
            accept=".csv,text/csv"
            disabled={busy || previewLoading}
            onChange={selectFile}
          />
        </Field>
      </div>
      {previewLoading && <p role="status">Checking import rows…</p>}
      <div className="import-template">
        <strong>CSV headers</strong>
        <code>{csvHeaders[mode]}</code>
        <small>
          Money columns use BDT with up to two decimals. Opening imports require
          untouched SKUs and explicit opening costs.
        </small>
      </div>
      {preview.length > 0 && (
        <>
          <Table
            label="Import preview"
            rows={preview}
            columns={[
              { title: "Row", render: (entry) => entry.row },
              { title: "SKU", render: (entry) => entry.data.sku },
              {
                title: "Validation",
                render: (entry) =>
                  entry.errors.length ? (
                    <span className="danger-text">
                      {entry.errors.join("; ")}
                    </span>
                  ) : (
                    <span className="positive">Ready</span>
                  ),
              },
            ]}
          />
          <div className="form-actions">
            <button
              className="btn primary"
              disabled={
                busy ||
                previewLoading ||
                rows.length === 0 ||
                preview.some((entry) => entry.errors.length)
              }
              onClick={commit}
            >
              {busy ? "Importing…" : `Commit ${preview.length} rows`}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
