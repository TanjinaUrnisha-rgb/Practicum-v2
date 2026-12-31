import { useApp } from "../../app/workspace-provider";
import { RecordEditor } from "../../shared/ui/record-editor";
import { Field } from "../../shared/ui/primitives";
export function StaffEditor({ record, onClose }) {
  const { mutate } = useApp();
  const initial = record;
  return (
    <RecordEditor
      kind="staff"
      statuses={["active", "suspended"]}
      resource="staff"
      record={record}
      onClose={onClose}
      onSave={mutate}
      fields={(readField) => {
        return {
          email: readField("email"),
          role: readField("role"),
          ...(readField("password") ? { password: readField("password") } : {}),
        };
      }}
    >
      <>
        <Field label="Email">
          <input
            name="email"
            type="email"
            defaultValue={initial?.email ?? ""}
            required
          />
        </Field>
        <Field label="Role">
          <select name="role" defaultValue={initial?.role ?? "clerk"}>
            <option value="clerk">Clerk</option>
            <option value="manager">Manager</option>
            <option value="admin">Admin</option>
          </select>
        </Field>
        <div className="span-2">
          <Field
            label={
              record
                ? "New password (leave empty to keep)"
                : "Temporary password"
            }
            hint="At least 12 characters. Role, status, or password changes revoke existing sessions."
          >
            <input
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={12}
              required={!record}
            />
          </Field>
        </div>
      </>
    </RecordEditor>
  );
}
