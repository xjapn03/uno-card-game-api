// ============================================================================
// globalTeardown de la suite E2E: apaga el servidor que la suite levanto y
// borra de PostgreSQL TODO lo que la corrida creo.
// ----------------------------------------------------------------------------
// POR QUE hace falta: las pruebas E2E registran usuarios reales, crean salas
// reales y ganan partidas reales (con su score persistido). Sin limpieza, cada
// corrida dejaria basura que ademas contaminaria el leaderboard (LIMIT 10) y
// haria fallar la siguiente por usernames duplicados.
//
// COMO se identifica la basura: por el prefijo `e2e_` del username (ver
// config.js). Nunca se toca el seed (alice, bob, carlos) ni datos reales: el
// WHERE siempre filtra por ese prefijo.
//
// POR QUE en este orden: las FK de users son ON DELETE SET NULL (players,
// games) y ON DELETE CASCADE (game_players). Borrar el usuario primero dejaria
// filas huerfanas con userId NULL en players/games/scores: basura invisible que
// igual ocupa espacio y rompe la integridad logica. Por eso se borra de la hoja
// hacia la raiz.
//
// El acceso directo a la BD ocurre SOLO aqui (y solo para limpiar): ningun test
// importa modelos ni repositorios del servidor.
// ============================================================================

import { readFileSync, rmSync, existsSync } from "node:fs";
import pg from "pg";
import {
  TMP_DIR,
  SERVER_STATE_FILE,
  TRACKED_JTIS_FILE,
  USERNAME_PREFIX,
  DB_SETTINGS,
} from "./config.js";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Apaga el proceso hijo lanzado por globalSetup (SIGTERM y, si insiste, SIGKILL). */
const killSpawnedServer = async () => {
  if (!existsSync(SERVER_STATE_FILE)) return;

  let state;
  try {
    state = JSON.parse(readFileSync(SERVER_STATE_FILE, "utf8"));
  } catch {
    return;
  }

  // Si el servidor era externo (reutilizado), NO es nuestro: no lo matamos.
  if (!state?.spawned || !state.pid) return;

  try {
    process.kill(state.pid, "SIGTERM");
    // Espera breve a que libere el puerto; si sigue vivo, se fuerza.
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await sleep(200);
      try {
        process.kill(state.pid, 0); // lanza si el proceso ya no existe
      } catch {
        return;
      }
    }
    process.kill(state.pid, "SIGKILL");
  } catch {
    // El proceso ya termino por su cuenta: nada que hacer.
  }
};

/** Lee los jti que la suite revoco con POST /auth/logout (uno por linea). */
const readTrackedJtis = () => {
  if (!existsSync(TRACKED_JTIS_FILE)) return [];
  return readFileSync(TRACKED_JTIS_FILE, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
};


/**
 * Borra los datos creados por la suite en orden seguro de FK.
 * Todo el SQL esta parametrizado y acotado por el prefijo `e2e_`.
 * @param {string[]} trackedJtis
 * @returns {Promise<{users:number, games:number, jtis:number}>} filas afectadas
 */
const cleanDatabase = async (trackedJtis) => {
  const client = new pg.Client(DB_SETTINGS);
  await client.connect();

  try {
    const users = await client.query("SELECT id FROM users WHERE username LIKE $1", [
      `${USERNAME_PREFIX}%`,
    ]);
    const userIds = users.rows.map((row) => row.id);
    const counts = { users: userIds.length, games: 0, jtis: 0 };
    if (userIds.length === 0 && trackedJtis.length === 0) return counts;

    // Partidas tocadas por la suite: las que creo un usuario de test o en las que
    // participo. Ambas rutas se cubren para no dejar salas huerfanas.
    const games =
      userIds.length > 0
        ? await client.query(
            `SELECT DISTINCT "gameId" AS id FROM game_players WHERE "userId" = ANY($1::int[])
             UNION
             SELECT id FROM games WHERE "creatorId" = ANY($1::int[])`,
            [userIds]
          )
        : { rows: [] };
    const gameIds = games.rows.map((row) => row.id);
    counts.games = gameIds.length;

    if (gameIds.length > 0) {
      // scores referencia players y games: se borra primero (hoja del grafo).
      await client.query(
        `DELETE FROM scores WHERE "gameId" = ANY($1::int[])
           OR "playerId" IN (SELECT id FROM players WHERE "userId" = ANY($2::int[]))`,
        [gameIds, userIds]
      );
      await client.query('DELETE FROM cards WHERE "gameId" = ANY($1::int[])', [gameIds]);
      await client.query('DELETE FROM game_players WHERE "gameId" = ANY($1::int[])', [gameIds]);
      await client.query("DELETE FROM games WHERE id = ANY($1::int[])", [gameIds]);
    }

    if (userIds.length > 0) {
      await client.query('DELETE FROM game_players WHERE "userId" = ANY($1::int[])', [userIds]);
      await client.query('DELETE FROM players WHERE "userId" = ANY($1::int[])', [userIds]);
      // api_tracking guarda el userId como texto: se limpian las metricas de la
      // suite para no inflar las estadisticas reales del endpoint de tracking.
      await client.query('DELETE FROM api_tracking WHERE "userId" = ANY($1::text[])', [
        userIds.map(String),
      ]);
      await client.query("DELETE FROM users WHERE id = ANY($1::int[])", [userIds]);
    }

    if (trackedJtis.length > 0) {
      const deleted = await client.query(
        "DELETE FROM blacklisted_tokens WHERE jti = ANY($1::text[])",
        [trackedJtis]
      );
      counts.jtis = deleted.rowCount;
    }

    return counts;
  } finally {
    await client.end();
  }
};

export default async function globalTeardown() {
  await killSpawnedServer();

  const trackedJtis = readTrackedJtis();
  try {
    const counts = await cleanDatabase(trackedJtis);
    console.log(
      `[e2e-teardown] BD limpia: ${counts.users} usuario(s), ${counts.games} partida(s), ` +
        `${counts.jtis} token(s) en blacklist.`
    );
  } catch (error) {
    // La corrida ya termino: un fallo de limpieza no debe enmascarar los
    // resultados de los tests. Se avisa y se conserva el rastreo para reintentar.
    console.warn(
      "[e2e-teardown] No se pudo limpiar la BD (PostgreSQL caido o credenciales incorrectas):",
      error.message
    );
    return;
  }

  // Solo se borra el rastreo si la limpieza tuvo exito; si fallo, la proxima
  // corrida vuelve a intentarlo (auto-sanacion, igual que la suite del frontend).
  rmSync(TMP_DIR, { recursive: true, force: true });
}
