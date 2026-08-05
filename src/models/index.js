import { sequelize } from "../config/database.js";
import { Player } from "./player.model.js";
import { Game } from "./game.model.js";
import { Card } from "./card.model.js";
import { Score } from "./score.model.js";
import { User } from "./user.model.js";
import { BlacklistedToken } from "./blacklisted-token.model.js";
import { GamePlayer } from "./game-player.model.js";

// Punto unico de exportacion de modelos.
// Las asociaciones entre Card/Game y Score/Player/Game
// se definen dentro de cada archivo de modelo.

export const syncModels = async () => {
  await sequelize.sync({ alter: true });
  console.log("Modelos sincronizados con la base de datos.");
};

export { Player, Game, Card, Score, User, BlacklistedToken, GamePlayer };
