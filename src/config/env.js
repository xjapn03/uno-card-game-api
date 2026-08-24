import dotenv from "dotenv";

dotenv.config();

/**
 * Parsea CORS_ORIGIN: soporta una lista separada por comas (p. ej.
 * "http://localhost:5173,http://192.168.1.11:5173") para permitir el acceso
 * de dispositivos de la red local durante el desarrollo. Un solo origen se
 * devuelve como string; sin valor, el comodin "*".
 */
export const parseCorsOrigins = (value) => {
  if (!value) return "*";
  const origins = value
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  return origins.length === 1 ? origins[0] : origins;
};

export const env = {
  port: process.env.PORT || 3000,
  nodeEnv: process.env.NODE_ENV || "development",
  jwtSecret: process.env.JWT_SECRET || "dev-secret",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "1h",
  corsOrigin: parseCorsOrigins(process.env.CORS_ORIGIN),
  dbSeed: process.env.DB_SEED || "false",
  logLevel: process.env.LOG_LEVEL || "info",
  db: {
    dialect: process.env.DB_DIALECT || "postgres",
    host: process.env.DB_HOST || "localhost",
    port: process.env.DB_PORT || 5432,
    name: process.env.DB_NAME || "uno_capstone",
    user: process.env.DB_USER || "postgres",
    password: process.env.DB_PASSWORD || "postgres",
  },
};
