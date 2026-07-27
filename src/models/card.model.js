import { DataTypes } from "sequelize";
import { sequelize } from "../config/database.js";
import { Game } from "./game.model.js";

export const Card = sequelize.define(
  "Card",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    color: {
      type: DataTypes.ENUM("red", "yellow", "green", "blue", "wild"),
      allowNull: false,
    },
    value: {
      type: DataTypes.STRING,
      allowNull: false,
    },
  },
  {
    tableName: "cards",
    timestamps: true,
  }
);

Card.belongsTo(Game, { foreignKey: "gameId" });
Game.hasMany(Card, { foreignKey: "gameId" });
