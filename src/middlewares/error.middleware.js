import { logger } from "../config/logger.js";
import { errorStatus } from "../errors/index.js";

// Middleware final de errores no controlados.
// SRP: el LOGGER registra el error y `errorStatus` decide el status HTTP;
// el logger no decide status y el handler no registra (no se reemplazan).

export const errorHandler = (err, _req, res, _next) => {
  const status = errorStatus(err);
  logger.error("Unhandled error", {
    statusCode: status,
    message: err?.message || "Error interno del servidor.",
    stack: err?.stack,
  });
  res.status(status).json({ errors: [err?.message || "Error interno del servidor."] });
};
