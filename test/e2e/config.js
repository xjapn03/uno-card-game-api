// ============================================================================
// Configuracion de la suite E2E (Actividad #1: Pruebas End-to-End).
// ----------------------------------------------------------------------------
// Unica fuente de verdad de lo configurable (DRY): la consumen los tests, el
// globalSetup y el globalTeardown.
//
// Variables de entorno reconocidas (todas opcionales):
//
//   E2E_PORT      Puerto del servidor bajo prueba. Default 3200: evita chocar
//                 con 3000 (API de desarrollo y docker compose), 3001
//                 (Grafana), 3100 (Loki) y 5173 (frontend Vite).
//   E2E_BASE_URL  URL base completa. Permite apuntar la suite a un servidor ya
//                 levantado, p. ej. el del docker compose:
//                 E2E_BASE_URL=http://localhost:3000
//   E2E_REUSE     auto (default) | always | never
//                   auto   -> reutiliza el servidor si responde GET /health;
//                             si no responde, levanta uno propio (proceso hijo).
//                   always -> exige un servidor externo (falla si no responde).
//                   never  -> siempre levanta un servidor propio.
//   DB_*          Las hereda el servidor hijo. Como dotenv NO pisa process.env,
//                 `DB_PORT=5433 npm run test:e2e` apunta toda la suite al
//                 PostgreSQL del docker compose (publica 5433 en el host), y
//                 sin la variable se usa el .env (PostgreSQL local en 5432).
// ============================================================================

import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

// Raiz del repositorio backend (este archivo vive en test/e2e/).
export const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const E2E_DIR = path.join(PROJECT_ROOT, "test", "e2e");

// Directorio temporal (gitignored): estado del servidor y datos de rastreo.
export const TMP_DIR = path.join(E2E_DIR, ".tmp");
export const SERVER_STATE_FILE = path.join(TMP_DIR, "server-state.json");
export const TRACKED_JTIS_FILE = path.join(TMP_DIR, "tracked-jtis.jsonl");

export const DEFAULT_E2E_PORT = 3200;
export const E2E_PORT = Number(process.env.E2E_PORT || DEFAULT_E2E_PORT);
export const E2E_BASE_URL =
  process.env.E2E_BASE_URL || `http://127.0.0.1:${E2E_PORT}`;
export const E2E_REUSE = (process.env.E2E_REUSE || "auto").toLowerCase();

// Prefijo OBLIGATORIO de todo usuario creado por la suite: permite que el
// globalTeardown limpie la BD por barrido (incluso si la corrida se interrumpio)
// sin tocar jamas datos reales ni del seed (alice, bob, carlos).
export const USERNAME_PREFIX = "e2e_";

// Presupuesto de fallos del authLimiter (20 por IP cada 15 min). La suite lo
// respeta: solo 3 tests provocan 4xx en /auth/* (ver rate-limit.middleware.js).
export const HEALTH_PATH = "/health";
export const HEALTH_TIMEOUT_MS = Number(process.env.E2E_HEALTH_TIMEOUT_MS || 60_000);
export const HEALTH_POLL_MS = 500;

// ---------------------------------------------------------------------------
// Conexion a la BD usada SOLO por el globalTeardown (limpieza de datos).
// Los tests NUNCA tocan la BD: la observan a traves de HTTP, como un cliente
// real. El teardown si necesita acceso directo porque no existe un endpoint de
// administracion para borrar usuarios.
//
// Se carga el .env del proyecto; dotenv no pisa variables ya presentes, asi que
// `DB_PORT=5433 npm run test:e2e` apunta la limpieza al PostgreSQL del docker
// compose sin editar archivos.
// ---------------------------------------------------------------------------
dotenv.config({ path: path.join(PROJECT_ROOT, ".env") });

export const DB_SETTINGS = {
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || "uno_capstone",
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD || "postgres",
};
