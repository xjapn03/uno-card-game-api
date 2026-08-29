import dotenv from "dotenv";

dotenv.config();

/**
 * Parsea CORS_ORIGIN: soporta una lista separada por comas (p. ej.
 * "http://localhost:5173,http://192.168.0.10:5173") para permitir el acceso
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

// H24: en produccion las variables criticas son OBLIGATORIAS y no pueden ser
// los defaults de desarrollo. Fallar rapido en el arranque (no en runtime)
// evita desplegar con secretos debiles. Se lee process.env en vivo para
// poder testear el guard.
export const assertSecureProductionEnv = () => {
  if (process.env.NODE_ENV !== "production") return;

  if (!process.env.JWT_SECRET || process.env.JWT_SECRET === "dev-secret") {
    throw new Error(
      "JWT_SECRET es obligatorio en produccion (y no debe ser el default 'dev-secret')."
    );
  }
  if (!process.env.DB_PASSWORD || process.env.DB_PASSWORD === "postgres") {
    throw new Error(
      "DB_PASSWORD es obligatorio en produccion (y no debe ser el default de desarrollo 'postgres')."
    );
  }
};

// Se ejecuta al importar: cualquier import de env aborta el arranque si el
// entorno de produccion esta mal configurado.
assertSecureProductionEnv();
