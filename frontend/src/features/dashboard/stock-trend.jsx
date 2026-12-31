import { integer } from "../../shared/ui/primitives";
const daysToShow = 7;
export function stockByDay(movements, today) {
  const dayFormat = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Dhaka",
  });
  const businessToday = dayFormat.format(today);
  const noon = new Date(businessToday + "T12:00:00+06:00");
  return Array.from({ length: daysToShow }, (_, index) => {
    const day = new Date(noon);
    day.setUTCDate(day.getUTCDate() - (daysToShow - 1 - index));
    const cutoff = new Date(
      dayFormat.format(day) + "T23:59:59.999+06:00",
    ).toISOString();
    const units = movements
      .filter((movement) => movement.postedAt <= cutoff)
      .reduce((total, movement) => total + movement.quantityDelta, 0);
    return {
      label: day.toLocaleDateString("en", {
        weekday: "short",
        timeZone: "Asia/Dhaka",
      }),
      units,
    };
  });
}
export function StockTrend({ movements, stats, today }) {
  const points = stockByDay(movements, today);
  const maxUnits = Math.max(...points.map((point) => point.units), 1);
  return (
    <section className="panel trend-panel">
      <div className="section-heading">
        <div>
          <h2>Stock at a glance</h2>
          <p>Total usable units over the last seven days</p>
        </div>
        <span className="period-pill">Last 7 days</span>
      </div>
      <div className="chart-top">
        <strong>{integer(stats.physical)}</strong>
        <span>physical units today</span>
        <div className="chart-legend">
          <i />
          Physical stock
        </div>
      </div>
      <div className="stock-chart">
        <div className="chart-lines">
          <span>{integer(maxUnits)}</span>
          <span>{integer(Math.round(maxUnits / 2))}</span>
          <span>0</span>
        </div>
        <div className="chart-bars">
          {points.map((point, index) => (
            <div className="chart-column" key={index}>
              <div
                className={
                  "chart-bar " + (index === points.length - 1 ? "today" : "")
                }
                style={{
                  height: `${Math.max(3, (point.units / maxUnits) * 100)}%`,
                }}
                title={`${point.label}: ${point.units} units`}
              >
                <span>{point.units}</span>
              </div>
              <small>{point.label}</small>
            </div>
          ))}
        </div>
      </div>
      <div className="trend-footer">
        <span>
          <i className="status-dot" />
          {stats.available} available to sell
        </span>
        <span>{stats.reserved} reserved for orders</span>
      </div>
    </section>
  );
}
