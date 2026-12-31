import { z } from "zod";
import { success } from "../../shared/http/api-response.js";
import { actor } from "../../shared/http/route-input.js";
import { idSchema } from "../../shared/values.js";
const reportQuery = z
  .object({
    from: z.string().date().optional(),
    to: z.string().date().optional(),
    productId: idSchema.optional(),
    categoryId: idSchema.optional(),
    partyId: idSchema.optional(),
    format: z.enum(["json", "csv"]).default("json"),
  })
  .strict();
function escapeCsvCell(value) {
  const text = String(value ?? "");
  const safeText = /^[=+@\t\r-]/.test(text) ? "'" + text : text;
  return '"' + safeText.replaceAll('"', '""') + '"';
}
function reportCsv(rows) {
  const fields = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const header = fields.map(escapeCsvCell).join(",");
  const records = rows.map((row) => {
    const values = row;
    return fields.map((field) => escapeCsvCell(values[field])).join(",");
  });
  return "\uFEFF" + [header, ...records].join("\r\n");
}
export function registerReportRoutes(app, reports) {
  app.get("/api/v1/reports/:name", async (req, res) => {
    const filters = reportQuery.parse(req.query);
    const name = String(req.params.name);
    const rows = await reports.report(actor(res), name, filters);
    if (filters.format === "csv") {
      res.type("text/csv").attachment(`${name}.csv`).send(reportCsv(rows));
      return;
    }
    res.json(success(rows));
  });
}
