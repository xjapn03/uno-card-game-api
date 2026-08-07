import * as R from "ramda";
import { Game } from "../models/game.model.js";

// Capa de acceso a datos: unico lugar donde se habla directamente con Sequelize.
// Cada funcion retorna datos "planos" (toJSON) para no exponer instancias de Sequelize
// hacia las capas superiores.

const toPlainObject = (instance) => (instance ? instance.toJSON() : null);

export const createGame = async (gameData) => {
  const game = await Game.create(gameData);
  return toPlainObject(game);
};

export const findAllGames = async () => {
  const games = await Game.findAll();
  return R.map(toPlainObject, games);
};

export const findGameById = async (id) => {
  const game = await Game.findByPk(id);
  return toPlainObject(game);
};

export const updateGameById = async (id, gameData) => {
  const game = await Game.findByPk(id);
  if (!game) return null;

  const updatedGame = await game.update(gameData);
  return toPlainObject(updatedGame);
};

export const deleteGameById = async (id) => {
  const game = await Game.findByPk(id);
  if (!game) return false;

  await game.destroy();
  return true;
};
