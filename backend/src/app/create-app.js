import express from "express";
import { randomBytes, randomUUID } from "node:crypto";
import { ApiError } from "../shared/errors/application-error.js";
import { success } from "../shared/http/api-response.js";
import { createAuth } from "../modules/auth/auth.service.js";
import { createDocuments } from "../modules/documents/documents.service.js";
import { createReports } from "../modules/reports/reports.service.js";
import { createMedia } from "../modules/media/media.service.js";
import { createProducts } from "../modules/products/products.service.js";
import { createCategories } from "../modules/products/categories.service.js";
import { createProductImport } from "../modules/products/product-import.js";
import { createParties } from "../modules/parties/parties.service.js";
import { createBusinessSettings } from "../modules/settings/business-settings.service.js";
import { registerAuthRoutes } from "../modules/auth/auth.routes.js";
import { registerStaffRoutes } from "../modules/users/users.routes.js";
import { createAccountManagement } from "../modules/users/users.service.js";
import {
  registerProductImageRoutes,
  registerProductRoutes,
} from "../modules/products/products.routes.js";
import { registerPartyRoutes } from "../modules/parties/parties.routes.js";
import { registerBusinessSettingsRoutes } from "../modules/settings/business-settings.routes.js";
import {
  registerDocumentRoutes,
  registerOpeningImportRoutes,
} from "../modules/documents/documents.routes.js";
import { createOpeningImport } from "../modules/documents/opening-import.js";
import { registerReportRoutes } from "../modules/reports/reports.routes.js";
import { registerWorkspaceRoutes } from "./workspace.routes.js";
import { handleHttpError } from "./http-errors.js";
export function createApp(
  store,
  key = randomBytes(32),
  origin = "http://127.0.0.1:5174",
) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", false);
  app.use((req, res, next) => {
    res.locals.requestId = randomUUID();
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "same-origin",
      "X-Frame-Options": "DENY",
      "Cache-Control": "no-store",
    });
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      req.headers.origin &&
      req.headers.origin !== origin
    )
      return next(
        new ApiError(403, "ORIGIN_DENIED", "Request origin is not allowed."),
      );
    next();
  });
  app.get("/health", (_req, res) =>
    res.json({
      status: "ok",
      ready: Boolean(store),
      mode: store?.mode ?? "deferred",
    }),
  );
  app.get("/api/v1/status", (_req, res) =>
    res.json(
      success({
        mode: store?.mode ?? "deferred",
        sampleData: store?.mode === "demo",
        message: store
          ? ""
          : "Database is deferred. Start the explicitly labelled demo or configure a dedicated MongoDB replica set.",
      }),
    ),
  );
  if (!store) {
    app.use("/api", (_req, _res, next) =>
      next(
        new ApiError(
          503,
          "DATABASE_DEFERRED",
          "Start the labelled demo or explicitly configure MongoDB.",
        ),
      ),
    );
  } else {
    const auth = createAuth(store, key);
    const reports = createReports(store);
    const media = createMedia(store);
    registerAuthRoutes(app, auth);
    registerWorkspaceRoutes(app, reports, store);
    registerReportRoutes(app, reports);
    registerProductImageRoutes(app, media);
    app.use("/api/v1", express.json({ limit: "2mb", strict: true }));
    registerProductRoutes(
      app,
      createProducts(store),
      createCategories(store),
      createProductImport(store),
      media,
    );
    registerPartyRoutes(app, createParties(store));
    registerStaffRoutes(app, createAccountManagement(store));
    registerBusinessSettingsRoutes(app, createBusinessSettings(store));
    registerDocumentRoutes(app, createDocuments(store));
    registerOpeningImportRoutes(app, createOpeningImport(store));
  }
  app.use((_req, _res, next) =>
    next(new ApiError(404, "NOT_FOUND", "Route not found.")),
  );
  app.use(handleHttpError);
  return app;
}
