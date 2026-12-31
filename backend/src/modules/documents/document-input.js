import { z } from "zod";
import { idSchema, money, note, quantity } from "../../shared/values.js";
const lineInput = z
  .object({
    productId: idSchema,
    quantity,
    unitPriceMinor: money.optional(),
    discountMinor: money.default(0),
    taxBps: z.number().int().min(0).max(10000).optional(),
  })
  .strict();
const commonFields = {
  partyId: idSchema.nullable().default(null),
  sourceId: idSchema.nullable().default(null),
  notes: note,
};
const productLines = z.array(lineInput).min(1).max(100);
const returnFields = {
  ...commonFields,
  sourceId: idSchema,
  sourceLineId: idSchema,
  notes: note.pipe(z.string().min(1, "Enter a reason or notes.")),
  lines: productLines.length(1),
};
// Each document kind declares only the fields its workflow accepts.
export const documentInput = z.discriminatedUnion("kind", [
  z
    .object({
      ...commonFields,
      kind: z.literal("purchase-order"),
      lines: productLines,
      expectedDate: z.string().max(30).optional(),
      reason: z.string().trim().max(200).optional(),
    })
    .strict(),
  z
    .object({
      ...commonFields,
      kind: z.literal("sales-order"),
      lines: productLines,
    })
    .strict(),
  z
    .object({
      ...commonFields,
      kind: z.literal("goods-receipt"),
      sourceId: idSchema,
      lines: z
        .array(lineInput.extend({ rejectedQuantity: quantity.optional() }))
        .min(1)
        .max(100),
    })
    .strict(),
  z
    .object({
      ...returnFields,
      kind: z.literal("customer-return"),
      disposition: z.enum(["restock", "discard"]),
    })
    .strict(),
  z.object({ ...returnFields, kind: z.literal("supplier-return") }).strict(),
  z
    .object({
      ...commonFields,
      kind: z.literal("adjustment"),
      lines: productLines,
      notes: returnFields.notes,
      adjustmentType: z.enum(["opening", "loss", "correction"]),
    })
    .strict(),
  z
    .object({
      ...commonFields,
      kind: z.literal("stock-count"),
      lines: productLines,
      notes: returnFields.notes,
    })
    .strict(),
  z
    .object({
      ...commonFields,
      kind: z.literal("settlement"),
      sourceId: idSchema,
      lines: z.array(lineInput).length(0).default([]),
      amountMinor: money.refine(
        (amount) => amount > 0,
        "Enter a positive payment amount.",
      ),
      method: z.enum(["cash", "bank", "reference"]),
      direction: z.enum(["incoming", "outgoing"]),
      paymentReference: z.string().trim().max(200).optional(),
    })
    .strict(),
]);
