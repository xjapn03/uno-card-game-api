-- 001-initial-schema.sql
-- Esquema inicial 1:1 con el que produce syncModels (Sequelize), extraido de
-- pg_dump de la BD viva (2026-08-29) para fidelidad total. Incluye los enums
-- de Sequelize y el indice unico scores("gameId","playerId") (H30).
-- Las migraciones se aplican UNA vez por entorno (se registran en
-- schema_migrations) y corren dentro de una transaccion.

CREATE TYPE enum_cards_color AS ENUM ('red', 'yellow', 'green', 'blue', 'wild');
CREATE TYPE enum_games_status AS ENUM ('waiting', 'active', 'finished');

-- blacklisted_tokens ---------------------------------------------------------
CREATE TABLE blacklisted_tokens (
  id integer NOT NULL,
  jti character varying(255) NOT NULL,
  "expiresAt" timestamptz NOT NULL,
  "createdAt" timestamptz NOT NULL,
  "updatedAt" timestamptz NOT NULL
);
CREATE SEQUENCE blacklisted_tokens_id_seq
  AS integer START WITH 1 INCREMENT BY 1 NO MINVALUE NO MAXVALUE CACHE 1;
ALTER SEQUENCE blacklisted_tokens_id_seq OWNED BY blacklisted_tokens.id;
ALTER TABLE ONLY blacklisted_tokens
  ALTER COLUMN id SET DEFAULT nextval('blacklisted_tokens_id_seq'::regclass);
ALTER TABLE ONLY blacklisted_tokens ADD CONSTRAINT blacklisted_tokens_jti_key UNIQUE (jti);
ALTER TABLE ONLY blacklisted_tokens ADD CONSTRAINT blacklisted_tokens_pkey PRIMARY KEY (id);

-- cards ----------------------------------------------------------------------
CREATE TABLE cards (
  id integer NOT NULL,
  color enum_cards_color NOT NULL,
  value character varying(255) NOT NULL,
  "createdAt" timestamptz NOT NULL,
  "updatedAt" timestamptz NOT NULL,
  "gameId" integer
);
CREATE SEQUENCE cards_id_seq
  AS integer START WITH 1 INCREMENT BY 1 NO MINVALUE NO MAXVALUE CACHE 1;
ALTER SEQUENCE cards_id_seq OWNED BY cards.id;
ALTER TABLE ONLY cards ALTER COLUMN id SET DEFAULT nextval('cards_id_seq'::regclass);
ALTER TABLE ONLY cards ADD CONSTRAINT cards_pkey PRIMARY KEY (id);

-- game_players ----------------------------------------------------------------
CREATE TABLE game_players (
  id integer NOT NULL,
  "gameId" integer NOT NULL,
  "userId" integer NOT NULL,
  "isReady" boolean DEFAULT false NOT NULL,
  "joinedAt" timestamptz NOT NULL,
  "createdAt" timestamptz NOT NULL,
  "updatedAt" timestamptz NOT NULL
);
CREATE SEQUENCE game_players_id_seq
  AS integer START WITH 1 INCREMENT BY 1 NO MINVALUE NO MAXVALUE CACHE 1;
ALTER SEQUENCE game_players_id_seq OWNED BY game_players.id;
ALTER TABLE ONLY game_players
  ALTER COLUMN id SET DEFAULT nextval('game_players_id_seq'::regclass);
ALTER TABLE ONLY game_players ADD CONSTRAINT game_players_pkey PRIMARY KEY (id);

-- games ----------------------------------------------------------------------
CREATE TABLE games (
  id integer NOT NULL,
  title character varying(255) NOT NULL,
  status enum_games_status DEFAULT 'waiting'::enum_games_status NOT NULL,
  "maxPlayers" integer DEFAULT 4 NOT NULL,
  "creatorId" integer,
  "createdAt" timestamptz NOT NULL,
  "updatedAt" timestamptz NOT NULL
);
CREATE SEQUENCE games_id_seq
  AS integer START WITH 1 INCREMENT BY 1 NO MINVALUE NO MAXVALUE CACHE 1;
