import {
  registerScore,
  listScores,
  getScore,
  editScore,
  removeScore,
} from "../services/score.service.js";

// Capa de presentacion: traduce HTTP <-> logica de negocio.
// No contiene reglas de negocio ni acceso a datos.

export const createScoreHandler = async (req, res) => {
  const result = await registerScore(req.body);

  if (!result.success) {
    return res.status(400).json({ errors: result.errors });
  }

  return res.status(201).json(result.data);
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
  const result = await editScore(req.params.id, req.body);

  if (!result.success) {
    const statusCode = result.errors[0] === "Score no encontrado." ? 404 : 400;
    return res.status(statusCode).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const deleteScoreHandler = async (req, res) => {
  const result = await removeScore(req.params.id);

  if (!result.success) {
    return res.status(404).json({ errors: result.errors });
  }

  return res.status(204).send();
};
