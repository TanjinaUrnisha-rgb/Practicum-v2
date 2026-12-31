import { z } from "zod";
export const actor = (res) => res.locals.actor;
export const requestId = (req) =>
  z.string().uuid().parse(req.headers["idempotency-key"]);
export const envelope = z
  .object({
    data: z.unknown(),
    revision: z.number().int().nonnegative().default(0),
  })
  .strict();