ALTER SEQUENCE games_id_seq OWNED BY games.id;
ALTER TABLE ONLY games ALTER COLUMN id SET DEFAULT nextval('games_id_seq'::regclass);
ALTER TABLE ONLY games ADD CONSTRAINT games_pkey PRIMARY KEY (id);

-- players --------------------------------------------------------------------
CREATE TABLE players (
  id integer NOT NULL,
  name character varying(255) NOT NULL,
  age integer,
  email character varying(255) NOT NULL,
  "userId" integer,
  "createdAt" timestamptz NOT NULL,
  "updatedAt" timestamptz NOT NULL
);
CREATE SEQUENCE players_id_seq
  AS integer START WITH 1 INCREMENT BY 1 NO MINVALUE NO MAXVALUE CACHE 1;
ALTER SEQUENCE players_id_seq OWNED BY players.id;
ALTER TABLE ONLY players ALTER COLUMN id SET DEFAULT nextval('players_id_seq'::regclass);
ALTER TABLE ONLY players ADD CONSTRAINT players_email_key UNIQUE (email);
ALTER TABLE ONLY players ADD CONSTRAINT players_pkey PRIMARY KEY (id);
ALTER TABLE ONLY players ADD CONSTRAINT "players_userId_key" UNIQUE ("userId");

-- scores ---------------------------------------------------------------------
CREATE TABLE scores (
  id integer NOT NULL,
  score integer DEFAULT 0 NOT NULL,
  "timestamp" timestamptz NOT NULL,
  "playerId" integer,
  "gameId" integer
);
CREATE SEQUENCE scores_id_seq
  AS integer START WITH 1 INCREMENT BY 1 NO MINVALUE NO MAXVALUE CACHE 1;
ALTER SEQUENCE scores_id_seq OWNED BY scores.id;
ALTER TABLE ONLY scores ALTER COLUMN id SET DEFAULT nextval('scores_id_seq'::regclass);
ALTER TABLE ONLY scores ADD CONSTRAINT scores_pkey PRIMARY KEY (id);

-- users ----------------------------------------------------------------------
CREATE TABLE users (
  id integer NOT NULL,
  username character varying(255) NOT NULL,
  email character varying(255) NOT NULL,
  password character varying(255) NOT NULL,
  "createdAt" timestamptz NOT NULL,
  "updatedAt" timestamptz NOT NULL
);
CREATE SEQUENCE users_id_seq
  AS integer START WITH 1 INCREMENT BY 1 NO MINVALUE NO MAXVALUE CACHE 1;
ALTER SEQUENCE users_id_seq OWNED BY users.id;
ALTER TABLE ONLY users ALTER COLUMN id SET DEFAULT nextval('users_id_seq'::regclass);
ALTER TABLE ONLY users ADD CONSTRAINT users_email_key UNIQUE (email);
ALTER TABLE ONLY users ADD CONSTRAINT users_pkey PRIMARY KEY (id);
ALTER TABLE ONLY users ADD CONSTRAINT users_username_key UNIQUE (username);

-- Indice unico H30: UNA victoria por partida ----------------------------------
CREATE UNIQUE INDEX scores_game_id_player_id ON scores USING btree ("gameId", "playerId");

-- Foreign keys (mismas reglas ON DELETE que los modelos Sequelize) ------------
ALTER TABLE ONLY cards
  ADD CONSTRAINT "cards_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES games(id)
  ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE ONLY game_players
  ADD CONSTRAINT "game_players_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES games(id)
  ON UPDATE CASCADE;
ALTER TABLE ONLY game_players
  ADD CONSTRAINT "game_players_userId_fkey" FOREIGN KEY ("userId") REFERENCES users(id)
  ON UPDATE CASCADE;
ALTER TABLE ONLY games
  ADD CONSTRAINT "games_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES users(id)
  ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE ONLY players
  ADD CONSTRAINT "players_userId_fkey" FOREIGN KEY ("userId") REFERENCES users(id)
  ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE ONLY scores
  ADD CONSTRAINT "scores_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES games(id)
  ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE ONLY scores
  ADD CONSTRAINT "scores_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES players(id)
  ON UPDATE CASCADE ON DELETE SET NULL;
