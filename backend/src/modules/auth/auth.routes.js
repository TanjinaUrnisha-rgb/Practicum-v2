import express from "express";
import { ApiError } from "../../shared/errors/application-error.js";
import { success } from "../../shared/http/api-response.js";
export function registerAuthRoutes(app, auth) {
  const attempts = new Map();
  const rateLimit = (req, _res, next) => {
    const now = Date.now();
    for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
    const ip = req.ip ?? "local";
    let item = attempts.get(ip);
    if (!item) item = { count: 0, until: now + 15 * 60 * 1000 };
    if (++item.count > 50)
      return next(
        new ApiError(
          429,
          "RATE_LIMIT",
          "Too many sign-in attempts. Try later.",
        ),
      );
    if (attempts.size < 10000 || attempts.has(ip)) attempts.set(ip, item);
    else
      return next(
        new ApiError(429, "RATE_LIMIT", "Sign-in is temporarily busy."),
      );
    next();
  };
  const cookieOptions = {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/api/v1/auth",
    maxAge: 12 * 60 * 60 * 1000,
  };
  const readCookie = (req) => {
    const value = req.headers.cookie
      ?.split(";")
      .map((v) => v.trim())
      .find((v) => v.startsWith("inventory_refresh="))
      ?.slice("inventory_refresh=".length);
    return value ?? "";
  };
  const signedIn = (result, res) => {
    const { refresh, ...safe } = result;
    res.cookie("inventory_refresh", refresh, cookieOptions);
    res.json(success(safe));
  };
  app.post(
    "/api/v1/auth/login",
    express.json({ limit: "10kb" }),
    rateLimit,
    async (req, res) => signedIn(await auth.login(req.body), res),
  );
  app.post("/api/v1/auth/refresh", async (req, res) =>
    signedIn(await auth.refresh(readCookie(req)), res),
  );
  app.post("/api/v1/auth/logout", async (req, res) => {
    await auth.logout(readCookie(req));
    res.clearCookie("inventory_refresh", { path: cookieOptions.path });
    res.json(success({ ok: true }));
  });
  app.use("/api/v1", async (req, res, next) => {
    try {
      res.locals.actor = await auth.authenticate(req.headers.authorization);
      next();
    } catch (e) {
      next(e);
    }
  });
}
