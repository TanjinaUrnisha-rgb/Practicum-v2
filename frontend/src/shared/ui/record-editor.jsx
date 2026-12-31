import { useState } from "react";
import { FocusedDialog } from "./focused-dialog";
import { Field } from "./primitives";
export function RecordEditor({
  kind,
  statuses = ["active", "inactive"],
  record,
  onClose,
  resource,
  fields,
  children,
  onSave,
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const form = new FormData(event.currentTarget);
      const readField = (key) => String(form.get(key) ?? "");
      const payload = {
        name: readField("name"),
        status: readField("status") || "active",
        ...fields?.(readField),
      };
      await onSave(
        "/" + resource + (record ? "/" + record.id : ""),
        record ? "PUT" : "POST",
        { data: payload, revision: record?.revision ?? 0 },
      );
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <FocusedDialog
      title={`${record ? "Edit" : "New"} ${kind}`}
      description="Keep your business records clear and up to date."
      onClose={onClose}
      busy={busy}
    >
      <form onSubmit={save}>
        {error && (
          <div className="notice danger" role="alert">
            {error}
          </div>
        )}
        <div className="form-grid">
          <Field label="Name">
            <input
              name="name"
              defaultValue={record?.name ?? ""}
              required
              maxLength={180}
            />
          </Field>
          <Field label="Status">
            <select name="status" defaultValue={record?.status ?? "active"}>
              {statuses.map((status) => (
                <option key={status} value={status}>
                  {status[0].toUpperCase() + status.slice(1)}
                </option>
              ))}
            </select>
          </Field>
          {children}
        </div>
        <div className="form-actions">
          <button
            className="btn"
            type="button"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? "Saving…" : record ? "Save changes" : "Create " + kind}
          </button>
        </div>
      </form>
    </FocusedDialog>
  );
}
