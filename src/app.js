import express from "express";
import cors from "cors";
import morgan from "morgan";
import apiRoutes from "./routes/index.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { errorHandler } from "./middlewares/error.middleware.js";

export const app = express();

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

app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok", project: "UNO Capstone API" });
});

app.use("/api", apiRoutes);

// Manejador centralizado de errores no controlados: registra (logger) y
// responde el status correcto (errorStatus). Errores desconocidos -> 500.
app.use(errorHandler);
