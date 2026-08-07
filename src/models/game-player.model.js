import { DataTypes } from "sequelize";
import { sequelize } from "../config/database.js";
import { Game } from "./game.model.js";
import { User } from "./user.model.js";

export const GamePlayer = sequelize.define(
  "GamePlayer",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    gameId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    isReady: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    joinedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: "game_players",
    timestamps: true,
  }
);

GamePlayer.belongsTo(Game, { foreignKey: "gameId" });
Game.hasMany(GamePlayer, { foreignKey: "gameId" });
GamePlayer.belongsTo(User, { foreignKey: "userId" });
User.hasMany(GamePlayer, { foreignKey: "userId" });
