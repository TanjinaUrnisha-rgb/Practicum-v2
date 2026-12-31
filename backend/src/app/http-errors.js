import { ZodError } from "zod";
import { ApiError } from "../shared/errors/application-error.js";
import { failure } from "../shared/http/api-response.js";
export function handleHttpError(error, _req, res, _next) {
  if (error instanceof ZodError)
    return res
      .status(400)
      .json(
        failure(
          "VALIDATION_ERROR",
          error.issues
            .map((i) => `${i.path.join(".") || "Request"}: ${i.message}`)
            .join("; "),
          res.locals.requestId,
        ),
      );
  if (error instanceof ApiError)
    return res
      .status(error.status)
      .json(failure(error.code, error.message, res.locals.requestId));
  if (error instanceof Error && error.name === "InventoryConflictError")
    return res
      .status(409)
      .json(
        failure(
          "STOCK_CONFLICT",
          "Check the product, quantity and reserved stock.",
          res.locals.requestId,
        ),
      );
  if (
    error &&
    typeof error === "object" &&
    "type" in error &&
    error.type === "entity.too.large"
  )
    return res
      .status(413)
      .json(
        failure(
          "PAYLOAD_TOO_LARGE",
          "Uploaded content is too large.",
          res.locals.requestId,
        ),
      );
  if (error instanceof SyntaxError)
    return res
      .status(400)
      .json(
        failure("INVALID_JSON", "Invalid JSON request.", res.locals.requestId),
      );
  console.error(
    "Request failed:",
    error instanceof Error ? error.name : "UnknownError",
  );
  res
    .status(500)
    .json(
      failure(
        "INTERNAL_ERROR",
        "The request could not be completed.",
        res.locals.requestId,
      ),
    );
}
