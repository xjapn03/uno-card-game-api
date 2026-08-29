import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sequelize } from "../src/config/database.js";
import { logger } from "../src/config/logger.js";

// Runner de migraciones SQL (H55 camino a produccion):
//  - Cada archivo migrations/NNN-*.sql se aplica UNA vez dentro de una
//    transaccion y se registra en la tabla schema_migrations.
//  - Orden lexicografico de los archivos (prefijo numerico NNN).
//  - En produccion el arranque ejecuta runMigrations() (server.js) en lugar
//    de syncModels: sync con alter puede dropear columnas/indices; una
//    migracion es explicita y reversible (rollback de transaccion si falla).
//  - Dev/tests siguen usando syncModels (alter solo en dev, H55).

const DEFAULT_MIGRATIONS_DIR = fileURLToPath(
  new URL("../migrations", import.meta.url)
);

/**
 * Aplica las migraciones pendientes (archivos .sql ordenados) y registra cada
 * una en schema_migrations. Devuelve la cantidad de migraciones aplicadas.
 * @param {string} [dir] - directorio de migraciones (default ../migrations).
 */
export const runMigrations = async (dir = DEFAULT_MIGRATIONS_DIR) => {
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name character varying(255) PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);

  const files = readdirSync(dir)
    .filter((file) => file.endsWith(".sql"))
    .sort();

  const [rows] = await sequelize.query("SELECT name FROM schema_migrations");
  const applied = new Set(rows.map((row) => row.name));
  const pending = files.filter((file) => !applied.has(file));

  for (const file of pending) {
    const sql = readFileSync(path.join(dir, file), "utf8");
    const transaction = await sequelize.transaction();
    try {
      // El archivo puede traer varios statements: pg los ejecuta en modo
      // simple (sin parametros) dentro de la transaccion.
      await sequelize.query(sql, { transaction });
      await sequelize.query(
        "INSERT INTO schema_migrations (name) VALUES (?)",
        { transaction, replacements: [file] }
      );
      await transaction.commit();
      logger.info(`Migracion aplicada: ${file}`);
    } catch (error) {
      await transaction.rollback();
      logger.error(`Migracion fallida: ${file}`, { message: error.message });
      throw error;
    }
  }

  if (pending.length === 0) {
    logger.info("Sin migraciones pendientes.");
  }
  return pending.length;
};

// Ejecucion directa (npm run migrate): aplica y cierra la conexion.
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try {
    const appliedCount = await runMigrations();
    logger.info(`Migraciones aplicadas: ${appliedCount}`);
    await sequelize.close();
  } catch (error) {
    logger.error("No fue posible ejecutar las migraciones", {
      message: error.message,
    });
    process.exit(1);
  }
}
