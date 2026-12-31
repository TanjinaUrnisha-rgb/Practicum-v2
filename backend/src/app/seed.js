import { randomUUID } from "node:crypto";
import { base } from "../shared/values.js";
import { passwordService } from "../modules/auth/password.service.js";
import { createProducts } from "../modules/products/products.service.js";
import { createCategories } from "../modules/products/categories.service.js";
import { createParties } from "../modules/parties/parties.service.js";
import { createDocuments } from "../modules/documents/documents.service.js";
export async function seedSettings(store) {
  await store.transaction(async (tx) => {
    if (!(await tx.get("settings", "business0000000000000000")))
      await tx.put("settings", {
        ...base("business0000000000000000"),
        name: "Stockroom Supply Co.",
        address: "Dhaka, Bangladesh",
        phone: "",
        email: "",
        defaultTaxBps: 0,
        currency: "BDT",
        timezone: "Asia/Dhaka",
      });
  });
}
export async function seedDemo(store) {
  if (store.mode !== "demo")
    throw new Error("Sample seeding requires explicit memory demo mode.");
  await seedSettings(store);
  const hash = await passwordService.hash("Stockroom2026!");
  const accounts = [];
  for (const role of ["admin", "manager", "clerk"]) {
    const user = {
      ...base(),
      name:
        role === "admin"
          ? "Ayesha Rahman"
          : role === "manager"
            ? "Farhan Ahmed"
            : "Nadia Islam",
      email: `${role}@stockroom.demo`,
      role,
      status: "active",
      passwordHash: hash,
      credentialVersion: randomUUID(),
    };
    await store.transaction((tx) => tx.put("users", user));
    accounts.push(user);
  }
  const admin = accounts[0];
  const masters = {
    ...createProducts(store),
    ...createCategories(store),
    ...createParties(store),
  };
  const documents = createDocuments(store);
  const supplier = await masters.party(admin, randomUUID(), {
    kind: "supplier",
    code: "SUP-001",
    name: "Bengal Wholesale",
    email: "orders@example.com",
    phone: "+880 1700 000000",
    address: "Tejgaon, Dhaka",
  });
  await masters.party(admin, randomUUID(), {
    kind: "customer",
    code: "CUS-001",
    name: "Maple & Co.",
    email: "hello@example.com",
    phone: "+880 1800 000000",
  });
  const categories = [];
  for (const name of ["Stationery", "Workspace", "Everyday essentials"])
    categories.push(await masters.category(admin, randomUUID(), { name }));
  const samples = [
    ["Linen notebook", "NB-001", 85000, 42000, 42, 10, 70, 0],
    ["Ceramic desk cup", "CUP-002", 65000, 28000, 8, 12, 35, 1],
    ["Canvas carry bag", "BAG-003", 120000, 60000, 26, 8, 45, 2],
    ["Brass pen set", "PEN-004", 145000, 74000, 5, 10, 30, 0],
    ["Cork desk mat", "MAT-005", 180000, 95000, 18, 6, 30, 1],
    ["Cotton pouch", "PCH-006", 45000, 18000, 0, 5, 25, 2],
  ];
  for (const [name, sku, price, cost, units, reorder, target, cat] of samples) {
    const p = await masters.product(admin, randomUUID(), {
      name,
      sku,
      barcode:
        "880" +
        String(samples.findIndex((s) => s[1] === sku) + 1).padStart(10, "0"),
      categoryId: categories[cat].id,
      baseUnit: "piece",
      salePriceMinor: price,
      reorderPoint: reorder,
      targetStock: target,
      preferredSupplierId: supplier.id,
      status: "active",
      description: "Illustrative small-business sample product.",
    });
    if (units > 0) {
      let doc = await documents.save(admin, randomUUID(), {
        kind: "adjustment",
        adjustmentType: "opening",
        notes: "Labelled sample opening stock",
        lines: [{ productId: p.id, quantity: units, unitPriceMinor: cost }],
      });
      await documents.action(admin, randomUUID(), doc.id, "post", doc.revision);
    }
  }
  const products = await store.transaction((tx) => tx.list("products"));
  let po = await documents.save(admin, randomUUID(), {
    kind: "purchase-order",
    partyId: supplier.id,
    notes: "Sample replenishment order",
    expectedDate: "2026-12-24",
    lines: [
      { productId: products[1].id, quantity: 20, unitPriceMinor: 28000 },
      { productId: products[3].id, quantity: 15, unitPriceMinor: 74000 },
    ],
  });
  await documents.action(admin, randomUUID(), po.id, "confirm", po.revision);
  return accounts.map(({ passwordHash, ...user }) => user);
}
