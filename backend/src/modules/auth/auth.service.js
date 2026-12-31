import { createHash, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { audit, base, changed, fail } from "../../shared/values.js";
import { createAccessTokens } from "./access-token.js";
import { passwordService } from "./password.service.js";
export function safeUser(user) {
  const { id, name, email, role, status, credentialVersion } = user;
  return { id, name, email, role, status, credentialVersion };
}
const loginInput = z
  .object({
    email: z
      .string()
      .email()
      .max(254)
      .transform((email) => email.trim().toLowerCase()),
    password: z.string().min(1).max(256),
  })
  .strict();
const sessionLifetimeMs = 12 * 60 * 60 * 1000;
function isCurrentSession(session) {
  if (!session || session.revoked) return false;
  const hasExpired = Date.parse(session.expiresAt) <= Date.now();
  return !hasExpired;
}
const digest = (token) => createHash("sha256").update(token).digest("hex");
export function createAuth(store, key) {
  const tokens = createAccessTokens({
    key,
    issuer: "inventory-management",
    audience: "inventory-staff",
    ttlSeconds: 600,
  });
  return {
    async login(input) {
      const data = loginInput.parse(input);
      return store.transaction(async (tx) => {
        const user = await tx.findOne("users", { email: data.email });
        const valid =
          user &&
          (await passwordService.verify(user.passwordHash, data.password));
        if (!user || !valid || user.status !== "active")
          fail("Email or password is incorrect.", "INVALID_LOGIN", 401);
        const raw = randomBytes(32).toString("base64url");
        const sid = randomUUID();
        const session = {
          ...base(),
          sid,
          userId: user.id,
          credentialVersion: user.credentialVersion,
          refreshHash: digest(raw),
          usedHashes: [],
          expiresAt: new Date(Date.now() + sessionLifetimeMs).toISOString(),
          revoked: false,
        };
        await tx.put("sessions", session);
        await audit(tx, user, "auth.login", user.id);
        return {
          ...(await tokens.issue(user.id, user.role, sid)),
          user: safeUser(user),
          refresh: sid + "." + raw,
        };
      });
    },
    async authenticate(header) {
      if (typeof header !== "string" || !header.startsWith("Bearer "))
        fail("Sign in to continue.", "UNAUTHENTICATED", 401);
      let claims;
      try {
        claims = await tokens.verify(header.slice(7));
      } catch {
        fail("Session expired. Sign in again.", "UNAUTHENTICATED", 401);
      }
      return store.transaction(async (tx) => {
        const session = await tx.findOne("sessions", { sid: claims.sid });
        const user = await tx.get("users", claims.sub);
        if (
          !isCurrentSession(session) ||
          !user ||
          user.status !== "active" ||
          session.credentialVersion !== user.credentialVersion ||
          user.role !== claims.role
        )
          fail("Session access is no longer valid.", "UNAUTHENTICATED", 401);
        return safeUser(user);
      });
    },
    async refresh(cookie) {
      const [sid, raw] = cookie.split(".");
      if (
        !sid ||
        !raw ||
        !/^[a-f0-9-]{36}$/.test(sid) ||
        !/^[A-Za-z0-9_-]{43}$/.test(raw)
      )
        fail("Sign in to continue.", "UNAUTHENTICATED", 401);
      const result = await store.transaction(async (tx) => {
        const session = await tx.findOne("sessions", { sid });
        if (!isCurrentSession(session)) return null;
        const user = await tx.get("users", session.userId);
        if (
          !user ||
          user.status !== "active" ||
          user.credentialVersion !== session.credentialVersion
        )
          return null;
        const hash = digest(raw);
        if (session.refreshHash !== hash) {
          if (session.usedHashes.includes(hash))
            await tx.put("sessions", changed({ ...session, revoked: true }));
          return null;
        }
        if (session.usedHashes.length >= 1000) {
          await tx.put("sessions", changed({ ...session, revoked: true }));
          return null;
        }
        const next = randomBytes(32).toString("base64url");
        await tx.put(
          "sessions",
          changed({
            ...session,
            refreshHash: digest(next),
            usedHashes: [...session.usedHashes, hash],
          }),
        );
        return {
          ...(await tokens.issue(user.id, user.role, sid)),
          user: safeUser(user),
          refresh: sid + "." + next,
        };
      });
      if (!result)
        fail("Session expired. Sign in again.", "UNAUTHENTICATED", 401);
      return result;
    },
    async logout(cookie) {
      const sid = cookie.split(".")[0];
      await store.transaction(async (tx) => {
        const session = await tx.findOne("sessions", { sid });
        if (session)
          await tx.put("sessions", changed({ ...session, revoked: true }));
      });
    },
  };
}
