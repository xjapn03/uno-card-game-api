import {
  createScore,
  findAllScores,
  findScoreById,
  updateScoreById,
  deleteScoreById,
} from "../repositories/score.repository.js";
import { ForeignKeyViolationError } from "../errors/index.js";

// Capa de logica de negocio. Aqui viven las reglas y validaciones,
// separadas del acceso a datos (repository) y de HTTP (controller).

// Funcion pura: no depende de nada externo, solo transforma su entrada.
export const validateScoreData = (data) => {
  const errors = [];

  if (
    data.score === undefined ||
    data.score === null ||
    typeof data.score !== "number" ||
    !Number.isInteger(data.score) ||
    data.score < 0
  ) {
    errors.push("El score debe ser un numero entero positivo.");
  }

  if (data.playerId === undefined || data.playerId === null) {
    errors.push("El score debe estar asociado a un jugador (playerId es obligatorio).");
  }

  if (data.gameId === undefined || data.gameId === null) {
    errors.push("El score debe estar asociado a un juego (gameId es obligatorio).");
  }

  return { isValid: errors.length === 0, errors };
};

// Convierte errores de dominio lanzados por el repository en el contrato
// de respuesta del service. Los errores desconocidos se re-lanzan.
const toResult = async (operation) => {
  try {
    return { success: true, data: await operation() };
  } catch (error) {
    if (error instanceof ForeignKeyViolationError) {
      return { success: false, errors: [error.message] };
    }
    throw error;
  }
};

export const registerScore = async (scoreData) => {
  const { isValid, errors } = validateScoreData(scoreData);
  if (!isValid) {
    return { success: false, errors };
  }

  return toResult(() => createScore(scoreData));
};

export const listScores = async () => {
  const scores = await findAllScores();
  return { success: true, data: scores };
};

export const getScore = async (id) => {
  const score = await findScoreById(id);
  if (!score) {
    return { success: false, errors: ["Score no encontrado."] };
  }
  return { success: true, data: score };
};

export const editScore = async (id, scoreData) => {
  const { isValid, errors } = validateScoreData(scoreData);
  if (!isValid) {
    return { success: false, errors };
  }

  const result = await toResult(() => updateScoreById(id, scoreData));
  if (!result.success) {
    return result;
  }

  if (!result.data) {
    return { success: false, errors: ["Score no encontrado."] };
  }

  return result;
};

export const removeScore = async (id) => {
  const wasDeleted = await deleteScoreById(id);
  if (!wasDeleted) {
    return { success: false, errors: ["Score no encontrado."] };
  }
  return { success: true };
};
