import { z } from "zod";
import { changed, fail, money, quantity } from "../../shared/values.js";
import { createOperations } from "../../shared/run-mutation.js";
import { postAdjustment } from "../inventory/counts-and-adjustments.js";
import { documentInput } from "./document-input.js";
import { buildDocumentDraft } from "./document-draft.js";
const openingRows = z
  .array(
    z
      .object({
        sku: z.string().trim().min(1),
        quantity,
        unitCostMinor: money,
      })
      .strict(),
  )
  .min(1)
  .max(100);
export function createOpeningImport(store) {
  const mutate = createOperations(store);
  return {
    previewOpening(input) {
      const rows = openingRows.parse(input);
      return store.transaction(async (tx) => {
        const products = await tx.list("products");
        const seen = new Set();
        return rows.map((row, index) => {
          const sku = row.sku.toUpperCase();
          const p = products.find((p) => p.sku === sku);
          const errors = [];
          if (!p) errors.push("SKU not found");
          else if (p.stockRevision > 0)
            errors.push("SKU already has stock activity");
          if (seen.has(sku)) errors.push("Duplicate SKU");
          seen.add(sku);
          return { row: index + 1, data: { ...row, sku }, errors };
        });
      });
    },
    importOpening(actor, requestId, input) {
      const rows = openingRows.parse(input);
      return mutate(
        {
          actor,
          operation: "opening.import",
          requestId,
          payload: rows,
          permission: "admin",
        },
        async (tx, current) => {
          const products = await tx.list("products");
          const lines = rows.map((row) => {
            const product = products.find(
              (p) => p.sku === row.sku.toUpperCase(),
            );
            if (!product) fail("Unknown SKU in opening import.");
            return {
              productId: product.id,
              quantity: row.quantity,
              unitPriceMinor: row.unitCostMinor,
            };
          });
          const data = documentInput.parse({
            kind: "adjustment",
            adjustmentType: "opening",
            notes: "Validated CSV opening-balance import",
            lines,
          });
          let document = await buildDocumentDraft(tx, current, data);
          await postAdjustment(tx, current, document);
          document = changed({
            ...document,
            status: "posted",
            postedAt: new Date().toISOString(),
          });
          await tx.put("documents", document);
          return document;
        },
      );
    },
  };
}
