# ============================================================================
# Dockerfile optimizado (multi-stage) para UNO Capstone
# ----------------------------------------------------------------------------
# Mejores practicas aplicadas:
#   1. Multi-stage: la etapa "build" instala dependencias y la "runtime" solo
#      copia lo minimo (node_modules de produccion + src) -> imagen pequena.
#   2. `npm ci` (no `npm install`): instalacion reproducible desde lockfile.
#   3. Usuario NO root (appuser) -> menor superficie de ataque.
#   4. HEALTHCHECK integrado -> orquestadores/load balancers detectan caidas.
#   5. Imagen base Alpine -> minima.
# ============================================================================

# ---------- Etapa build: instala dependencias de produccion ----------
FROM node:20.20.2-alpine AS build
WORKDIR /app
COPY package*.json ./
# --omit=dev: no instala devDependencies (jest, supertest, nodemon, ...).
RUN npm ci --omit=dev && npm cache clean --force

# ---------- Etapa runtime: solo lo necesario para correr ----------
FROM node:20.20.2-alpine

# Default de produccion; docker-compose lo sobrescribe para desarrollo/seed.
ENV NODE_ENV=production \
    PORT=3000

WORKDIR /app

# Crear usuario no-root (Alpine).
RUN addgroup -S appgroup && adduser -S appuser -G appgroup \
    && mkdir -p /app/logs && chown -R appuser:appgroup /app/logs

# Copiar solo las dependencias de produccion y el codigo fuente.
COPY --from=build --chown=appuser:appgroup /app/node_modules ./node_modules
COPY --chown=appuser:appgroup package*.json ./
COPY --chown=appuser:appgroup src ./src
# El seed en runtime lee docs/seed.sql (src/config/seed.js).
COPY --chown=appuser:appgroup docs/seed.sql ./docs/seed.sql
# Migraciones SQL + runner (produccion aplica migraciones, no sync).
COPY --chown=appuser:appgroup migrations ./migrations
COPY --chown=appuser:appgroup scripts ./scripts

# Healthcheck: usa el fetch global de Node (sin wget/curl extra).
HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD node -e "fetch('http://localhost:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

USER appuser
EXPOSE 3000

CMD ["node", "src/server.js"]
