import { Sequelize } from "sequelize";
import { env } from "./env.js";
import { logger } from "./logger.js";

export const sequelize = new Sequelize(
  env.db.name,
  env.db.user,
  env.db.password,
  {
    host: env.db.host,
    port: env.db.port,
    dialect: env.db.dialect,
    // Req. 13: los SQL de Sequelize van a nivel debug (solo visibles con LOG_LEVEL=debug).
    logging: env.nodeEnv === "development" ? (sql) => logger.debug(sql) : false,
  }
);

export const connectDatabase = async () => {
  try {
    await sequelize.authenticate();
    logger.info("Conexion a la base de datos establecida correctamente.");
  } catch (error) {
    logger.error("No se pudo conectar a la base de datos:", error.message);
    throw error;
  }
};
