import { z } from "zod";
import { randomUUID } from "node:crypto";
import { fail } from "../../shared/values.js";
import { tables as backupTables } from "./tables.js";
import { parseRecord } from "./record-schemas.js";
export { backupTables };
export async function createBackup(store) {
  return store.transaction(async (tx) => {
    const records = {};
    for (const table of backupTables) records[table] = await tx.list(table);
    return {
      schemaVersion: 1,
      createdAt: new Date().toISOString(),
      records,
    };
  });
}
export async function restoreBackup(store, input) {
  const backup = z
    .object({
      schemaVersion: z.literal(1),
      createdAt: z.string().datetime(),
      records: z.record(z.array(z.record(z.unknown()))),
    })
    .strict()
    .parse(input);
  for (const table of backupTables) {
    if (!backup.records[table])
      throw new Error("Backup is incomplete: " + table);
    const ids = new Set();
    for (const row of backup.records[table]) {
      parseRecord(table, row);
      if (typeof row.id !== "string" || !row.id || ids.has(row.id))
        throw new Error("Invalid or duplicate backup identity.");
      ids.add(row.id);
    }
  }
  validateReferences(backup.records);
  const products = backup.records.products;
  for (const product of products) {
    if (
      ![
        product.stockQuantity,
        product.reservedQuantity,
        product.stockValueMinor,
        product.stockRevision,
      ].every(
        (value) =>
          typeof value === "number" &&
          Number.isSafeInteger(value) &&
          value >= 0,
      ) ||
      Number(product.reservedQuantity) > Number(product.stockQuantity)
    )
      throw new Error("Invalid stock in backup.");
    const movements = backup.records.movements.filter(
      (movement) => movement.productId === product.id,
    );
    if (
      movements.reduce(
        (total, movement) => total + Number(movement.quantityDelta),
        0,
      ) !== product.stockQuantity ||
      movements.reduce(
        (total, movement) => total + Number(movement.valueDeltaMinor),
        0,
      ) !== product.stockValueMinor
    )
      throw new Error("Backup ledger does not reconcile.");
  }
  return store.transaction(async (tx) => {
    for (const table of backupTables) {
      if ((await tx.list(table)).length) {
        fail("Restore requires an empty dedicated database.");
      }
    }
    for (const table of backupTables) {
      for (const row of backup.records[table]) {
        const value = structuredClone(row);
        if (table === "sessions") value.revoked = true;
        if (table === "users") value.credentialVersion = randomUUID();
        // Backups use a versioned record envelope with table-specific fields.
        await tx.put(table, value);
      }
    }
    return {
      restored: true,
      counts: Object.fromEntries(
        backupTables.map((t) => [t, backup.records[t].length]),
      ),
    };
  });
}
function validateReferences(records) {
  const ids = Object.fromEntries(
    backupTables.map((table) => [
      table,
      new Set(records[table].map((row) => row.id)),
    ]),
  );
  function reference(table, id) {
    if (id && !ids[table].has(id))
      throw new Error(`Broken backup reference to ${table}: ${id}`);
  }
  const documents = records.documents;
  const documentsById = new Map(
    documents.map((document) => [document.id, document]),
  );
  for (const product of records.products) {
    reference("categories", product.categoryId);
    reference("parties", product.preferredSupplierId);
    for (const id of product.imageIds) reference("images", id);
  }
  for (const document of documents) {
    reference("users", document.actorId);
    reference("parties", document.partyId);
    reference("documents", document.sourceId);
    reference("documents", document.reversedBy);
    reference("documents", document.reversalOf);
    reference("invoices", document.invoiceId);
    for (const line of document.lines) reference("products", line.productId);
    if (
      document.kind.endsWith("return") &&
      !documentsById
        .get(document.sourceId)
        ?.lines.some((line) => line.id === document.sourceLineId)
    ) {
      throw new Error("Broken backup reference to original return line.");
    }
  }
  for (const movement of records.movements) {
    reference("products", movement.productId);
    reference("documents", movement.sourceId);
    reference("users", movement.actorId);
    if (
      !documentsById
        .get(movement.sourceId)
        ?.lines.some((line) => line.id === movement.sourceLineId)
    ) {
      throw new Error("Broken backup reference to movement source line.");
    }
  }
  for (const invoice of records.invoices) {
    reference("documents", invoice.saleId);
    for (const line of invoice.lines) reference("products", line.productId);
  }
  for (const image of records.images) reference("products", image.productId);
  for (const session of records.sessions) reference("users", session.userId);
}
