import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sequelize } from "./database.js";
import { logger } from "./logger.js";

// Auto-seed para desarrollo: recrea el esquema desde cero (drop + create) y
// luego ejecuta la seccion "SEED DATA" de docs/seed.sql, que trunca las tablas
// y las puebla con datos de prueba. Gated por DB_SEED en .env y NODE_ENV=development.

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_FILE = path.resolve(__dirname, "../../docs/seed.sql");
const DATA_MARKER = "SEED-DATA-START";

const extractSeedData = (sql) => {
  const markerIndex = sql.indexOf(DATA_MARKER);
  if (markerIndex === -1) {
    throw new Error("No se encontro la seccion 'SEED DATA' en docs/seed.sql");
  }
  // Devuelve el SQL desde la linea siguiente al marcador.
  const lines = sql.slice(markerIndex).split("\n");
  return lines.slice(1).join("\n");
};

export const seedDatabase = async () => {
  // 1. Recrear el esquema desde cero (drop + create) con los modelos.
  await sequelize.sync({ force: true });

  // 2. Ejecutar la seccion de datos de prueba del seed.sql.
  const seedSql = readFileSync(SEED_FILE, "utf8");
  const dataSql = extractSeedData(seedSql);
  await sequelize.query(dataSql);

  logger.info("Base de datos truncada y sembrada con datos de prueba.");
};
