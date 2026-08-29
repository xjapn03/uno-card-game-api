import { DataTypes } from "sequelize";
import { sequelize } from "../config/database.js";

export const Tracking = sequelize.define(
  "Tracking",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    endpointAccess: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    requestMethod: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    statusCode: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    responseTime: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    requestCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
    },
    timestamp: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    userId: {
      type: DataTypes.STRING,
      allowNull: true,
    },
  },
  {
    tableName: "api_tracking",
    timestamps: false,
  }
);
