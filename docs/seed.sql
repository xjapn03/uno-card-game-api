-- ============================================================================
-- UNO Capstone — Script de base de datos y datos de prueba
-- ============================================================================
-- Uso manual (crea la base, el esquema y la puebla desde cero):
--   psql -U postgres -h localhost -f docs/seed.sql
--
-- NOTA: cuando se levanta con `npm run dev` y DB_SEED=true, el servidor
-- ejecuta SOLO la seccion "SEED DATA" (la seccion DDL la gestiona Sequelize).
-- El seed es IDEMPOTENTE (INSERT ... ON CONFLICT DO NOTHING): NO borra datos
-- existentes. Para un reseteo total EXPLICITO (solo desarrollo):
--   DB_SEED=true DB_RESET=true npm run dev
-- ============================================================================

-- 1) Crear la base de datos (si no existe) -----------------------------------
CREATE DATABASE uno_capstone;

-- 2) Conectarse a la base de datos --------------------------------------------
\c uno_capstone

-- 3) Tipos enum usados por los modelos ----------------------------------------
DROP TYPE IF EXISTS "enum_games_status" CASCADE;
CREATE TYPE "enum_games_status" AS ENUM ('waiting', 'active', 'finished');

DROP TYPE IF EXISTS "enum_cards_color" CASCADE;
CREATE TYPE "enum_cards_color" AS ENUM ('red', 'yellow', 'green', 'blue', 'wild');

