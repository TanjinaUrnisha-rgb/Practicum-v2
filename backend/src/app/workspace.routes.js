import { z } from "zod";
import { success } from "../shared/http/api-response.js";
import { actor } from "../shared/http/route-input.js";
import { createResourceLists } from "../modules/reports/resource-lists.js";
export function registerWorkspaceRoutes(app, reports, store) {
  const listResource = createResourceLists(store);
  app.get("/api/v1/workspace", async (_req, res) =>
    res.json(success(await reports.workspace(actor(res)))),
  );
  for (const resource of [
    "products",
    "categories",
    "parties",
    "documents",
    "movements",
    "invoices",
    "staff",
  ]) {
    app.get("/api/v1/" + resource, async (req, res) => {
      const query = z
        .object({
          q: z.string().trim().max(100).optional(),
          status: z.string().max(40).optional(),
          kind: z.string().max(40).optional(),
          page: z.coerce.number().int().min(1).max(100000).default(1),
          pageSize: z.coerce.number().int().min(1).max(100).default(20),
        })
        .strict()
        .parse(req.query);
      const records = await listResource(actor(res), resource);
      const rows = records.filter(
        (row) =>
          (!query.status || row.status === query.status) &&
          (!query.kind || row.kind === query.kind) &&
          (!query.q ||
            [row.name, row.sku, row.number, row.code, row.partyName]
              .filter(Boolean)
              .join(" ")
              .toLowerCase()
              .includes(query.q.toLowerCase())),
      );
      res.json(
        success({
          items: rows.slice(
            (query.page - 1) * query.pageSize,
            query.page * query.pageSize,
          ),
          total: rows.length,
          page: query.page,
          pageSize: query.pageSize,
        }),
      );
    });
  }
}
