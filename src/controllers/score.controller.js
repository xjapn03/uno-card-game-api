import {
  // registerScore queda reservado al servidor (fin de partida); el HTTP lo
  // rechaza con 403 en createScoreHandler (H23).
  listScores,
  getScore,
  editScore,
  removeScore,
} from "../services/score.service.js";

// Capa de presentacion: traduce HTTP <-> logica de negocio.
// No contiene reglas de negocio ni acceso a datos.

// H23: status HTTP segun el error de dominio del service de scores.
const statusFor = (errors) => {
  if (errors[0] === "Score no encontrado.") return 404;
  if (
    errors[0] === "No puedes modificar un score ajeno." ||
    errors[0] === "No puedes eliminar un score ajeno."
  ) {
    return 403;
  }
  return 400;
};

export const createScoreHandler = async (_req, res) => {
  // H23: la creacion de scores es EXCLUSIVA del servidor (fin de partida via
  // finishGameWithWinner). El cliente no puede fabricar victorias.
  return res.status(403).json({
    errors: ["Los scores solo los registra el servidor al finalizar una partida."],
  });
};

export const getAllScoresHandler = async (_req, res) => {
  const result = await listScores();
  return res.status(200).json(result.data);
};

export const getScoreByIdHandler = async (req, res) => {
  const result = await getScore(req.params.id);

  if (!result.success) {
    return res.status(404).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const updateScoreHandler = async (req, res) => {
  const result = await editScore(req.params.id, req.body, req.user.userId);

  if (!result.success) {
    return res.status(statusFor(result.errors)).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const deleteScoreHandler = async (req, res) => {
  const result = await removeScore(req.params.id, req.user.userId);

  if (!result.success) {
    return res.status(statusFor(result.errors)).json({ errors: result.errors });
  }

  return res.status(204).send();
};
