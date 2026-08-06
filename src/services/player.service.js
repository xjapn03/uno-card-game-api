import {
  createPlayer,
  findAllPlayers,
  findPlayerById,
  updatePlayerById,
  deletePlayerById,
} from "../repositories/player.repository.js";
import { validatePlayerData } from "../validators/player.validator.js";

// Capa de logica de negocio. Aqui viven las reglas y la orquestacion,
// separadas del acceso a datos (repository) y de HTTP (controller).
// La validacion pura vive en src/validators/.

export const registerPlayer = async (playerData) => {
  const { isValid, errors } = validatePlayerData(playerData);
  if (!isValid) {
    return { success: false, errors };
  }

  const player = await createPlayer(playerData);
  return { success: true, data: player };
};

export const listPlayers = async () => {
  const players = await findAllPlayers();
  return { success: true, data: players };
};

export const getPlayer = async (id) => {
  const player = await findPlayerById(id);
  if (!player) {
    return { success: false, errors: ["Jugador no encontrado."] };
  }
  return { success: true, data: player };
};

export const editPlayer = async (id, playerData) => {
  const { isValid, errors } = validatePlayerData(playerData);
  if (!isValid) {
    return { success: false, errors };
  }

  const updatedPlayer = await updatePlayerById(id, playerData);
  if (!updatedPlayer) {
    return { success: false, errors: ["Jugador no encontrado."] };
  }

  return { success: true, data: updatedPlayer };
};

export const removePlayer = async (id) => {
  const wasDeleted = await deletePlayerById(id);
  if (!wasDeleted) {
    return { success: false, errors: ["Jugador no encontrado."] };
  }
  return { success: true };
};
