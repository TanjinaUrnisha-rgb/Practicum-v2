import { z } from "zod";
import { success } from "../../shared/http/api-response.js";
import { actor, requestId, envelope } from "../../shared/http/route-input.js";
import { idSchema, requireAdmin } from "../../shared/values.js";

const documentAction = z.enum([
  "confirm",
  "issue",
  "cancel",
  "close",
  "submit",
  "post",
  "reverse",
]);

export function registerDocumentRoutes(app, documents) {
  app.post("/api/v1/documents", async (req, res) => {
    const b = envelope.parse(req.body);
    res.json(success(await documents.save(actor(res), requestId(req), b.data)));
  });
  app.put("/api/v1/documents/:id", async (req, res) => {
    const b = envelope.parse(req.body);
    res.json(
      success(
        await documents.save(
          actor(res),
          requestId(req),
          b.data,
          idSchema.parse(req.params.id),
          b.revision,
        ),
      ),
    );
  });
  app.post("/api/v1/documents/:id/:action", async (req, res) => {
    const b = z
        .object({
          revision: z.number().int().nonnegative(),
          reason: z.string().trim().min(1).max(200).optional(),
        })
        .strict()
        .parse(req.body),
      action = documentAction.parse(req.params.action);
    res.json(
      success(
        await documents.action(
          actor(res),
          requestId(req),
          idSchema.parse(req.params.id),
          action,
          b.revision,
          b.reason,
        ),
      ),
    );
  });
}
export function registerOpeningImportRoutes(app, imports) {
  app.post("/api/v1/imports/opening/preview", async (req, res) => {
    requireAdmin(actor(res));
    res.json(success(await imports.previewOpening(req.body)));
  });
  app.post("/api/v1/imports/opening/commit", async (req, res) =>
    res.json(
      success(
        await imports.importOpening(actor(res), requestId(req), req.body),
      ),
    ),
  );
}
