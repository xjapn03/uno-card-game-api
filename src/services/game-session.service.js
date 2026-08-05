import {
  createGame,
  findGameById,
  updateGameById,
} from "../repositories/game.repository.js";
import {
  addPlayerToGame,
  removePlayerFromGame,
  findParticipation,
  markPlayerReady,
  areAllPlayersReady,
  countPlayersInGame,
} from "../repositories/game-player.repository.js";
import {
  createPlayer,
  findPlayerByUserId,
} from "../repositories/player.repository.js";

// Capa de logica de negocio de sesiones de juego: crear, unirse, listo,
// iniciar, abandonar y finalizar un juego. Requiere el usuario autenticado.

// Funcion pura: valida los datos para crear un juego.
export const validateCreateGameData = (data) => {
  const errors = [];

  if (!data.title || typeof data.title !== "string" || data.title.trim() === "") {
    errors.push("El titulo es obligatorio.");
  }

  if (
    data.maxPlayers === undefined ||
    data.maxPlayers === null ||
    typeof data.maxPlayers !== "number" ||
    !Number.isInteger(data.maxPlayers) ||
    data.maxPlayers < 2
  ) {
    errors.push("El numero maximo de jugadores debe ser un entero mayor o igual a 2.");
  }

  return { isValid: errors.length === 0, errors };
};

// Garantiza que el usuario tenga un perfil de Player asociado.
const ensurePlayerForUser = async (user) => {
  const existingPlayer = await findPlayerByUserId(user.userId);
  if (existingPlayer) return existingPlayer;

  return createPlayer({
    name: user.username,
    email: user.email,
    userId: user.userId,
  });
};

export const createGameForUser = async (gameData, user) => {
  const { isValid, errors } = validateCreateGameData(gameData);
  if (!isValid) {
    return { success: false, statusCode: 400, errors };
  }

  const game = await createGame({ ...gameData, creatorId: user.userId });

  await ensurePlayerForUser(user);
  await addPlayerToGame(game.id, user.userId);

  return {
    success: true,
    data: { message: "Game created successfully", game_id: game.id },
  };
};

export const joinGame = async (gameId, user) => {
  const game = await findGameById(gameId);
  if (!game) {
    return { success: false, statusCode: 404, errors: ["Juego no encontrado."] };
  }

  if (game.status !== "waiting") {
    return {
      success: false,
      statusCode: 409,
      errors: ["El juego no acepta nuevos jugadores."],
    };
  }

  const playersInGame = await countPlayersInGame(gameId);
  if (playersInGame >= game.maxPlayers) {
    return { success: false, statusCode: 409, errors: ["El juego esta lleno."] };
  }

  const participation = await findParticipation(user.userId, gameId);
  if (participation) {
    return { success: false, statusCode: 409, errors: ["El usuario ya esta en el juego."] };
  }

  await ensurePlayerForUser(user);
  await addPlayerToGame(gameId, user.userId);

  return { success: true, data: { message: "User joined the game successfully" } };
};

export const setPlayerReady = async (gameId, user) => {
  const game = await findGameById(gameId);
  if (!game) {
    return { success: false, statusCode: 404, errors: ["Juego no encontrado."] };
  }

  const participation = await findParticipation(user.userId, gameId);
  if (!participation) {
    return { success: false, statusCode: 404, errors: ["El usuario no esta en el juego."] };
  }

  await markPlayerReady(gameId, user.userId);

  return { success: true, data: { message: "Player ready" } };
};

export const startGame = async (gameId, user) => {
  const game = await findGameById(gameId);
  if (!game) {
    return { success: false, statusCode: 404, errors: ["Juego no encontrado."] };
  }

  if (game.creatorId !== user.userId) {
    return { success: false, statusCode: 403, errors: ["Solo el creador puede iniciar el juego."] };
  }

  if (game.status !== "waiting") {
    return { success: false, statusCode: 409, errors: ["El juego no esta en estado waiting."] };
  }

  const playersInGame = await countPlayersInGame(gameId);
  if (playersInGame < 2) {
    return { success: false, statusCode: 409, errors: ["Se necesitan al menos 2 jugadores."] };
  }

  const allReady = await areAllPlayersReady(gameId);
  if (!allReady) {
    return { success: false, statusCode: 409, errors: ["No todos los jugadores estan listos."] };
  }

  await updateGameById(gameId, { status: "active" });

  return { success: true, data: { message: "Game started successfully" } };
};

export const leaveGame = async (gameId, user) => {
  const game = await findGameById(gameId);
  if (!game) {
    return { success: false, statusCode: 404, errors: ["Juego no encontrado."] };
  }

  if (game.status === "finished") {
    return { success: false, statusCode: 409, errors: ["No se puede abandonar un juego finalizado."] };
  }

  const participation = await findParticipation(user.userId, gameId);
  if (!participation) {
    return { success: false, statusCode: 404, errors: ["El usuario no esta en el juego."] };
  }

  await removePlayerFromGame(gameId, user.userId);

  return { success: true, data: { message: "User left the game successfully" } };
};

export const endGame = async (gameId, user) => {
  const game = await findGameById(gameId);
  if (!game) {
    return { success: false, statusCode: 404, errors: ["Juego no encontrado."] };
  }

  if (game.creatorId !== user.userId) {
    return { success: false, statusCode: 403, errors: ["Solo el creador puede finalizar el juego."] };
  }

  if (game.status !== "active") {
    return { success: false, statusCode: 409, errors: ["El juego no esta en progreso."] };
  }

  await updateGameById(gameId, { status: "finished" });

  return { success: true, data: { message: "Game ended successfully" } };
};
