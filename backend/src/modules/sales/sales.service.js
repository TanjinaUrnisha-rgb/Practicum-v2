import { base, changed, fail, get, nextNumber } from "../../shared/values.js";
import {
  carryingCost,
  moveStock,
  reserveStock,
} from "../inventory/stock-posting.js";
export async function transitionSale(tx, actor, sale, action) {
  if (action === "confirm" && sale.status === "draft") {
    await reserveStock(tx, sale.lines, 1);
    sale.status = "confirmed";
    return;
  }
  if (action === "cancel" && ["draft", "confirmed"].includes(sale.status)) {
    if (sale.status === "confirmed") await reserveStock(tx, sale.lines, -1);
    sale.status = "cancelled";
    return;
  }
  if (action === "issue" && ["draft", "confirmed"].includes(sale.status)) {
    if (sale.status === "draft") await reserveStock(tx, sale.lines, 1);
    for (const line of sale.lines) {
      let product = await get(tx, "products", line.productId);
      if (product.reservedQuantity < line.quantity)
        fail("Reserved stock is inconsistent.");
      line.costMinor = carryingCost(product, line.quantity);
      product = changed({
        ...product,
        reservedQuantity: product.reservedQuantity - line.quantity,
      });
      await tx.put("products", product);
      await moveStock(tx, actor, sale, line, -line.quantity, -line.costMinor);
    }
    const settings = await get(tx, "settings", "business0000000000000000");
    const invoice = {
      ...base(),
      number: await nextNumber(tx, "INV"),
      saleId: sale.id,
      saleNumber: sale.number,
      customerName: sale.partyName,
      business: settings,
      lines: structuredClone(sale.lines),
      totalMinor: sale.totalMinor,
      issuedAt: new Date().toISOString(),
    };
    await tx.put("invoices", invoice);
    sale.invoiceId = invoice.id;
    sale.status = "issued";
    sale.postedAt = invoice.issuedAt;
    return;
  }
  fail("Sale transition is not allowed.");
}
