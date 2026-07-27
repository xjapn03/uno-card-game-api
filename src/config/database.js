import { Sequelize } from "sequelize";
import { env } from "./env.js";

export const sequelize = new Sequelize(
  env.db.name,
  env.db.user,
  env.db.password,
  {
    host: env.db.host,
    port: env.db.port,
    dialect: env.db.dialect,
    logging: env.nodeEnv === "development" ? console.log : false,
  }
);

export const connectDatabase = async () => {
  try {
    await sequelize.authenticate();
    console.log("Conexion a la base de datos establecida correctamente.");
  } catch (error) {
    console.error("No se pudo conectar a la base de datos:", error.message);
    throw error;
  }
};
