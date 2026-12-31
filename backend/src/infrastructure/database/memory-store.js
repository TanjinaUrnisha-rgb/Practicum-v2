import { randomBytes } from "node:crypto";
import { tables } from "./tables.js";
import { parseRecord } from "./record-schemas.js";
/** Explicit sample-data runtime. A failed operation discards its complete working snapshot. */
export function createMemoryStore() {
  let data = Object.fromEntries(tables.map((table) => [table, new Map()]));
  let tail = Promise.resolve();
  return {
    mode: "demo",
    requestSecret: randomBytes(32),
    transaction(work) {
      const operation = tail.then(async () => {
        const working = structuredClone(data);
        const tx = {
          async get(table, id) {
            return structuredClone(working[table].get(id) ?? null);
          },
          async findOne(table, filter) {
            const records = [...working[table].values()];
            const record = records.find((record) => matches(record, filter));
            return structuredClone(record ?? null);
          },
          async list(table, filter = {}) {
            const records = [...working[table].values()];
            return structuredClone(
              records.filter((record) => matches(record, filter)),
            );
          },
          async put(table, record) {
            working[table].set(record.id, parseRecord(table, record));
          },
        };
        const result = await work(tx);
        data = working;
        return structuredClone(result);
      });
      tail = operation.catch(() => undefined);
      return operation;
    },
    async close() {
      await tail;
    },
  };
}
function matches(record, filter) {
  return Object.entries(filter).every(
    ([field, value]) => record[field] === value,
  );
}
