import winston from "winston";
import DailyRotateFile from "winston-daily-rotate-file";
import { env } from "./env.js";

// Logger central (Req. 13) con winston.
//
// OPCIONES DE MONITOREO elegidas:
//   - Formato JSON estructurado: cada log es una linea parseable por cualquier
//     agregador (ELK, Grafana Loki + Promtail, AWS CloudWatch, etc.).
//   - Console transport: salida estandar para docker (docker logs) y dev.
//   - Archivo rotatorio (winston-daily-rotate-file): los ERRORES se rotan por
//     dia, comprimidos y con retencion configurable; evita logs infinitos.
//   - Nivel configurable via LOG_LEVEL (debug < info < warn < error).
//
// En entorno "test" no se escribe a disco (no ensucia el CI ni los tests).
const transports = [new winston.transports.Console()];

if (env.nodeEnv !== "test") {
  transports.push(
    new DailyRotateFile({
      filename: "logs/error-%DATE%.log",
      datePattern: "YYYY-MM-DD",
      level: "error",
      zippedArchive: true,
      maxFiles: process.env.LOG_MAX_FILES || "14d",
      maxSize: process.env.LOG_MAX_SIZE || "20m",
    })
  );
}

export const logger = winston.createLogger({
  level: env.logLevel,
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports,
});
