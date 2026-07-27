import {
  registerPlayer,
  listPlayers,
  getPlayer,
  editPlayer,
  removePlayer,
} from "../services/player.service.js";

// Capa de presentacion: traduce HTTP <-> logica de negocio.
// No contiene reglas de negocio ni acceso a datos.

export const createPlayerHandler = async (req, res) => {
  const result = await registerPlayer(req.body);

  if (!result.success) {
    return res.status(400).json({ errors: result.errors });
  }

  return res.status(201).json(result.data);
};

export const getAllPlayersHandler = async (_req, res) => {
  const result = await listPlayers();
  return res.status(200).json(result.data);
};

export const getPlayerByIdHandler = async (req, res) => {
  const result = await getPlayer(req.params.id);

  if (!result.success) {
    return res.status(404).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const updatePlayerHandler = async (req, res) => {
  const result = await editPlayer(req.params.id, req.body);

  if (!result.success) {
    const statusCode = result.errors[0] === "Jugador no encontrado." ? 404 : 400;
    return res.status(statusCode).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const deletePlayerHandler = async (req, res) => {
  const result = await removePlayer(req.params.id);

  if (!result.success) {
    return res.status(404).json({ errors: result.errors });
  }

  return res.status(204).send();
};
