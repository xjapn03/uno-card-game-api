// ============================================================================
// cache.instance.js
// Instancia UNICA del middleware de memorizacion, compartida entre app.js
// (stats/control) y las rutas que la usan (p. ej. GET /stats/leaderboard).
//
// H1: la cache NO se monta globalmente ANTES de la autenticacion. En un HIT,
// el middleware corta el flujo sin ejecutar el controlador; si estuviera antes
// de `authenticate`, un token revocado (blacklist) o expirado seguiria
// recibiendo datos autenticados hasta que expirara la entrada (bypass de
// autenticacion). Por eso esta instancia se monta a nivel de RUTA, DESPUES de
// `authenticate`: el token se valida en cada request y solo el calculo del
// controlador se cachea.
// ============================================================================

import { createRequire } from "node:module";
import { memoize } from "./memoize.js";
import { env } from "../config/env.js";

const require = createRequire(import.meta.url);
const cacheConfig = require("../config/cache.config.json");

// En entorno de test se desactiva para no contaminar las suites de integracion.
export const cacheMiddleware = memoize({
  ...cacheConfig,
  enabled: env.nodeEnv !== "test",
});

/**
 * H2: invalida SOLO las claves del leaderboard (la unica ruta cacheada).
 * Se llama desde el flujo de fin de partida (game-status.service): el score se
 * crea por SOCKET (no por HTTP), asi que el middleware invalidateOnWrite no lo
 * cubre; sin esta llamada el leaderboard quedaria stale hasta el maxAge.
 */
export const invalidateLeaderboard = () =>
  cacheMiddleware.invalidatePrefix("/api/stats/leaderboard");

