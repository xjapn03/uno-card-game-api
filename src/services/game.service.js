import {
  createGame,
  findAllGames,
  findGameById,
  updateGameById,
  deleteGameById,
} from "../repositories/game.repository.js";
import { validateGameData } from "../validators/game.validator.js";

// Capa de logica de negocio. Aqui viven las reglas y la orquestacion,
// separadas del acceso a datos (repository) y de HTTP (controller).
// La validacion pura vive en src/validators/.

export const registerGame = async (gameData) => {
  const { isValid, errors } = validateGameData(gameData);
  if (!isValid) {
    return { success: false, errors };
  }

  const game = await createGame(gameData);
  return { success: true, data: game };
};

export const listGames = async () => {
  const games = await findAllGames();
  return { success: true, data: games };
};

export const getGame = async (id) => {
  const game = await findGameById(id);
  if (!game) {
    return { success: false, errors: ["Juego no encontrado."] };
  }
  return { success: true, data: game };
};

export const editGame = async (id, gameData) => {
  const { isValid, errors } = validateGameData(gameData);
  if (!isValid) {
    return { success: false, errors };
  }

  const updatedGame = await updateGameById(id, gameData);
  if (!updatedGame) {
    return { success: false, errors: ["Juego no encontrado."] };
  }

  return { success: true, data: updatedGame };
};

export const removeGame = async (id) => {
  const wasDeleted = await deleteGameById(id);
  if (!wasDeleted) {
    return { success: false, errors: ["Juego no encontrado."] };
  }
  return { success: true };
};
