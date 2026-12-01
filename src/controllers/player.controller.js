import {
  registerPlayer,
  listPlayers,
  getPlayer,
  editPlayer,
  removePlayer,
} from "../services/player.service.js";

// Capa de presentacion: traduce HTTP <-> logica de negocio.
// No contiene reglas de negocio ni acceso a datos.

// H23: status HTTP segun el error de dominio del service de players.
const statusFor = (errors) => {
  if (errors[0] === "Jugador no encontrado.") return 404;
  if (
    errors[0] === "No puedes crear un perfil de jugador para otro usuario." ||
    errors[0] === "No puedes modificar un jugador ajeno." ||
    errors[0] === "No puedes eliminar un jugador ajeno."
  ) {
    return 403;
  }
  return 400;
};

export const createPlayerHandler = async (req, res) => {
  const result = await registerPlayer(req.body, req.user.userId);

  if (!result.success) {
    return res.status(statusFor(result.errors)).json({ errors: result.errors });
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
  const result = await editPlayer(req.params.id, req.body, req.user.userId);

  if (!result.success) {
    return res.status(statusFor(result.errors)).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const deletePlayerHandler = async (req, res) => {
  const result = await removePlayer(req.params.id, req.user.userId);

  if (!result.success) {
    return res.status(statusFor(result.errors)).json({ errors: result.errors });
  }

  return res.status(204).send();
};
