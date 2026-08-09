import express from "express";
import cors from "cors";
import morgan from "morgan";
import apiRoutes from "./routes/index.js";
import { errorStatus } from "./errors/index.js";
import { env } from "./config/env.js";

export const app = express();

// No exponer el encabezado X-Powered-By (evita divulgar la version de Express).
app.disable("x-powered-by");

// CORS restringido a un origen configurable; por defecto abierto para desarrollo.
app.use(cors({ origin: env.corsOrigin }));
app.use(morgan("dev"));
app.use(express.json());

app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok", project: "UNO Capstone API" });
});

app.use("/api", apiRoutes);

// Manejador centralizado de errores no controlados.
// Mapea errores de dominio a codigos de estado (ver src/errors/index.js);
// los errores desconocidos devuelven 500.
app.use((err, _req, res, _next) => {
  console.error(err);
  const status = errorStatus(err);
  res.status(status).json({ errors: [err.message || "Error interno del servidor."] });
});
