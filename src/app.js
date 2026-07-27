import express from "express";
import cors from "cors";
import morgan from "morgan";
import apiRoutes from "./routes/index.js";

export const app = express();

app.use(cors());
app.use(morgan("dev"));
app.use(express.json());

app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok", project: "UNO Capstone API" });
});

app.use("/api", apiRoutes);

// Manejador simple de errores no controlados
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ errors: ["Error interno del servidor."] });
});
