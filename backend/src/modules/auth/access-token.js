import { randomUUID } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";
import { idSchema } from "../../shared/values.js";
const claimsSchema = z
  .object({
    iss: z.string(),
    aud: z.string(),
    sub: idSchema,
    role: z.enum(["admin", "manager", "clerk"]),
    sid: z.string().uuid(),
    jti: z.string().uuid(),
    token_use: z.literal("access"),
    ver: z.literal(2),
    iat: z.number().int().nonnegative(),
    nbf: z.number().int().nonnegative(),
    exp: z.number().int(),
  })
  .strict();
export function createAccessTokens(config, now = Date.now) {
  const { key, issuer, audience, ttlSeconds } = config;
  if (
    key.length !== 32 ||
    !issuer ||
    !audience ||
    !Number.isSafeInteger(ttlSeconds) ||
    ttlSeconds < 60 ||
    ttlSeconds > 900
  ) {
    throw new Error("Invalid access token configuration");
  }
  return {
    async issue(id, role, sid) {
      const issuedAt = Math.floor(now() / 1000);
      const claims = claimsSchema.parse({
        iss: issuer,
        aud: audience,
        sub: id.toLowerCase(),
        role,
        sid,
        jti: randomUUID(),
        token_use: "access",
        ver: 2,
        iat: issuedAt,
        nbf: issuedAt,
        exp: issuedAt + ttlSeconds,
      });
      const accessToken = await new SignJWT(claims)
        .setProtectedHeader({ alg: "HS256", typ: "JWT" })
        .sign(key);
      return {
        accessToken,
        tokenType: "Bearer",
        expiresIn: ttlSeconds,
      };
    },
    async verify(token) {
      if (token.length > 4096) throw new Error("Invalid access token");
      const result = await jwtVerify(token, key, {
        algorithms: ["HS256"],
        typ: "JWT",
        issuer,
        audience,
        currentDate: new Date(now()),
      });
      const claims = claimsSchema.parse(result.payload);
      if (
        claims.iat !== claims.nbf ||
        claims.iat > Math.floor(now() / 1000) ||
        claims.exp - claims.iat !== ttlSeconds
      ) {
        throw new Error("Invalid access token lifetime");
      }
      return claims;
    },
  };
}
