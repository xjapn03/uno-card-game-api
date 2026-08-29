import express from "express";
import cors from "cors";
import morgan from "morgan";
import { createRequire } from "node:module";
import apiRoutes from "./routes/index.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { errorHandler } from "./middlewares/error.middleware.js";
import { memoize } from "./middlewares/memoize.js";
import { invalidateOnWrite } from "./middlewares/cache-invalidate.js";
import { trackingMiddleware } from "./middlewares/tracking.middleware.js";

export const app = express();

// Configuracion del middleware de memorizacion (src/config/cache.config.json).
// En entorno de test se desactiva para no contaminar las suites de integracion.
const require = createRequire(import.meta.url);
const cacheConfig = require("./config/cache.config.json");

// Middleware de memorizacion: cachea respuestas GET (HIT/MISS) con expiracion
// (maxAge) y politica LRU (max). Los headers configurados (Authorization)
// participan en la clave para no mezclar datos entre usuarios.
const cacheMiddleware = memoize({ ...cacheConfig, enabled: env.nodeEnv !== "test" });

// No exponer el encabezado X-Powered-By (evita divulgar la version de Express).
app.disable("x-powered-by");

// CORS restringido a un origen configurable; por defecto abierto para desarrollo.
app.use(cors({ origin: env.corsOrigin }));

// Logs de acceso HTTP (morgan) redirigidos a winston (Req. 13): los requests
// quedan en el mismo flujo de logs estructurados (JSON) que los errores.
app.use(
  morgan(env.nodeEnv === "production" ? "combined" : "dev", {
    stream: { write: (message) => logger.info(message.trim()) },
  })
);

app.use(express.json());

// D.8 Laboratorio: Middleware de tracking global
app.use(trackingMiddleware);

app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok", project: "UNO Capstone API" });
});

// Estadisticas de la cache (acumuladores del middleware de memorizacion).
// Se registra ANTES del middleware para que esta ruta nunca quede en cache.
app.get("/api/cache-stats", (_req, res) => {
  res.json(cacheMiddleware.stats());
});

app.use(cacheMiddleware);

// Invalidacion por escritura: ante un POST/PUT/DELETE exitoso se limpia la
// cache, evitando que los GET de la partida queden stale (p. ej. /players
// tras /ready, o /games/:id tras /start). En test el cache esta desactivado.
app.use(invalidateOnWrite(cacheMiddleware));

app.use("/api", apiRoutes);

// Manejador centralizado de errores no controlados: registra (logger) y
// responde el status correcto (errorStatus). Errores desconocidos -> 500.
app.use(errorHandler);
