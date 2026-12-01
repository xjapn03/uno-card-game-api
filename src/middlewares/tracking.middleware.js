import { Tracking } from "../models/tracking.model.js";
import { logger } from "../config/logger.js";

/**
 * Middleware de orden superior que intercepta cada solicitud entrante,
 * calcula el tiempo de respuesta usando el evento 'finish' de res,
 * y almacena las metricas en la base de datos (D.8 Laboratorio).
 */
export const trackingMiddleware = (req, res, next) => {
  const start = Date.now();

  res.on("finish", async () => {
    try {
      const responseTime = Date.now() - start;
      const endpointAccess = req.route ? req.originalUrl.split("?")[0] : req.path;
      const requestMethod = req.method;
      const statusCode = res.statusCode;
      const userId = req.user ? String(req.user.userId) : null;

      // Se guarda asincronamente sin bloquear la respuesta al cliente
      await Tracking.create({
        endpointAccess,
        requestMethod,
        statusCode,
        responseTime,
        requestCount: 1, // Por diseño, cada registro equivale a 1 request
        timestamp: new Date(),
        userId,
      });
    } catch (error) {
      logger.error(`Error guardando metricas de tracking: ${error.message}`);
    }
  });

  next();
};
