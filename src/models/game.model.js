import { DataTypes } from "sequelize";
import { sequelize } from "../config/database.js";

export const Game = sequelize.define(
  "Game",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    title: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM("waiting", "active", "finished"),
      allowNull: false,
      defaultValue: "waiting",
    },
    maxPlayers: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 4,
    },
  },
  {
    tableName: "games",
    timestamps: true,
  }
);
