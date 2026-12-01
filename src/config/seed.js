import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sequelize } from "./database.js";
import { syncModels } from "../models/index.js";
import { env } from "./env.js";
import { logger } from "./logger.js";

// Auto-seed para desarrollo: garantiza el esquema (sin dropear datos) y luego
// ejecuta la seccion "SEED DATA" de docs/seed.sql, que es IDEMPOTENTE
// (INSERT ... ON CONFLICT DO NOTHING): no trunca ni borra datos existentes.
// Gated por DB_SEED en .env y NODE_ENV=development (server.js).
//
// H52 (seguridad de datos):
//  - NUNCA se usa sync({ force: true }): dropear tablas destruiria datos.
//  - El reseteo total es EXPLICITO y solo en desarrollo: DB_RESET=true.
//  - Fuera de desarrollo el seed se omite por completo.

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_FILE = path.resolve(__dirname, "../../docs/seed.sql");
const DATA_MARKER = "SEED-DATA-START";
const RESET_MARKER = "SEED-RESET-START";

// Extrae la seccion del SQL delimitada por un marcador (hasta el final del
// archivo). Devuelve null si el marcador no existe.
const extractSection = (sql, marker) => {
  const markerIndex = sql.indexOf(marker);
  if (markerIndex === -1) return null;
  // Devuelve el SQL desde la linea siguiente al marcador.
  const lines = sql.slice(markerIndex).split("\n");
  return lines.slice(1).join("\n");
};

export const seedDatabase = async () => {
  // Defensa en profundidad: el seed es una herramienta SOLO de desarrollo.
  if (env.nodeEnv !== "development") {
    logger.warn("Seed omitido: solo se ejecuta en desarrollo (NODE_ENV=development).");
    return;
  }

  // 1. Garantizar el esquema SIN destruir datos (alter, nunca force:true).
  await syncModels();

  // 2. Ejecutar la seccion de datos de prueba del seed.sql (idempotente).
  const seedSql = readFileSync(SEED_FILE, "utf8");
  const dataSql = extractSection(seedSql, DATA_MARKER);
  if (!dataSql) {
    throw new Error(`No se encontro la seccion '${DATA_MARKER}' en docs/seed.sql`);
  }

  // 3. Reseteo total SOLO si se pide explicitamente (DB_RESET=true).
  if (process.env.DB_RESET === "true") {
    const resetSql = extractSection(seedSql, RESET_MARKER);
    if (!resetSql) {
      throw new Error(`No se encontro la seccion '${RESET_MARKER}' en docs/seed.sql`);
    }
    logger.warn("DB_RESET=true: truncando tablas antes de sembrar (solo desarrollo).");
    await sequelize.query(resetSql);
  }

  await sequelize.query(dataSql);

  logger.info("Base de datos sembrada con datos de prueba (seed idempotente).");
};
