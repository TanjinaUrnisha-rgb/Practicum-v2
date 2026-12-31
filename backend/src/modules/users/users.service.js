import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  base,
  changed,
  fail,
  get,
  revision,
  text,
} from "../../shared/values.js";
import { createOperations } from "../../shared/run-mutation.js";
import { safeUser } from "../auth/auth.service.js";
import { passwordService } from "../auth/password.service.js";
export function createAccountManagement(store) {
  const mutate = createOperations(store);
  return {
    staff(actor, requestId, input, id, expectedRevision = 0) {
      const data = z
        .object({
          name: text,
          email: z
            .string()
            .email()
            .max(254)
            .transform((s) => s.toLowerCase()),
          role: z.enum(["admin", "manager", "clerk"]),
          status: z.enum(["active", "suspended"]).default("active"),
          password: z.string().optional(),
        })
        .strict()
        .parse(input);
      return mutate(
        {
          actor,
          operation: "staff.save",
          requestId,
          payload: { data, id, expectedRevision },
          permission: "admin",
        },
        async (tx) => {
          const sameEmail = await tx.findOne("users", { email: data.email });
          const before = id ? await get(tx, "users", id) : null;
          if (before) revision(before, expectedRevision);
          if (sameEmail && sameEmail.id !== id) fail("Email already exists.");
          if (
            before?.role === "admin" &&
            before.status === "active" &&
            (data.role !== "admin" || data.status !== "active") &&
            (await tx.list("users", { role: "admin", status: "active" }))
              .length <= 1
          )
            fail("Keep at least one active administrator.");
          if (!before && !data.password)
            fail("A new account requires a password.", "VALIDATION_ERROR", 400);
          const { password, ...profile } = data;
          const user = {
            ...(before ? changed(before) : base()),
            ...profile,
            passwordHash: password
              ? await passwordService.hash(password)
              : before.passwordHash,
            credentialVersion:
              before &&
              before.role === data.role &&
              before.status === data.status &&
              !password
                ? before.credentialVersion
                : randomUUID(),
          };
          await tx.put("users", user);
          return { ...safeUser(user), revision: user.revision };
        },
      );
    },
    changePassword(actor, requestId, input) {
      const data = z
        .object({ currentPassword: z.string(), password: z.string() })
        .strict()
        .parse(input);
      return mutate(
        {
          actor,
          operation: "password.change",
          requestId,
          payload: data,
          permission: "staff",
        },
        async (tx) => {
          const user = await get(tx, "users", actor.id);
          const valid = await passwordService.verify(
            user.passwordHash,
            data.currentPassword,
          );
          if (!valid)
            fail("Current password is incorrect.", "INVALID_PASSWORD", 400);
          await tx.put(
            "users",
            changed({
              ...user,
              passwordHash: await passwordService.hash(data.password),
              credentialVersion: randomUUID(),
            }),
          );
          return { id: actor.id };
        },
      );
    },
  };
}
