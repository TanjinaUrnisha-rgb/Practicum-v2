import { z } from "zod";
import {
  base,
  changed,
  fail,
  get,
  idSchema,
  money,
  note,
  quantity,
  revision,
  text,
} from "../../shared/values.js";
import { createOperations } from "../../shared/run-mutation.js";
export const productInput = z
  .object({
    name: text.pipe(z.string().max(180)),
    sku: text.pipe(
      z
        .string()
        .max(80)
        .toUpperCase()
        .regex(
          /^[A-Z0-9]+(?:[-_.][A-Z0-9]+)*$/,
          "Use letters, numbers, and single separators in the SKU.",
        ),
    ),
    barcode: z
      .string()
      .trim()
      .max(80)
      .optional()
      .transform((value) => value || undefined),
    description: note,
    categoryId: idSchema.nullable().default(null),
    baseUnit: text.default("piece"),
    status: z.enum(["draft", "active", "inactive"]).default("active"),
    salePriceMinor: money,
    reorderPoint: quantity.default(0),
    targetStock: quantity.default(0),
    preferredSupplierId: idSchema.nullable().default(null),
  })
  .strict();
export async function validateProduct(tx, input, id) {
  if (input.targetStock < input.reorderPoint)
    fail(
      "Target stock must be at least the reorder point.",
      "VALIDATION_ERROR",
      400,
    );
  const sameSku = await tx.findOne("products", { sku: input.sku });
  const sameBarcode = input.barcode
    ? await tx.findOne("products", { barcode: input.barcode })
    : null;
  if ((sameSku && sameSku.id !== id) || (sameBarcode && sameBarcode.id !== id))
    fail("SKU or barcode already exists.", "DUPLICATE");
  if (input.categoryId) await get(tx, "categories", input.categoryId);
  if (
    input.preferredSupplierId &&
    (await get(tx, "parties", input.preferredSupplierId)).kind !== "supplier"
  )
    fail("Preferred supplier must be a supplier.");
  return input;
}
export function newProduct(data) {
  return {
    ...base(),
    ...data,
    stockQuantity: 0,
    reservedQuantity: 0,
    stockValueMinor: 0,
    stockRevision: 0,
    imageIds: [],
  };
}
export function createProducts(store) {
  const mutate = createOperations(store);
  return {
    product(actor, requestId, input, id, expectedRevision = 0) {
      const data = productInput.parse(input);
      return mutate(
        {
          actor,
          operation: "product.save",
          requestId,
          payload: { data, id, expectedRevision },
          permission: "manager",
        },
        async (tx) => {
          const normalized = await validateProduct(tx, data, id);
          let product;
          if (id) {
            const before = await get(tx, "products", id);
            revision(before, expectedRevision);
            if (before.stockRevision > 0 && before.baseUnit !== data.baseUnit)
              fail("The base unit cannot change after stock activity.");
            product = changed({ ...before, ...normalized });
          } else product = newProduct(normalized);
          await tx.put("products", product);
          return product;
        },
      );
    },
  };
}
