import * as R from "ramda";
import { Player } from "../models/player.model.js";

// Capa de acceso a datos: unico lugar donde se habla directamente con Sequelize.
// Cada funcion retorna datos "planos" (toJSON) para no exponer instancias de Sequelize
// hacia las capas superiores.

const toPlainObject = (instance) => (instance ? instance.toJSON() : null);

export const createPlayer = async (playerData) => {
  const player = await Player.create(playerData);
  return toPlainObject(player);
};

export const findAllPlayers = async () => {
  const players = await Player.findAll();
  return R.map(toPlainObject, players);
};

export const findPlayerById = async (id) => {
  const player = await Player.findByPk(id);
  return toPlainObject(player);
};

export const findPlayerByUserId = async (userId) => {
  const player = await Player.findOne({ where: { userId } });
  return toPlainObject(player);
};

export const updatePlayerById = async (id, playerData) => {
  const player = await Player.findByPk(id);
  if (!player) return null;

  const updatedPlayer = await player.update(playerData);
  return toPlainObject(updatedPlayer);
};

export const deletePlayerById = async (id) => {
  const player = await Player.findByPk(id);
  if (!player) return false;

  await player.destroy();
  return true;
};
