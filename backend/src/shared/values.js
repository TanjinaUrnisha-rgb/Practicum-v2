import { randomBytes } from "node:crypto";
import { z } from "zod";
import { ApiError } from "./errors/application-error.js";
export const idSchema = z.string().regex(/^[a-f0-9]{24}$/);
export const text = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine(
    (v) => !/[\x00-\x1f\x7f]/.test(v),
    "Control characters are not allowed",
  );
export const note = z.string().trim().max(2000).default("");
export const quantity = z.number().int().min(0).max(1_000_000_000);
export const money = z.number().int().min(0).max(1_000_000_000_000);
export function base(id = randomBytes(12).toString("hex")) {
  const now = new Date().toISOString();
  return { id, createdAt: now, updatedAt: now, revision: 0 };
}
export function changed(record) {
  return {
    ...record,
    revision: record.revision + 1,
    updatedAt: new Date().toISOString(),
  };
}
export function fail(message, code = "CONFLICT", status = 409) {
  throw new ApiError(status, code, message);
}
export function requireManager(actor) {
  if (actor.role === "clerk")
    fail("Manager permission required.", "FORBIDDEN", 403);
}
export function requireAdmin(actor) {
  if (actor.role !== "admin")
    fail("Administrator permission required.", "FORBIDDEN", 403);
}
export function exact(value) {
  if (value < 0n || value > BigInt(Number.MAX_SAFE_INTEGER))
    fail("Amount exceeds supported range.", "VALIDATION_ERROR", 400);
  return Number(value);
}
export function sum(values) {
  return exact(values.reduce((total, n) => total + BigInt(n), 0n));
}
export function multiply(a, b) {
  return exact(BigInt(a) * BigInt(b));
}
export function allocate(value, part, whole) {
  if (whole <= 0 || part < 0 || part > whole) fail("Invalid allocation.");
  return exact(
    (BigInt(value) * BigInt(part) * 2n + BigInt(whole)) / (BigInt(whole) * 2n),
  );
}
export function lineAmounts(unitPriceMinor, units, discountMinor, taxBps) {
  const gross = multiply(unitPriceMinor, units);
  if (discountMinor > gross)
    fail("Discount exceeds the line amount.", "VALIDATION_ERROR", 400);
  const netMinor = gross - discountMinor;
  const taxMinor = exact((BigInt(netMinor) * BigInt(taxBps) + 5000n) / 10000n);
  return { netMinor, taxMinor, totalMinor: sum([netMinor, taxMinor]) };
}
export async function get(tx, table, id) {
  const record = await tx.get(table, id);
  if (!record) fail("Record not found.", "NOT_FOUND", 404);
  return record;
}
export function revision(record, expected) {
  if (record.revision !== expected)
    fail(
      "This record changed. Refresh and review before saving.",
      "STALE_REVISION",
    );
}
export async function audit(tx, actor, action, entityId, detail = "") {
  await tx.put("audit", {
    ...base(),
    actorId: actor.id,
    actorName: actor.name,
    action,
    entityId,
    detail,
  });
}
export async function nextNumber(tx, prefix) {
  const id = prefix.padEnd(24, "0");
  let counter = await tx.get("counters", id);
  counter = {
    ...(counter ?? base(id)),
    name: prefix,
    value: (counter?.value ?? 0) + 1,
  };
  await tx.put("counters", counter);
  return `${prefix}-${String(counter.value).padStart(6, "0")}`;
}
