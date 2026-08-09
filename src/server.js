import { app } from "./app.js";
import { env } from "./config/env.js";
import { connectDatabase } from "./config/database.js";
import { syncModels } from "./models/index.js";
import { seedDatabase } from "./config/seed.js";

const shouldSeed = () =>
  env.nodeEnv === "development" && env.dbSeed === "true";

// Punto de entrada: conecta la DB, ejecuta el seed (en desarrollo) y levanta el servidor.
try {
  await connectDatabase();

  if (shouldSeed()) {
    await seedDatabase();
  } else {
    await syncModels();
  }

  app.listen(env.port, () => {
    console.log(`Servidor corriendo en http://localhost:${env.port}`);
  });
} catch (error) {
  console.error("No fue posible iniciar el servidor:", error.message);
  process.exit(1);
}
