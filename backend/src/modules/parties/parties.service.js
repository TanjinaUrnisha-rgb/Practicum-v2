import { z } from "zod";
import {
  base,
  changed,
  fail,
  get,
  note,
  revision,
  text,
} from "../../shared/values.js";
import { createOperations } from "../../shared/run-mutation.js";
const partyInput = z
  .object({
    kind: z.enum(["supplier", "customer"]),
    code: text,
    name: text,
    email: z.union([z.string().email(), z.literal("")]).default(""),
    phone: z.string().trim().max(40).default(""),
    address: note,
    notes: note,
    status: z.enum(["active", "inactive"]).default("active"),
  })
  .strict();
export function createParties(store) {
  const mutate = createOperations(store);
  return {
    party(actor, requestId, input, id, expectedRevision = 0) {
      const data = partyInput.parse(input);
      return mutate(
        {
          actor,
          operation: "party.save",
          requestId,
          payload: { data, id, expectedRevision },
          permission: data.kind === "supplier" ? "manager" : "staff",
        },
        async (tx) => {
          const before = id ? await get(tx, "parties", id) : null;
          if (before) {
            revision(before, expectedRevision);
            if (before.kind !== data.kind) fail("Party type cannot change.");
          }
          const code = data.code.toUpperCase();
          if (
            (await tx.list("parties")).some(
              (p) => p.id !== id && p.kind === data.kind && p.code === code,
            )
          )
            fail("Party code already exists.");
          const record = before
            ? changed({ ...before, ...data, code })
            : { ...base(), ...data, code };
          await tx.put("parties", record);
          return record;
        },
      );
    },
  };
}
