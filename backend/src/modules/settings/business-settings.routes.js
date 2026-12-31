import { actor, requestId, envelope } from "../../shared/http/route-input.js";
import { success } from "../../shared/http/api-response.js";
export function registerBusinessSettingsRoutes(app, settings) {
  app.put("/api/v1/settings/business", async (req, res) => {
    const b = envelope.parse(req.body);
    res.json(
      success(
        await settings.settings(actor(res), requestId(req), b.data, b.revision),
      ),
    );
  });
}
