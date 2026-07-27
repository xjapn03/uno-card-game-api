import {
  createPlayer,
  findAllPlayers,
  findPlayerById,
  updatePlayerById,
  deletePlayerById,
} from "../repositories/player.repository.js";

// Capa de logica de negocio. Aqui viven las reglas y validaciones,
// separadas del acceso a datos (repository) y de HTTP (controller).

// Funcion pura: no depende de nada externo, solo transforma su entrada.
export const validatePlayerData = (data) => {
  const errors = [];

  if (!data.name || typeof data.name !== "string" || data.name.trim() === "") {
    errors.push("El nombre es obligatorio.");
  }

  if (!data.email || typeof data.email !== "string") {
    errors.push("El email es obligatorio.");
  }

  if (data.age !== undefined && (typeof data.age !== "number" || data.age < 0)) {
    errors.push("La edad debe ser un numero positivo.");
  }

  return { isValid: errors.length === 0, errors };
};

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
