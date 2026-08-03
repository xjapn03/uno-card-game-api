import {
  registerGame,
  listGames,
  getGame,
  editGame,
  removeGame,
} from "../services/game.service.js";

// Capa de presentacion: traduce HTTP <-> logica de negocio.
// No contiene reglas de negocio ni acceso a datos.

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
