import http from "node:http";
import { app } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { connectDatabase } from "./config/database.js";
import { syncModels } from "./models/index.js";
import { seedDatabase } from "./config/seed.js";
import { runMigrations } from "../scripts/migrate.js";
import { createSocketServer } from "./sockets/index.js";

const shouldSeed = () =>
  env.nodeEnv === "development" && env.dbSeed === "true";

// Punto de entrada: conecta la DB, ejecuta el seed (en desarrollo), levanta el
// servidor HTTP de Express y le monta socket.io (Req. 12 - multijugador).
try {
  await connectDatabase();

  if (shouldSeed()) {
    await seedDatabase();
  } else if (env.nodeEnv === "production") {
    // H55 camino a produccion: el esquema lo gestionan las MIGRACIONES (nunca
    // sync con alter, que puede dropear columnas/indices). Dev/tests siguen
    // con syncModels (alter solo en desarrollo).
    await runMigrations();
  } else {
    await syncModels();
  }

  const httpServer = http.createServer(app);
  createSocketServer(httpServer);

  httpServer.listen(env.port, () => {
    logger.info(`Servidor corriendo en http://localhost:${env.port}`);
  });
} catch (error) {
  logger.error("No fue posible iniciar el servidor", { message: error.message });
  process.exit(1);
}
