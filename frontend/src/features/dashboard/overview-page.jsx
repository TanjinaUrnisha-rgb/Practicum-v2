import { Link } from "react-router-dom";
import { useApp } from "../../app/workspace-provider";
import {
  Badge,
  date,
  Empty,
  Icon,
  integer,
  money,
  ProductArt,
} from "../../shared/ui/primitives";
import { StatCard } from "../../shared/ui/stat-card";
import { StockTrend } from "./stock-trend";
const dhakaHour = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  hourCycle: "h23",
  timeZone: "Asia/Dhaka",
});
function getGreeting(now) {
  const hour = Number(dhakaHour.format(now));
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}
export function OverviewPage() {
  const { data, user, manager } = useApp();
  const now = new Date();
  const greeting = getGreeting(now);
  const movements = data.movements.slice(0, 5);
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">A little clarity for your day</div>
          <h1>
            {greeting}, {user.name.split(" ")[0]}
            <span className="greeting-dot">.</span>
          </h1>
          <p>Here’s what’s happening in your stockroom today.</p>
        </div>
        <Link className="btn primary" to="/sales">
          <Icon name="plus" size={18} />
          Create a sale
        </Link>
      </div>
      <div className="stats-grid">
        <StatCard
          label={manager ? "Inventory value" : "Available units"}
          value={
            manager
              ? money(data.stats.valueMinor)
              : integer(data.stats.available)
          }
          icon="wallet"
          note={manager ? "Moving weighted-average cost" : "Ready to sell"}
        />
        <StatCard
          label="Products in stock"
          value={String(
            data.products.filter((product) => product.stockQuantity > 0).length,
          )}
          icon="box"
          note={`${data.stats.products} products in your catalogue`}
        />
        <StatCard
          label="Need restocking"
          value={String(data.stats.lowStock)}
          icon="alert"
          tone="amber"
          note="At or below reorder point"
        />
        <StatCard
          label={manager ? "Open purchase orders" : "Open sales orders"}
          value={String(
            manager ? data.stats.openPurchases : data.stats.openSales,
          )}
          icon="bag"
          note={
            manager ? "Deliveries still expected" : "Stock currently reserved"
          }
        />
      </div>
      <div className="dashboard-grid">
        <StockTrend movements={data.movements} stats={data.stats} today={now} />
        <section className="panel attention-panel">
          <div className="section-heading">
            <div>
              <h2>A little attention</h2>
              <p>Items ready for your next move</p>
            </div>
            <div className="attention-icon">
              <Icon name="alert" size={20} />
            </div>
          </div>
          {data.reorder.length ? (
            data.reorder.slice(0, 4).map((suggestion) => (
              <div className="attention-row" key={suggestion.productId}>
                <ProductArt sku={suggestion.sku} />
                <div>
                  <strong>{suggestion.name}</strong>
                  <small>
                    {suggestion.available} available · reorder at{" "}
                    {suggestion.reorderPoint}
                  </small>
                </div>
                <Badge
                  value={
                    suggestion.available === 0 ? "out of stock" : "low stock"
                  }
                />
              </div>
            ))
          ) : (
            <Empty
              title="Stock looks healthy"
              description="Every active SKU is above its reorder point."
            />
          )}
          <Link to="/reorder" className="panel-footer-link">
            View replenishment list
            <Icon name="arrow" size={17} />
          </Link>
        </section>
      </div>
      <div className="dashboard-bottom">
        <section className="panel">
          <div className="section-heading">
            <div>
              <h2>Recent activity</h2>
              <p>A clear trail of every stock change</p>
            </div>
            <Link to="/movements" className="text-btn">
              View all
              <Icon name="arrow" size={16} />
            </Link>
          </div>
          {movements.length ? (
            movements.map((movement) => (
              <div className="activity-row" key={movement.id}>
                <div
                  className={
                    "activity-icon " +
                    (movement.quantityDelta > 0 ? "received" : "issued")
                  }
                >
                  <Icon
                    name={movement.quantityDelta > 0 ? "bag" : "cart"}
                    size={19}
                  />
                </div>
                <div>
                  <strong>{movement.productName}</strong>
                  <small>
                    {movement.sourceNumber} · {movement.actorName}
                  </small>
                </div>
                <div className="activity-right">
                  <strong
                    className={
                      movement.quantityDelta > 0 ? "positive" : "danger-text"
                    }
                  >
                    {movement.quantityDelta > 0 ? "+" : ""}
                    {movement.quantityDelta} units
                  </strong>
                  <small>{date(movement.postedAt)}</small>
                </div>
              </div>
            ))
          ) : (
            <Empty
              title="Your activity starts here"
              description="Posted receipts, sales and adjustments will appear here."
            />
          )}
        </section>
        <section className="quick-panel">
          <span className="eyebrow">Keep things moving</span>
          <h2>Your next good move.</h2>
          <p>
            From a delivery at the door to a customer at the counter, everything
            has its place.
          </p>
          <div className="quick-links">
            <Link to="/sales">
              <Icon name="cart" />
              New sale
              <Icon name="arrow" size={16} />
            </Link>
            {manager && (
              <Link to="/purchasing">
                <Icon name="bag" />
                Purchase order
                <Icon name="arrow" size={16} />
              </Link>
            )}
            <Link to="/products">
              <Icon name="box" />
              Browse products
              <Icon name="arrow" size={16} />
            </Link>
          </div>
          <div className="quick-note">
            <Icon name="check" size={16} />
            Every movement leaves a clear trail.
          </div>
        </section>
      </div>
    </>
  );
}
