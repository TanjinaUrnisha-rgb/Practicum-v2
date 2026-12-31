import { z } from "zod";
import { createOperations } from "../../shared/run-mutation.js";
import {
  newProduct,
  productInput,
  validateProduct,
} from "./products.service.js";
export function createProductImport(store) {
  const mutate = createOperations(store);
  return {
    async previewImport(input) {
      const rows = z.array(z.unknown()).min(1).max(500).parse(input);
      return store.transaction(async (tx) => {
        const results = [];
        const skus = new Set();
        const barcodes = new Set();
        for (const [index, row] of rows.entries()) {
          const errors = [];
          const parsed = productInput.safeParse(row);
          if (!parsed.success) {
            results.push({
              row: index + 1,
              data: { sku: "" },
              errors: parsed.error.issues.map(
                (issue) => issue.path.join(".") + " " + issue.message,
              ),
            });
            continue;
          }
          const data = parsed.data;
          try {
            await validateProduct(tx, data);
          } catch (error) {
            errors.push(error.message);
          }
          if (skus.has(data.sku)) errors.push("SKU is repeated in this file");
          if (data.barcode && barcodes.has(data.barcode))
            errors.push("Barcode is repeated in this file");
          skus.add(data.sku);
          if (data.barcode) barcodes.add(data.barcode);
          results.push({ row: index + 1, data, errors });
        }
        return results;
      });
    },
    importProducts(actor, requestId, input) {
      const rows = z.array(productInput).min(1).max(500).parse(input);
      return mutate(
        {
          actor,
          operation: "products.import",
          requestId,
          payload: rows,
          permission: "admin",
        },
        async (tx) => {
          const ids = [];
          for (const row of rows) {
            const data = await validateProduct(tx, row);
            const product = newProduct(data);
            await tx.put("products", product);
            ids.push(product.id);
          }
          return { ids, count: ids.length };
        },
      );
    },
  };
}
