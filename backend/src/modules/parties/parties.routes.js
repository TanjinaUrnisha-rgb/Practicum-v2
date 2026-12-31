import { registerMasterSave } from "../../shared/http/master-routes.js";
export function registerPartyRoutes(app, parties) {
  registerMasterSave(app, "parties", parties.party);
}
