import { z } from "zod";
import { changed, get, note, revision, text } from "../../shared/values.js";
import { createOperations } from "../../shared/run-mutation.js";
const settingsInput = z
  .object({
    name: text,
    address: note,
    phone: z.string().max(40).default(""),
    email: z.union([z.string().email(), z.literal("")]).default(""),
    defaultTaxBps: z.number().int().min(0).max(10000).default(0),
  })
  .strict();
export function createBusinessSettings(store) {
  const mutate = createOperations(store);
  return {
    settings(actor, requestId, input, expectedRevision) {
      const data = settingsInput.parse(input);
      return mutate(
        {
          actor,
          operation: "settings.save",
          requestId,
          payload: { data, expectedRevision },
          permission: "admin",
        },
        async (tx) => {
          const before = await get(tx, "settings", "business0000000000000000");
          revision(before, expectedRevision);
          const record = changed({ ...before, ...data });
          await tx.put("settings", record);
          return record;
        },
      );
    },
  };
}
