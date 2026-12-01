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

// H60: validacion de entorno en el arranque (fail-fast ante typos). Un typo
// en DB_HOST o DB_PORT falla AQUI con un mensaje claro, no minutos despues al
// conectar a la BD o al escuchar en un puerto invalido. Se exporta para
// testear con configs explicitas; en el arranque valida el snapshot real.
export const validateEnv = (config = env) => {
  const errors = [];

  const port = Number(config.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    errors.push(`PORT debe ser un numero entre 1 y 65535 (recibido: ${config.port})`);
  }

  const dbPort = Number(config.db.port);
  if (!Number.isInteger(dbPort) || dbPort < 1 || dbPort > 65535) {
    errors.push(`DB_PORT debe ser un numero entre 1 y 65535 (recibido: ${config.db.port})`);
  }

  if (!config.db.host || config.db.host.trim() === "") {
    errors.push("DB_HOST no puede estar vacio.");
  }

  if (!["true", "false"].includes(String(config.dbSeed).toLowerCase())) {
    errors.push(`DB_SEED debe ser true o false (recibido: ${config.dbSeed})`);
  }

  if (errors.length > 0) {
    throw new Error(`Configuracion de entorno invalida:\n- ${errors.join("\n- ")}`);
  }
};

// Se ejecuta al importar: cualquier import de env aborta el arranque si el
// entorno de produccion esta mal configurado.
assertSecureProductionEnv();
// H60: tambien falla rapido ante typos de configuracion (cualquier entorno).
validateEnv();
