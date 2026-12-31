import { useApp } from "../../app/workspace-provider";
import { RecordEditor } from "../../shared/ui/record-editor";
import { Field } from "../../shared/ui/primitives";
export function PartyEditor({ kind, record, onClose }) {
  const { mutate } = useApp();
  const initial = record;
  return (
    <RecordEditor
      kind={kind}
      resource="parties"
      record={record}
      onClose={onClose}
      onSave={mutate}
      fields={(readField) => {
        return {
          kind,
          code: readField("code"),
          email: readField("email"),
          phone: readField("phone"),
          address: readField("address"),
          notes: readField("notes"),
        };
      }}
    >
      <>
        <Field label="Code">
          <input
            name="code"
            defaultValue={initial?.code ?? ""}
            required
            placeholder={kind === "supplier" ? "SUP-001" : "CUS-001"}
          />
        </Field>
        <Field label="Email">
          <input
            name="email"
            type="email"
            defaultValue={initial?.email ?? ""}
          />
        </Field>
        <Field label="Phone">
          <input name="phone" defaultValue={initial?.phone ?? ""} />
        </Field>
        <Field label="Address">
          <input name="address" defaultValue={initial?.address ?? ""} />
        </Field>
        <div className="span-2">
          <Field label="Notes">
            <textarea name="notes" defaultValue={initial?.notes ?? ""} />
          </Field>
        </div>
      </>
    </RecordEditor>
  );
}
