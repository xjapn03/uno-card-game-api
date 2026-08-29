import { Player } from "./player.model.js";
import { Game } from "./game.model.js";
import { Card } from "./card.model.js";
import { Score } from "./score.model.js";
import { User } from "./user.model.js";
import { BlacklistedToken } from "./blacklisted-token.model.js";
import { GamePlayer } from "./game-player.model.js";
import { Tracking } from "./tracking.model.js";
import { logger } from "../config/logger.js";
import { env } from "../config/env.js";

// Punto unico de exportacion de modelos.
// Las asociaciones entre Card/Game y Score/Player/Game
// se definen dentro de cada archivo de modelo.

// Orden de sincronizacion por defecto: respeta las dependencias de FK
// (users primero, luego players/games, y despues los que referencian a ambos).
const DEFAULT_MODELS = [
  User,
  BlacklistedToken,
  Player,
  Game,
  GamePlayer,
  Card,
  Score,
  Tracking,
];

// Sincroniza los modelos con la base de datos. Si se pasa una lista
// especifica, solo se sincronizan esos modelos (ISP); si no, todos.
// H55: `alter` SOLO en desarrollo — en produccion un alter puede dropear
// columnas/indices de un esquema existente. En prod se crean las tablas
// faltantes (create) sin tocar lo existente; los cambios de esquema en
// produccion requieren migraciones reales (no sync).
export const syncModels = async (models = DEFAULT_MODELS) => {
  for (const model of models) {
    await model.sync({ alter: env.nodeEnv !== "production" });
  }
  logger.info("Modelos sincronizados con la base de datos.");
};

export { Player, Game, Card, Score, User, BlacklistedToken, GamePlayer, Tracking };
