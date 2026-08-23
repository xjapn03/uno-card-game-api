import http from "node:http";
import { app } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { connectDatabase } from "./config/database.js";
import { syncModels } from "./models/index.js";
import { seedDatabase } from "./config/seed.js";
import { createSocketServer } from "./sockets/index.js";

const shouldSeed = () =>
  env.nodeEnv === "development" && env.dbSeed === "true";

// Punto de entrada: conecta la DB, ejecuta el seed (en desarrollo), levanta el
// servidor HTTP de Express y le monta socket.io (Req. 12 - multijugador).
try {
  await connectDatabase();

  if (shouldSeed()) {
    await seedDatabase();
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
