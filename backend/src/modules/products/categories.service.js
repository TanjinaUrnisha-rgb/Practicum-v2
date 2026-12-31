import { z } from "zod";
import {
  base,
  changed,
  fail,
  get,
  revision,
  text,
} from "../../shared/values.js";
import { createOperations } from "../../shared/run-mutation.js";
export function createCategories(store) {
  const mutate = createOperations(store);
  return {
    category(actor, requestId, input, id, expectedRevision = 0) {
      const data = z
        .object({
          name: text,
          status: z.enum(["active", "inactive"]).default("active"),
        })
        .strict()
        .parse(input);
      return mutate(
        {
          actor,
          operation: "category.save",
          requestId,
          payload: { data, id, expectedRevision },
          permission: "manager",
        },
        async (tx) => {
          const before = id ? await get(tx, "categories", id) : null;
          if (before) revision(before, expectedRevision);
          if (
            (await tx.list("categories")).some(
              (c) =>
                c.id !== id && c.name.toLowerCase() === data.name.toLowerCase(),
            )
          )
            fail("Category already exists.");
          const record = before
            ? changed({ ...before, ...data })
            : { ...base(), ...data };
          await tx.put("categories", record);
          return record;
        },
      );
    },
  };
}
