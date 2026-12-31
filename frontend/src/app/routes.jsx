import { Link, Navigate, Route, Routes } from "react-router-dom";
import { useApp } from "./workspace-provider";
import { OverviewPage } from "../features/dashboard/overview-page";
import { ProductsPage } from "../features/products/products-page";
import { DocumentsPage } from "../features/documents/documents-page";
import { MovementsPage } from "../features/inventory/movements-page";
import { ReplenishmentPage } from "../features/inventory/replenishment-page";
import { CategoriesPage } from "../features/products/categories-page";
import { PartiesPage } from "../features/parties/parties-page";
import { StaffPage } from "../features/staff/staff-page";
import { ReportsPage } from "../features/reports/reports-page";
import { SettingsPage } from "../features/settings/settings-page";
export function WorkspaceRoutes() {
  const { manager, admin } = useApp();
  const guard = (role, child) =>
    (role === "admin" ? admin : manager) ? (
      child
    ) : (
      <div className="empty">
        <h1>Access restricted</h1>
        <p>This page requires {role} permission.</p>
        <Link className="btn" to="/overview">
          Go to overview
        </Link>
      </div>
    );
  return (
    <Routes>
      <Route path="/overview" element={<OverviewPage />} />
      <Route path="/products" element={<ProductsPage />} />
      <Route path="/inventory" element={<ProductsPage inventory />} />
      <Route path="/categories" element={<CategoriesPage />} />
      <Route
        path="/suppliers"
        element={guard("manager", <PartiesPage kind="supplier" />)}
      />
      <Route path="/customers" element={<PartiesPage kind="customer" />} />
      <Route
        path="/purchasing"
        element={guard(
          "manager",
          <DocumentsPage
            kind="purchase-order"
            title="Purchasing"
            description="From supplier commitment to a delivery at your door."
          />,
        )}
      />
      <Route
        path="/receipts"
        element={guard(
          "manager",
          <DocumentsPage
            kind="goods-receipt"
            title="Goods receipts"
            description="Receive accepted stock, record rejected goods, and keep deliveries accountable."
          />,
        )}
      />
      <Route
        path="/sales"
        element={
          <DocumentsPage
            kind="sales-order"
            title="Sales"
            description="From a customer order to stock out the door. Payments are tracked separately."
          />
        }
      />
      <Route
        path="/returns"
        element={guard(
          "manager",
          <DocumentsPage
            kind={["customer-return", "supplier-return"]}
            title="Returns"
            description="Keep returns, stock dispositions, credits and refunds clear."
          />,
        )}
      />
      <Route
        path="/counts"
        element={guard(
          "manager",
          <DocumentsPage
            kind="stock-count"
            title="Stock counts"
            description="Compare counted usable stock against a protected balance snapshot."
          />,
        )}
      />
      <Route
        path="/adjustments"
        element={guard(
          "manager",
          <DocumentsPage
            kind="adjustment"
            title="Stock adjustments"
            description="Opening balances, damage, losses and reviewed count corrections."
          />,
        )}
      />
      <Route
        path="/payments"
        element={
          <DocumentsPage
            kind="settlement"
            title="Payments & refunds"
            description="Manual cash, bank and reference records against issued sales or received purchases."
          />
        }
      />
      <Route path="/movements" element={<MovementsPage />} />
      <Route path="/reorder" element={<ReplenishmentPage />} />
      <Route path="/reports" element={guard("manager", <ReportsPage />)} />
      <Route path="/staff" element={guard("admin", <StaffPage />)} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/" element={<Navigate to="/overview" replace />} />
      <Route path="/login" element={<Navigate to="/overview" replace />} />
      <Route
        path="*"
        element={
          <div className="empty">
            <h1>Page not found</h1>
            <p>Let’s get you back to your workspace.</p>
            <Link className="btn primary" to="/overview">
              Open overview
            </Link>
          </div>
        }
      />
    </Routes>
  );
}
