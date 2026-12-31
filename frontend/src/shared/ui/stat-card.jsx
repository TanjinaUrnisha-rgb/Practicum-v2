import { Icon } from "./primitives";
export function StatCard({ label, value, icon, tone = "green", note }) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{label}</span>
        <div className={"stat-icon " + tone}>
          <Icon name={icon} size={19} />
        </div>
      </div>
      <strong className="stat-value">{value}</strong>
      <small>{note ?? "Current workspace totals"}</small>
    </div>
  );
}
