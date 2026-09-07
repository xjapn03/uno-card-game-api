// ============================================================================
// globalSetup de la suite E2E: garantiza que exista un servidor REAL escuchando
// antes de que corra cualquier test.
// ----------------------------------------------------------------------------
// Estrategia (E2E_REUSE, ver config.js):
//   auto   -> si algo ya responde en E2E_BASE_URL, se reutiliza (p. ej. el
//             `docker compose up` o un `npm run dev` del desarrollador); si no,
//             se levanta un proceso hijo con src/server.js en E2E_PORT.
//   always -> exige servidor externo; falla con un mensaje accionable si no hay.
//   never  -> siempre levanta proceso propio (corrida hermetica).
//
// POR QUE un servidor real y no `app.listen()` dentro del proceso de Jest:
// porque E2E significa que el sistema completo esta en juego, incluidos el
// arranque de src/server.js (conexion a PostgreSQL, syncModels, seed, Socket.IO)
// y el middleware tal cual corre en produccion.
//
// El estado (pid, si fue lanzado por nosotros) se persiste en SERVER_STATE_FILE
// porque Jest ejecuta globalSetup y globalTeardown en procesos distintos.
// ============================================================================

import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  PROJECT_ROOT,
  TMP_DIR,
  SERVER_STATE_FILE,
  E2E_PORT,
  E2E_BASE_URL,
  E2E_REUSE,
  HEALTH_PATH,
  HEALTH_TIMEOUT_MS,
  HEALTH_POLL_MS,
} from "./config.js";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Sondea GET /health sin lanzar: devuelve el body parseado o null si no responde.
 * Se usa tanto para decidir si reutilizar como para esperar el arranque.
 */
const probeHealth = async (baseUrl) => {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2_000);
    const response = await fetch(`${baseUrl}${HEALTH_PATH}`, { signal: controller.signal });
    clearTimeout(timer);
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
};

/**
 * Espera a que /health responda 200 dentro del plazo. Devuelve el body.
 * Lanza un error con la salida capturada del servidor si nunca arranca: sin eso,
 * un fallo de conexion a la BD se veria como un simple "timeout" sin causa.
 */
const waitForHealth = async (baseUrl, serverLogTail) => {
  const deadline = Date.now() + HEALTH_TIMEOUT_MS;

  while (Date.now() < deadline) {
    const health = await probeHealth(baseUrl);
    if (health) return health;
    await sleep(HEALTH_POLL_MS);
  }

  throw new Error(
    `[e2e] El servidor no respondio en ${baseUrl}${HEALTH_PATH} tras ${HEALTH_TIMEOUT_MS} ms.\n` +
      `Causas tipicas: PostgreSQL no alcanzable (DB_HOST/DB_PORT), puerto ocupado, o el .env mal configurado.\n` +
      `Ultimas lineas del servidor:\n${serverLogTail()}`
  );
};

/**
 * Lanza `node src/server.js` como proceso hijo en E2E_PORT.
 * Hereda el entorno (dotenv ya cargo .env en el proceso padre) y sobreescribe
 * PORT y LOG_LEVEL. Captura stdout/stderr en un buffer acotado para poder
 * mostrar la causa real si el arranque falla.
 */
const spawnServer = () => {
  const logLines = [];
  const capture = (chunk) => {
    logLines.push(...chunk.toString().split("\n"));
    if (logLines.length > 60) logLines.splice(0, logLines.length - 60);
  };

  const child = spawn(process.execPath, [path.join("src", "server.js")], {
    cwd: PROJECT_ROOT,
    env: {
      ...process.env,
      PORT: String(E2E_PORT),
      NODE_ENV: process.env.NODE_ENV ?? "development",
      LOG_LEVEL: process.env.E2E_LOG_LEVEL ?? "error",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  child.stdout.on("data", capture);
  child.stderr.on("data", capture);

  return { child, tail: () => logLines.join("\n") };
};

export default async function globalSetup() {
  mkdirSync(TMP_DIR, { recursive: true });

  const existing = await probeHealth(E2E_BASE_URL);

  if (existing) {
    if (E2E_REUSE === "never") {
      throw new Error(
        `[e2e] E2E_REUSE=never pero ya hay un servidor en ${E2E_BASE_URL}. ` +
          "Detenelo o cambia el puerto con E2E_PORT."
      );
    }
    writeFileSync(SERVER_STATE_FILE, JSON.stringify({ spawned: false, pid: null, baseUrl: E2E_BASE_URL }));
    console.log(
      `[e2e-setup] Reutilizando servidor existente en ${E2E_BASE_URL} (${existing.project ?? existing.status}).`
    );
    return;
  }

  if (E2E_REUSE === "always") {
    throw new Error(
      `[e2e] E2E_REUSE=always exige un servidor escuchando en ${E2E_BASE_URL}, pero no responde. ` +
        "Levantalo (npm run dev o docker compose up -d) o usa E2E_REUSE=auto."
    );
  }

  const { child, tail } = spawnServer();
  writeFileSync(
    SERVER_STATE_FILE,
    JSON.stringify({ spawned: true, pid: child.pid, baseUrl: E2E_BASE_URL })
  );

  try {
    const health = await waitForHealth(E2E_BASE_URL, tail);
    console.log(
      `[e2e-setup] Servidor propio arriba en ${E2E_BASE_URL} (pid ${child.pid}, health: ${health.project ?? health.status}).`
    );
  } catch (error) {
    // Si no arranco, no dejamos un proceso huerfano detras.
    child.kill("SIGKILL");
    throw error;
  }
}
