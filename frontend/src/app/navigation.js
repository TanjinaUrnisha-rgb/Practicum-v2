export const navigation = [
  {
    title: "WORKSPACE",
    items: [
      { path: "/overview", label: "Overview", icon: "grid" },
      { path: "/products", label: "Products", icon: "box" },
      {
        path: "/purchasing",
        label: "Purchasing",
        icon: "bag",
        access: "manager",
      },
      {
        path: "/receipts",
        label: "Goods receipts",
        icon: "file",
        access: "manager",
      },
      { path: "/sales", label: "Sales", icon: "cart" },
      { path: "/returns", label: "Returns", icon: "repeat", access: "manager" },
    ],
  },
  {
    title: "STOCK & INSIGHTS",
    items: [
      { path: "/inventory", label: "Inventory balances", icon: "box" },
      {
        path: "/counts",
        label: "Stock counts",
        icon: "grid",
        access: "manager",
      },
      {
        path: "/adjustments",
        label: "Adjustments",
        icon: "settings",
        access: "manager",
      },
      { path: "/movements", label: "Movement history", icon: "clock" },
      { path: "/reorder", label: "Replenishment", icon: "repeat" },
      { path: "/payments", label: "Payments", icon: "wallet" },
      {
        path: "/reports",
        label: "Reports & insights",
        icon: "chart",
        access: "manager",
      },
    ],
  },
  {
    title: "YOUR BUSINESS",
    items: [
      { path: "/customers", label: "Customers", icon: "users" },
      {
        path: "/suppliers",
        label: "Suppliers",
        icon: "users",
        access: "manager",
      },
      { path: "/categories", label: "Categories", icon: "grid" },
      {
        path: "/staff",
        label: "Staff & access",
        icon: "users",
        access: "admin",
      },
      { path: "/settings", label: "Settings & account", icon: "settings" },
    ],
  },
];
