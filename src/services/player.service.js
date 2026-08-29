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

export const registerPlayer = async (playerData, requestingUserId) => {
  const { isValid, errors } = validatePlayerData(playerData);
  if (!isValid) {
    return { success: false, errors };
  }

  // H23: un usuario solo puede crear su PROPIO perfil de jugador (el perfil
  // se vincula a un userId; crearlo para otro seria suplantacion).
  if (requestingUserId == null || playerData.userId !== requestingUserId) {
    return {
      success: false,
      statusCode: 403,
      errors: ["No puedes crear un perfil de jugador para otro usuario."],
    };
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

export const editPlayer = async (id, playerData, requestingUserId) => {
  const { isValid, errors } = validatePlayerData(playerData);
  if (!isValid) {
    return { success: false, errors };
  }

  // H23: solo el dueno del perfil puede modificarlo.
  const player = await findPlayerById(id);
  if (!player) {
    return { success: false, errors: ["Jugador no encontrado."] };
  }
  if (player.userId !== requestingUserId) {
    return { success: false, statusCode: 403, errors: ["No puedes modificar un jugador ajeno."] };
  }

  const updatedPlayer = await updatePlayerById(id, playerData);
  if (!updatedPlayer) {
    return { success: false, errors: ["Jugador no encontrado."] };
  }

  return { success: true, data: updatedPlayer };
};

export const removePlayer = async (id, requestingUserId) => {
  // H23: solo el dueno del perfil puede eliminarlo.
  const player = await findPlayerById(id);
  if (!player) {
    return { success: false, errors: ["Jugador no encontrado."] };
  }
  if (player.userId !== requestingUserId) {
    return { success: false, statusCode: 403, errors: ["No puedes eliminar un jugador ajeno."] };
  }

  const wasDeleted = await deletePlayerById(id);
  if (!wasDeleted) {
    return { success: false, errors: ["Jugador no encontrado."] };
  }
  return { success: true };
};
