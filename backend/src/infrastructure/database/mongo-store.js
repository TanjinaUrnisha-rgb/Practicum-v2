import mongoose from "mongoose";
import { createTableSchema } from "./mongo-schema.js";
import { tables } from "./tables.js";
import { parseRecord } from "./record-schemas.js";
/** Each entity has its own collection. Record schemas validate writes in both adapters. */
export async function createMongoStore(
  uri,
  database,
  initialize = false,
  requestSecret = Buffer.from(
    process.env.AUTH_JWT_SECRET_KEY ?? "",
    "base64url",
  ),
) {
  if (requestSecret.length !== 32)
    throw new Error(
      "A 32-byte authentication key is required for persistent operation fingerprints.",
    );
  if (
    !/^[a-zA-Z0-9_-]{1,63}$/.test(database) ||
    ["admin", "local", "config"].includes(database)
  )
    throw new Error("Use a dedicated inventory database.");
  const connection = await mongoose
    .createConnection(uri, {
      dbName: database,
      autoIndex: false,
      autoCreate: false,
      serverSelectionTimeoutMS: 5000,
    })
    .asPromise();
  const models = {};
  for (const table of tables) {
    const model = connection.model(table, createTableSchema(table), table);
    models[table] = model;
    if (initialize) {
      await model.createCollection();
      await model.createIndexes();
    }
  }
  return {
    mode: "mongo",
    requestSecret,
    async transaction(work) {
      const session = await connection.startSession();
      try {
        // Driver retries write conflicts with a fresh snapshot; no external side effects occur in the callback.
        return await session.withTransaction(
          async () => {
            return work(transactionAdapter(models, session));
          },
          {
            readConcern: { level: "snapshot" },
            writeConcern: { w: "majority" },
          },
        );
      } finally {
        await session.endSession();
      }
    },
    async close() {
      await connection.close();
    },
  };
}
function transactionAdapter(models, session) {
  return {
    async get(table, id) {
      const row = await models[table]
        .findById(id)
        .session(session)
        .lean()
        .exec();
      return row?.record ?? null;
    },
    async findOne(table, filter) {
      const row = await models[table]
        .findOne(recordFilter(filter))
        .session(session)
        .lean()
        .exec();
      return row?.record ?? null;
    },
    async list(table, filter = {}) {
      const rows = await models[table]
        .find(recordFilter(filter))
        .session(session)
        .lean()
        .exec();
      return rows.map((row) => row.record);
    },
    async put(table, record) {
      const validated = parseRecord(table, record);
      await models[table]
        .replaceOne(
          { _id: record.id },
          { _id: validated.id, record: validated },
          { upsert: true, session },
        )
        .exec();
    },
  };
}
function recordFilter(filter) {
  return Object.fromEntries(
    Object.entries(filter).map(([field, value]) => ["record." + field, value]),
  );
}
