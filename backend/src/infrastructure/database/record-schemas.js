import { z } from "zod";
const integer = z.number().int().safe().nonnegative();
const signedInteger = z.number().int().safe();
const identity = z.string().min(1);
const entity = z
  .object({
    id: identity,
    revision: integer,
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .passthrough();
const line = z
  .object({
    id: identity,
    productId: identity,
    sku: z.string(),
    name: z.string(),
    quantity: integer,
    unitPriceMinor: integer,
    discountMinor: integer,
    taxBps: integer,
    netMinor: integer,
    taxMinor: integer,
    totalMinor: integer,
    costMinor: integer,
    rejectedQuantity: integer.optional(),
  })
  .passthrough();
const settings = entity.extend({
  name: z.string(),
  address: z.string(),
  phone: z.string(),
  email: z.string(),
  defaultTaxBps: integer,
  currency: z.literal("BDT"),
  timezone: z.literal("Asia/Dhaka"),
});
// Stored records include server-generated fields and may include legacy metadata.
const schemas = {
  users: entity.extend({
    name: z.string(),
    email: z.string().email(),
    role: z.enum(["admin", "manager", "clerk"]),
    status: z.enum(["active", "suspended"]),
    passwordHash: z.string(),
    credentialVersion: identity,
  }),
  sessions: entity.extend({
    sid: identity,
    userId: identity,
    credentialVersion: identity,
    refreshHash: z.string(),
    usedHashes: z.array(z.string()),
    expiresAt: z.string().datetime(),
    revoked: z.boolean(),
  }),
  categories: entity.extend({
    name: z.string(),
    status: z.enum(["active", "inactive"]),
  }),
  products: entity.extend({
    name: z.string(),
    sku: z.string(),
    barcode: z.string().optional(),
    description: z.string(),
    categoryId: identity.nullable(),
    baseUnit: z.string(),
    status: z.enum(["draft", "active", "inactive"]),
    salePriceMinor: integer,
    stockQuantity: integer,
    reservedQuantity: integer,
    stockValueMinor: integer,
    stockRevision: integer,
    reorderPoint: integer,
    targetStock: integer,
    preferredSupplierId: identity.nullable(),
    imageIds: z.array(identity),
  }),
  parties: entity.extend({
    kind: z.enum(["supplier", "customer"]),
    code: z.string(),
    name: z.string(),
    email: z.string(),
    phone: z.string(),
    address: z.string(),
    notes: z.string(),
    status: z.enum(["active", "inactive"]),
  }),
  settings,
  documents: entity
    .extend({
      kind: z.enum([
        "purchase-order",
        "goods-receipt",
        "sales-order",
        "customer-return",
        "supplier-return",
        "adjustment",
        "stock-count",
        "settlement",
      ]),
      number: z.string(),
      status: z.enum([
        "draft",
        "confirmed",
        "partially_received",
        "received",
        "cancelled",
        "closed",
        "issued",
        "submitted",
        "posted",
        "reversed",
      ]),
      partyId: identity.nullable(),
      partyName: z.string(),
      sourceId: identity.nullable(),
      lines: z.array(line),
      totalMinor: integer,
      notes: z.string(),
      actorId: identity,
      actorName: z.string(),
      postedAt: z.string().datetime().nullable(),
      sourceLineId: identity.optional(),
      invoiceId: identity.optional(),
      adjustmentType: z.enum(["opening", "loss", "correction"]).optional(),
      disposition: z.enum(["restock", "discard"]).optional(),
      amountMinor: integer.optional(),
      direction: z.enum(["incoming", "outgoing"]).optional(),
      method: z.enum(["cash", "bank", "reference"]).optional(),
      paymentReference: z.string().optional(),
      expectedDate: z.string().optional(),
      reason: z.string().optional(),
      snapshots: z
        .record(z.object({ quantity: integer, revision: integer }))
        .optional(),
      actualReceived: z.record(integer).optional(),
      reversedBy: identity.optional(),
      reversalOf: identity.optional(),
      valuationVarianceMinor: signedInteger.optional(),
    })
    .superRefine((document, context) => {
      const required = [];
      if (
        [
          "goods-receipt",
          "customer-return",
          "supplier-return",
          "settlement",
        ].includes(document.kind)
      )
        required.push("sourceId");
      if (document.kind.endsWith("return")) required.push("sourceLineId");
      if (document.kind === "customer-return") required.push("disposition");
      if (document.kind === "adjustment") required.push("adjustmentType");
      if (document.kind === "settlement")
        required.push("amountMinor", "direction", "method");
      for (const field of required) {
        if (document[field] === undefined || document[field] === null) {
          context.addIssue({
            code: "custom",
            path: [field],
            message: "Required for this document kind.",
          });
        }
      }
    }),
  invoices: entity.extend({
    number: z.string(),
    saleId: identity,
    saleNumber: z.string(),
    customerName: z.string(),
    business: settings,
    lines: z.array(line),
    totalMinor: integer,
    issuedAt: z.string().datetime(),
  }),
  movements: entity.extend({
    productId: identity,
    sku: z.string(),
    productName: z.string(),
    sequence: integer,
    sourceId: identity,
    sourceNumber: z.string(),
    sourceLineId: identity,
    type: z.string(),
    actorId: identity,
    actorName: z.string(),
    reason: z.string(),
    quantityDelta: signedInteger,
    quantityAfter: integer,
    valueDeltaMinor: signedInteger,
    valueAfterMinor: integer,
    postedAt: z.string().datetime(),
  }),
  audit: entity.extend({
    actorId: identity,
    actorName: z.string(),
    action: z.string(),
    entityId: identity,
    detail: z.string(),
  }),
  requests: entity.extend({
    key: identity,
    fingerprint: identity,
    result: z.unknown(),
  }),
  images: entity.extend({
    productId: identity,
    mime: z.string(),
    alt: z.string(),
    bytes: z.string(),
  }),
  counters: entity.extend({ name: z.string(), value: integer }),
};
export function parseRecord(table, value) {
  return schemas[table].parse(value);
}
