import { createHash, createHmac } from "node:crypto";
import { z } from "zod";
import {
  audit,
  base,
  fail,
  get,
  requireAdmin,
  requireManager,
} from "./values.js";
function canonical(input) {
  if (Array.isArray(input)) return "[" + input.map(canonical).join(",") + "]";
  if (input && typeof input === "object")
    return (
      "{" +
      Object.entries(input)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => JSON.stringify(k) + ":" + canonical(v))
        .join(",") +
      "}"
    );
  return JSON.stringify(input) ?? "null";
}
export function createOperations(store) {
  return async function mutate(
    { actor, operation, requestId, payload, permission },
    work,
  ) {
    z.string().uuid().parse(requestId);
    const key = actor.id + ":" + operation + ":" + requestId;
    // Never persist plaintext request bodies, passwords or reset secrets in retry records.
    const fingerprint = createHmac("sha256", store.requestSecret)
      .update(canonical(payload))
      .digest("hex");
    const perform = () =>
      store.transaction(async (tx) => {
        const current = await get(tx, "users", actor.id);
        if (
          current.status !== "active" ||
          current.credentialVersion !== actor.credentialVersion
        )
          fail(
            "Session access has changed. Sign in again.",
            "UNAUTHENTICATED",
            401,
          );
        if (permission === "manager") requireManager(current);
        if (permission === "admin") requireAdmin(current);
        const existing = await tx.findOne("requests", { key });
        if (existing) {
          if (existing.fingerprint !== fingerprint)
            fail(
              "Request ID already used for different details.",
              "REQUEST_CONFLICT",
            );
          return existing.result;
        }
        const result = await work(tx, current);
        await tx.put("requests", {
          ...base(createHash("sha256").update(key).digest("hex").slice(0, 24)),
          key,
          fingerprint,
          result,
        });
        const auditSubject = result;
        await audit(tx, current, operation, auditSubject?.id ?? current.id);
        return result;
      });
    try {
      return await perform();
    } catch (error) {
      // A parallel caller may win the persistent request key. Re-enter with a fresh transaction.
      if (error.code === 11000) {
        try {
          return await perform();
        } catch (retry) {
          if (retry.code === 11000)
            fail(
              "A unique code, SKU, barcode or document already exists.",
              "DUPLICATE",
            );
          throw retry;
        }
      }
      throw error;
    }
  };
}
