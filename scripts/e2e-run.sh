#!/usr/bin/env bash
# ============================================================================
# Corredor de la suite E2E (Actividad #1).
# ----------------------------------------------------------------------------
# Maneja el ciclo de vida del servidor FUERA de Jest por dos motivos:
#   1. El rootDir de Jest debe ser la raiz del repo para resolver sus modulos
#      internos (testRunner, etc.). Con rootDir en test/e2e falla.
#   2. globalSetup/globalTeardown internos de Jest tienen problemas para
#      resolver archivos en rutas con espacios (Windows/macOS exFAT).
#
# Estrategia:
#   - Lanza src/server.js en un puerto de prueba (E2E_PORT, default 3200).
#   - Espera GET /health.
#   - Corre Jest (config test/e2e/jest.config.cjs) apuntando al servidor con
#     E2E_REUSE=always.
#   - Siempre apaga el servidor al terminar.
#   - La limpieza de la BD por prefijo e2e_ la hace el propio Teardown de la
#     suite (registrado como afterAll global en helpers.js).
#
# Uso:
#   DB_PORT=5433 ./scripts/e2e-run.sh          # apunta la suite a :5433
#   ./scripts/e2e-run.sh                        # usa .env (Postgres local 5432)
# ============================================================================

set -u

E2E_PORT="${E2E_PORT:-3200}"
BASE_URL="http://127.0.0.1:${E2E_PORT}"
LOG_FILE="$(mktemp)"

cleanup() {
  if [ -n "${SERVER_PID:-}" ] && kill -0 "${SERVER_PID}" 2>/dev/null; then
    kill "${SERVER_PID}" 2>/dev/null
    wait "${SERVER_PID}" 2>/dev/null
  fi
  echo "[e2e-run] Servidor de prueba detenido."
}
trap cleanup EXIT INT TERM

# --- 1. Arrancar servidor de prueba -----------------------------------------
echo "[e2e-run] Arrancando servidor en ${BASE_URL} (puerto ${E2E_PORT})..."
PORT="${E2E_PORT}" LOG_LEVEL=error node src/server.js > "${LOG_FILE}" 2>&1 &
SERVER_PID=$!

# --- 2. Esperar health -------------------------------------------------------
ok=0
for _ in $(seq 1 60); do
  if curl -sf "${BASE_URL}/health" > /dev/null 2>&1; then
    ok=1
    break
  fi
  sleep 1
done

if [ "${ok}" -ne 1 ]; then
  echo "[e2e-run] ERROR: el servidor no respondio en ${BASE_URL}/health." >&2
  echo "[e2e-run] Ultimas lineas del log:" >&2
  tail -20 "${LOG_FILE}" >&2
  exit 1
fi

echo "[e2e-run] Servidor arriba. Ejecutando Jest..."

# --- 3. Correr Jest contra el servidor ---------------------------------------
export E2E_BASE_URL="${BASE_URL}"
export E2E_REUSE="always"
node --experimental-vm-modules node_modules/jest/bin/jest.js \
  --config test/e2e/jest.config.cjs "$@"
JEST_CODE=$?

rm -f "${LOG_FILE}"
exit "${JEST_CODE}"