-- 4) Tablas ------------------------------------------------------------------
CREATE TABLE "users" (
  "id"        SERIAL PRIMARY KEY,
  "username"  VARCHAR(255) NOT NULL UNIQUE,
  "email"     VARCHAR(255) NOT NULL UNIQUE,
  "password"  VARCHAR(255) NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "players" (
  "id"        SERIAL PRIMARY KEY,
  "name"      VARCHAR(255) NOT NULL,
  "age"       INTEGER,
  "email"     VARCHAR(255) NOT NULL UNIQUE,
  "userId"    INTEGER UNIQUE REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "games" (
  "id"        SERIAL PRIMARY KEY,
  "title"     VARCHAR(255) NOT NULL,
  "status"    "enum_games_status" NOT NULL DEFAULT 'waiting',
  "maxPlayers" INTEGER NOT NULL DEFAULT 4,
  "creatorId" INTEGER REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "cards" (
  "id"        SERIAL PRIMARY KEY,
  "color"     "enum_cards_color" NOT NULL,
  "value"     VARCHAR(255) NOT NULL,
  "gameId"    INTEGER NOT NULL REFERENCES "games"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "scores" (
  "id"        SERIAL PRIMARY KEY,
  "score"     INTEGER NOT NULL DEFAULT 0,
  "playerId"  INTEGER REFERENCES "players"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "gameId"    INTEGER REFERENCES "games"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "timestamp" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "game_players" (
  "id"        SERIAL PRIMARY KEY,
  "gameId"    INTEGER NOT NULL REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "userId"    INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "isReady"   BOOLEAN NOT NULL DEFAULT FALSE,
  "joinedAt"  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "blacklisted_tokens" (
  "id"        SERIAL PRIMARY KEY,
  "jti"       VARCHAR(255) NOT NULL UNIQUE,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- SEED-RESET-START — SOLO se ejecuta con DB_RESET=true (desarrollo explicito).
-- Por defecto el seed es idempotente y NO borra nada (H52).
-- ============================================================================
TRUNCATE TABLE "blacklisted_tokens", "scores", "cards", "game_players", "games", "players", "users" RESTART IDENTITY CASCADE;
-- SEED-RESET-END

-- ============================================================================
-- SEED-DATA-START — esta seccion la ejecuta tambien src/config/seed.js
-- (idempotente: INSERT ... ON CONFLICT DO NOTHING para no duplicar ni borrar)
-- ============================================================================

-- Usuarios (password de todos: password123) -----------------------------------
INSERT INTO "users" ("id", "username", "email", "password", "createdAt", "updatedAt") VALUES
  (1, 'alice',  'alice@uno.com',   '$2b$10$PSmDMP8OxWNK4tm5u9qZjuV3oNDAS3dD6uwmL8qlMSX5Xyq8foqLW', NOW(), NOW()),
  (2, 'bob',    'bob@uno.com',     '$2b$10$PSmDMP8OxWNK4tm5u9qZjuV3oNDAS3dD6uwmL8qlMSX5Xyq8foqLW', NOW(), NOW()),
  (3, 'carlos', 'carlos@uno.com',  '$2b$10$PSmDMP8OxWNK4tm5u9qZjuV3oNDAS3dD6uwmL8qlMSX5Xyq8foqLW', NOW(), NOW())
ON CONFLICT DO NOTHING;

-- Players (uno por usuario) ----------------------------------------------------
INSERT INTO "players" ("id", "name", "age", "email", "userId", "createdAt", "updatedAt") VALUES
  (1, 'Alice',  28, 'alice@uno.com',  1, NOW(), NOW()),
  (2, 'Bob',    30, 'bob@uno.com',    2, NOW(), NOW()),
  (3, 'Carlos', 25, 'carlos@uno.com', 3, NOW(), NOW())
ON CONFLICT DO NOTHING;

-- Juegos: 1 en espera (3 jugadores), 2 activo (3 jugadores) ---------------------
INSERT INTO "games" ("id", "title", "status", "maxPlayers", "creatorId", "createdAt", "updatedAt") VALUES
  (1, 'UNO Party',   'waiting', 4, 1, NOW(), NOW()),
  (2, 'Uno Clasico', 'active',  4, 1, NOW(), NOW())
ON CONFLICT DO NOTHING;

-- Participaciones: juego 1 (alice, bob, carlos) | juego 2 (alice, bob, carlos) --
-- Juego 2 con 3 jugadores: el reparto (Req. 1) y los efectos de turno
-- (Skip/Reverse, Req. 6) se prueban mejor con 3. El orden de turno en memoria
-- es el orden de insercion (PK) -> alice (1), bob (2), carlos (3).
INSERT INTO "game_players" ("id", "gameId", "userId", "isReady", "joinedAt", "createdAt", "updatedAt") VALUES
  (1, 1, 1, FALSE, NOW() - INTERVAL '10 minutes', NOW(), NOW()),
  (2, 1, 2, TRUE,  NOW() - INTERVAL '8 minutes',  NOW(), NOW()),
  (3, 1, 3, FALSE, NOW() - INTERVAL '6 minutes',  NOW(), NOW()),
  (4, 2, 1, TRUE,  NOW() - INTERVAL '5 minutes',  NOW(), NOW()),
  (5, 2, 2, TRUE,  NOW() - INTERVAL '3 minutes',  NOW(), NOW()),
  (6, 2, 3, TRUE,  NOW() - INTERVAL '1 minutes',  NOW(), NOW())
ON CONFLICT DO NOTHING;

-- Cartas del juego 2 (la ultima por id = carta superior de descartes) -----------
INSERT INTO "cards" ("id", "color", "value", "gameId", "createdAt", "updatedAt") VALUES
  (1, 'red',    '0',   2, NOW(), NOW()),
  (2, 'blue',   '3',   2, NOW(), NOW()),
  (3, 'green',  '5',   2, NOW(), NOW()),
  (4, 'yellow', '7',   2, NOW(), NOW()),
  (5, 'red',    'Skip',  2, NOW(), NOW()),
  (6, 'blue',   'Reverse', 2, NOW(), NOW()),
  (7, 'wild',   'Wild', 2, NOW(), NOW()),
  (8, 'green',  '+2',  2, NOW(), NOW())
ON CONFLICT DO NOTHING;

-- NOTA: no se siembran scores del juego 2 a proposito: asi GET /api/games/2/scores
-- arranca vacio y solo acumula lo ganado en la partida UNO (Req. 11).

-- Sincronizar las secuencias con los IDs insertados -------------------------------
-- Los INSERT con IDs explicitos no avanzan las secuencias; sin esto, el proximo
-- INSERT con DEFAULT (nextval) intentaria reutilizar el id 1 y fallaria por pkey.
SELECT setval('users_id_seq',         COALESCE((SELECT MAX("id") FROM "users"), 1));
SELECT setval('players_id_seq',       COALESCE((SELECT MAX("id") FROM "players"), 1));
SELECT setval('games_id_seq',         COALESCE((SELECT MAX("id") FROM "games"), 1));
SELECT setval('game_players_id_seq',  COALESCE((SELECT MAX("id") FROM "game_players"), 1));
SELECT setval('cards_id_seq',         COALESCE((SELECT MAX("id") FROM "cards"), 1));
SELECT setval('scores_id_seq',        COALESCE((SELECT MAX("id") FROM "scores"), 1));
