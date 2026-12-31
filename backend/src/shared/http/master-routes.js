import { idSchema } from "../values.js";
import { actor, envelope, requestId } from "./route-input.js";
import { success } from "./api-response.js";
export function registerMasterSave(app, resource, save) {
  const handler = async (req, res) => {
    const body = envelope.parse(req.body);
    const id = req.params.id ? idSchema.parse(req.params.id) : undefined;
    res.json(
      success(
        await save(actor(res), requestId(req), body.data, id, body.revision),
      ),
    );
  };
  app.post("/api/v1/" + resource, handler);
  app.put("/api/v1/" + resource + "/:id", handler);
}
