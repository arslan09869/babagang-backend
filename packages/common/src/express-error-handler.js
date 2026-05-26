// packages/common/src/express-error-handler.js
import { normalizeError } from "./normalize-error.js";

export function expressErrorHandler(options = {}) {
  const env = options.env || process.env.NODE_ENV || "development";

  return (error, req, res, _next) => {
    console.error("Unhandled request error", {
      method: req.method,
      url: req.originalUrl,
      error,
    });

    const payload = normalizeError(error, { env });
    return res.status(payload.statusCode).json(payload);
  };
}