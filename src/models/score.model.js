import { DataTypes } from "sequelize";
import { sequelize } from "../config/database.js";
import { Player } from "./player.model.js";
import { Game } from "./game.model.js";

export const Score = sequelize.define(
  "Score",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    score: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
  },
  {
    tableName: "scores",
    timestamps: true,
    createdAt: "timestamp",
    updatedAt: false,
    // H30: una sola victoria por (jugador, partida) — impide scores duplicados
    // aunque dos eventos concurrentes intenten finalizar la misma partida.
    indexes: [{ unique: true, fields: ["gameId", "playerId"] }],
  }
);

Score.belongsTo(Player, { foreignKey: "playerId" });
Score.belongsTo(Game, { foreignKey: "gameId" });
