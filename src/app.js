import express from "express";
import cors from "cors";
import morgan from "morgan";
import helmet from "helmet";
import apiRoutes from "./routes/index.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { errorHandler } from "./middlewares/error.middleware.js";
import { cacheMiddleware } from "./middlewares/cache.instance.js";
import { invalidateOnWrite } from "./middlewares/cache-invalidate.js";
import { trackingMiddleware } from "./middlewares/tracking.middleware.js";

export const app = express();

// H1: la cache NO se monta a nivel de app (antes de la autenticacion): en un
// HIT cortaria el flujo sin validar el token (bypass de auth con tokens
// revocados/expirados). La instancia se monta a nivel de RUTA, despues de
// `authenticate`, en los endpoints que se cachean (p. ej. leaderboard). Aqui
// solo se registra invalidacion por escritura y la ruta de estadisticas.

// No exponer el encabezado X-Powered-By (evita divulgar la version de Express).
app.disable("x-powered-by");

// H26: encabezados de seguridad por defecto (CSP, nosniff, frame-options, etc.).
// La API responde JSON (no HTML), asi que el CSP por defecto no bloquea nada
// del lado del cliente; es defensa en profundidad para cualquier contenido
// reflejado y para navegadores antiguos.
app.use(helmet());

// Detras de nginx (docker-compose) el rate limiter (H27) debe honrar
// X-Forwarded-For: solo se confia en el salto inmediato (el proxy de la SPA).
app.set("trust proxy", 1);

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
// Se registra ANTES de las rutas para que esta ruta nunca quede en cache.
app.get("/api/cache-stats", (_req, res) => {
  res.json(cacheMiddleware.stats());
});

// Invalidacion por escritura: ante un POST/PUT/DELETE exitoso se limpia la
// cache, evitando que los GET cacheados queden stale. En test la cache esta
// desactivada.
app.use(invalidateOnWrite(cacheMiddleware));

app.use("/api", apiRoutes);

// Manejador centralizado de errores no controlados: registra (logger) y
// responde el status correcto (errorStatus). Errores desconocidos -> 500.
app.use(errorHandler);
