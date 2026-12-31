import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useApp } from "../../app/workspace-provider";
import { download } from "../../shared/http/client";
import {
  Badge,
  Empty,
  Icon,
  integer,
  money,
  Pager,
  ProductArt,
  Table,
} from "../../shared/ui/primitives";
import { ProductEditor } from "./product-editor";
import { ProductDetailDialog } from "./product-detail-dialog";
import { StatCard } from "../../shared/ui/stat-card";
function availableUnits(product) {
  return product.stockQuantity - product.reservedQuantity;
}
function matchesStockFilter(product, stock) {
  const available = availableUnits(product);
  if (!stock) return true;
  if (stock === "out") return available === 0;
  if (stock === "low") return available <= product.reorderPoint;
  return available > product.reorderPoint;
}
function stockLabel(product) {
  const available = availableUnits(product);
  if (available === 0) return "out of stock";
  if (available <= product.reorderPoint) return "low stock";
  return "healthy";
}
function compareProducts(first, second, sort) {
  if (sort === "name") return first.name.localeCompare(second.name);
  if (sort === "available")
    return availableUnits(first) - availableUnits(second);
  return second.updatedAt.localeCompare(first.updatedAt);
}
export function ProductsPage({ inventory = false }) {
  const [searchParams] = useSearchParams();
  const { data, manager, notify } = useApp();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [stock, setStock] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("name");
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState(null);
  const [detail, setDetail] = useState("");
  useEffect(() => setPage(1), [query, category, stock, status, sort]);
  useEffect(() => {
    if (searchParams.has("q")) setQuery(searchParams.get("q") ?? "");
  }, [searchParams]);
  const searchText = query.toLowerCase();
  const categoryNames = new Map(
    data.categories.map((category) => [category.id, category.name]),
  );
  const matchingProducts = data.products
    .filter(
      (product) =>
        `${product.name} ${product.sku} ${product.barcode ?? ""}`
          .toLowerCase()
          .includes(searchText) &&
        (!category || product.categoryId === category) &&
        (!status || product.status === status) &&
        matchesStockFilter(product, stock),
    )
    .sort((first, second) => compareProducts(first, second, sort));
  function editProduct(product) {
    setDetail("");
    setEdit({ record: product });
  }
  async function exportStock() {
    try {
      await download("/reports/stock?format=csv", "stock.csv");
    } catch (error) {
      notify(error.message);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">Your stockroom, organized</div>
          <h1>{inventory ? "Inventory balances" : "Products"}</h1>
          <p>
            {inventory
              ? "Know what you have, what is held, and what is ready to sell."
              : "A home for every item in your business."}
          </p>
        </div>
        <div className="heading-actions">
          {manager && (
            <>
              <button className="btn" onClick={exportStock}>
                <Icon name="download" size={17} />
                Export stock
              </button>
              <button className="btn primary" onClick={() => setEdit({})}>
                <Icon name="plus" size={18} />
                New product
              </button>
            </>
          )}
        </div>
      </div>
      <div className="stats-grid compact">
        <StatCard
          label="Total products"
          value={String(data.stats.products)}
          icon="box"
        />
        <StatCard
          label="Available units"
          value={integer(data.stats.available)}
          icon="grid"
        />
        <StatCard
          label="Low-stock products"
          value={String(data.stats.lowStock)}
          icon="alert"
          tone="amber"
        />
        {manager ? (
          <StatCard
            label="Inventory value"
            value={money(data.stats.valueMinor)}
            icon="wallet"
          />
        ) : (
          <StatCard
            label="Reserved units"
            value={String(data.stats.reserved)}
            icon="clock"
          />
        )}
      </div>
      <section className="panel">
        <div className="panel-toolbar">
          <div className="search-input">
            <Icon name="search" size={18} />
            <input
              aria-label="Search products"
              placeholder="Search name, SKU or scan barcode…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">All categories</option>
            {data.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by stock"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
          >
            <option value="">All stock levels</option>
            <option value="low">Low stock</option>
            <option value="out">Out of stock</option>
            <option value="healthy">Healthy stock</option>
          </select>
          <select
            aria-label="Filter product status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="draft">Draft</option>
            <option value="inactive">Inactive</option>
          </select>
          <select
            aria-label="Sort products"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="name">Name A–Z</option>
            <option value="available">Lowest stock</option>
            <option value="updated">Recently updated</option>
          </select>
        </div>
        <Table
          label="Product inventory"
          rows={matchingProducts.slice((page - 1) * 10, page * 10)}
          columns={[
            {
              title: "Product",
              render: (p) => (
                <button
                  className="product-cell"
                  onClick={() => setDetail(p.id)}
                >
                  <ProductArt sku={p.sku} imageId={p.imageIds[0]} />
                  <span>
                    <strong>{p.name}</strong>
                    <small className="mono">{p.sku}</small>
                  </span>
                </button>
              ),
            },
            {
              title: "Category",
              render: (product) =>
                categoryNames.get(product.categoryId ?? "") ?? "—",
            },
            {
              title: "Sale price",
              className: "numeric",
              render: (p) => money(p.salePriceMinor),
            },
            {
              title: "Physical",
              className: "numeric",
              render: (p) => p.stockQuantity,
            },
            {
              title: "Reserved",
              className: "numeric",
              render: (p) => p.reservedQuantity,
            },
            {
              title: "Available",
              className: "numeric",
              render: (product) => <strong>{availableUnits(product)}</strong>,
            },
            {
              title: "Stock status",
              render: (product) => <Badge value={stockLabel(product)} />,
            },
            {
              title: "",
              render: (p) => (
                <button
                  className="icon-btn"
                  aria-label={"View " + p.name}
                  onClick={() => setDetail(p.id)}
                >
                  <Icon name="chevron" size={17} />
                </button>
              ),
            },
          ]}
          empty={
            <Empty
              title="No products found"
              description="Adjust your filters, or add a new product to your stockroom."
            />
          }
        />
        <Pager page={page} total={matchingProducts.length} onPage={setPage} />
      </section>
      <p className="page-footnote">
        Summary cards show all stock. The table shows {matchingProducts.length}{" "}
        matching products. Available = physical − reserved.
      </p>
      {edit && (
        <ProductEditor record={edit.record} onClose={() => setEdit(null)} />
      )}
      {detail && (
        <ProductDetailDialog
          id={detail}
          onClose={() => setDetail("")}
          onEdit={editProduct}
        />
      )}
    </>
  );
}
