import { success } from "../../shared/http/api-response.js";
import { actor, requestId } from "../../shared/http/route-input.js";
import { registerMasterSave } from "../../shared/http/master-routes.js";
export function registerStaffRoutes(app, users) {
  registerMasterSave(app, "staff", users.staff);
  app.post("/api/v1/account/password", async (req, res) => {
    const result = await users.changePassword(
      actor(res),
      requestId(req),
      req.body,
    );
    res.json(success(result));
  });
}
