import { useApp } from "../../app/workspace-provider";
import { RecordList } from "../../shared/ui/record-list";
import { StaffEditor } from "./staff-editor";
export function StaffPage() {
  const { data, admin } = useApp();
  return (
    <RecordList
      kind="staff"
      title="Staff & access"
      description="Give every team member the right access."
      records={data.staff}
      subtitle={(r) => r.email}
      allowed={admin}
      notice={
        <div className="notice">
          Admins manage access and settings. Managers handle costs, purchases
          and stock posting. Clerks handle ordinary sales and customer records.
          Role, status and password changes revoke existing sessions.
        </div>
      }
      columns={[
        {
          title: "Role",
          render: (r) => <span className="role-pill">{r.role}</span>,
        },
      ]}
      editor={(record, onClose) => (
        <StaffEditor record={record} onClose={onClose} />
      )}
    />
  );
}
