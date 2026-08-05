import {
  registerGame,
  listGames,
  getGame,
  editGame,
  removeGame,
} from "../services/game.service.js";
import {
  createGameForUser,
  joinGame,
  setPlayerReady,
  startGame,
  leaveGame,
  endGame,
} from "../services/game-session.service.js";

// Capa de presentacion: traduce HTTP <-> logica de negocio.
// No contiene reglas de negocio ni acceso a datos.

export const createGameSessionHandler = async (req, res) => {
  const result = await createGameForUser(req.body, req.user);

  if (!result.success) {
    return res.status(result.statusCode).json({ errors: result.errors });
  }

  return res.status(201).json(result.data);
};

export const joinGameHandler = async (req, res) => {
  const result = await joinGame(req.params.id, req.user);

  if (!result.success) {
    return res.status(result.statusCode).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const setPlayerReadyHandler = async (req, res) => {
  const result = await setPlayerReady(req.params.id, req.user);

  if (!result.success) {
    return res.status(result.statusCode).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const startGameHandler = async (req, res) => {
  const result = await startGame(req.params.id, req.user);

  if (!result.success) {
    return res.status(result.statusCode).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const leaveGameHandler = async (req, res) => {
  const result = await leaveGame(req.params.id, req.user);

  if (!result.success) {
    return res.status(result.statusCode).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const endGameHandler = async (req, res) => {
  const result = await endGame(req.params.id, req.user);

  if (!result.success) {
    return res.status(result.statusCode).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const createGameHandler = async (req, res) => {
  const result = await registerGame(req.body);

  if (!result.success) {
    return res.status(400).json({ errors: result.errors });
  }

  return res.status(201).json(result.data);
};

export const getAllGamesHandler = async (_req, res) => {
  const result = await listGames();
  return res.status(200).json(result.data);
};

export const getGameByIdHandler = async (req, res) => {
  const result = await getGame(req.params.id);

  if (!result.success) {
    return res.status(404).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const updateGameHandler = async (req, res) => {
  const result = await editGame(req.params.id, req.body);

  if (!result.success) {
    const statusCode = result.errors[0] === "Juego no encontrado." ? 404 : 400;
    return res.status(statusCode).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const deleteGameHandler = async (req, res) => {
  const result = await removeGame(req.params.id);

  if (!result.success) {
    return res.status(404).json({ errors: result.errors });
  }

  return res.status(204).send();
};
