import { DataTypes } from "sequelize";
import { sequelize } from "../config/database.js";

export const BlacklistedToken = sequelize.define(
  "BlacklistedToken",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    token: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
    },
    expiresAt: {
      type: DataTypes.DATE,
      allowNull: false,
    },
  },
  {
    tableName: "blacklisted_tokens",
    timestamps: true,
  }
);
