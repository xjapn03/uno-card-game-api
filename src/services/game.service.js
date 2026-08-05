import {
  createGame,
  findAllGames,
  findGameById,
  updateGameById,
  deleteGameById,
} from "../repositories/game.repository.js";

// Capa de logica de negocio. Aqui viven las reglas y validaciones,
// separadas del acceso a datos (repository) y de HTTP (controller).

const VALID_STATUSES = ["waiting", "active", "finished"];

// Funcion pura: no depende de nada externo, solo transforma su entrada.
export const validateGameData = (data) => {
  const errors = [];

  if (!data.title || typeof data.title !== "string" || data.title.trim() === "") {
    errors.push("El titulo es obligatorio.");
  }

  if (
    data.status !== undefined &&
    data.status !== null &&
    !VALID_STATUSES.includes(data.status)
  ) {
    errors.push("El estado debe ser waiting, active o finished.");
  }

  if (
    data.maxPlayers !== undefined &&
    data.maxPlayers !== null &&
    (typeof data.maxPlayers !== "number" ||
      !Number.isInteger(data.maxPlayers) ||
      data.maxPlayers <= 0)
  ) {
    errors.push("El numero maximo de jugadores debe ser un entero positivo.");
  }

  return { isValid: errors.length === 0, errors };
};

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
