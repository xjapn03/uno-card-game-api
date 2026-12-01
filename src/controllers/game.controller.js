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
  setPlayerUnready,
  startGame,
  leaveGame,
  endGame,
} from "../services/game-session.service.js";
import {
  getGameStatus,
  getPlayersInGame,
  getCurrentPlayer,
  getTopCard,
  getGameScores,
  getPlayerHand,
  getGameHistory,
} from "../services/game-state.service.js";
import { dealCardsForGame } from "../services/deck.service.js";
import { playCard, drawCard } from "../services/turn.service.js";
import { sayUno, challengeUno } from "../services/uno-call.service.js";

// Capa de presentacion: traduce HTTP <-> logica de negocio.
// No contiene reglas de negocio ni acceso a datos.

export const getGameStatusHandler = async (req, res) => {
  const result = await getGameStatus(req.params.id);

  if (!result.success) {
    return res.status(result.statusCode).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const getGamePlayersHandler = async (req, res) => {
  const result = await getPlayersInGame(req.params.id);

  if (!result.success) {
    return res.status(result.statusCode).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const getCurrentPlayerHandler = async (req, res) => {
  const result = await getCurrentPlayer(req.params.id);

  if (!result.success) {
    return res.status(result.statusCode).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const getTopCardHandler = async (req, res) => {
  const result = await getTopCard(req.params.id);

  if (!result.success) {
    return res.status(result.statusCode).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const getGameScoresHandler = async (req, res) => {
  const result = await getGameScores(req.params.id);

  if (!result.success) {
    return res.status(result.statusCode).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const getPlayerHandHandler = async (req, res) => {
  const result = await getPlayerHand(req.params.id, req.user.userId);

  if (!result.success) {
    return res.status(result.statusCode).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const getGameHistoryHandler = async (req, res) => {
  const result = await getGameHistory(req.params.id);

  if (!result.success) {
    return res.status(result.statusCode).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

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

// H35: quitar el "listo" (misma validacion que ready, flag invertido).
export const setPlayerUnreadyHandler = async (req, res) => {
  const result = await setPlayerUnready(req.params.id, req.user);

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

export const dealGameHandler = async (req, res) => {
  const result = await dealCardsForGame(req.params.id, req.body || {});

  if (!result.success) {
    return res.status(result.statusCode).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const playCardHandler = async (req, res) => {
  const result = await playCard(req.params.id, req.user.userId, req.body, req.body?.chosenColor);

  if (!result.success) {
    return res.status(result.statusCode).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const drawCardHandler = async (req, res) => {
  const result = await drawCard(req.params.id, req.user.userId);

  if (!result.success) {
    return res.status(result.statusCode).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const sayUnoHandler = async (req, res) => {
  const result = await sayUno(req.params.id, req.user.userId);

  if (!result.success) {
    return res.status(result.statusCode).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const challengeUnoHandler = async (req, res) => {
  const result = await challengeUno(req.params.id, req.user.userId, req.body?.challengedUserId);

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
