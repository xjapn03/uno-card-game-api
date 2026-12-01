import {
  createScore,
  findAllScores,
  findScoreById,
  updateScoreById,
  deleteScoreById,
} from "../repositories/score.repository.js";
import { findPlayerById } from "../repositories/player.repository.js";
import { ForeignKeyViolationError } from "../errors/index.js";
import { validateScoreData } from "../validators/score.validator.js";

// Capa de logica de negocio. Aqui viven las reglas y la orquestacion,
// separadas del acceso a datos (repository) y de HTTP (controller).
// La validacion pura vive en src/validators/.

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

// H23: verifica que el score pertenezca al usuario autenticado (via su
// perfil de Player). Devuelve el error 403/404 o null si puede continuar.
const assertScoreOwner = async (scoreId, requestingUserId) => {
  const score = await findScoreById(scoreId);
  if (!score) {
    return { success: false, errors: ["Score no encontrado."] };
  }
  const player = await findPlayerById(score.playerId);
  if (!player || player.userId !== requestingUserId) {
    return { success: false, statusCode: 403, errors: ["No puedes modificar un score ajeno."] };
  }
  return null;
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

export const editScore = async (id, scoreData, requestingUserId) => {
  const { isValid, errors } = validateScoreData(scoreData);
  if (!isValid) {
    return { success: false, errors };
  }

  // H23: solo el dueno del score (via su Player) puede modificarlo.
  const ownershipError = await assertScoreOwner(id, requestingUserId);
  if (ownershipError) return ownershipError;

  const result = await toResult(() => updateScoreById(id, scoreData));
  if (!result.success) {
    return result;
  }

  if (!result.data) {
    return { success: false, errors: ["Score no encontrado."] };
  }

  return result;
};

export const removeScore = async (id, requestingUserId) => {
  // H23: solo el dueno del score puede eliminarlo.
  const ownershipError = await assertScoreOwner(id, requestingUserId);
  if (ownershipError) return ownershipError;

  const wasDeleted = await deleteScoreById(id);
  if (!wasDeleted) {
    return { success: false, errors: ["Score no encontrado."] };
  }
  return { success: true };
};
